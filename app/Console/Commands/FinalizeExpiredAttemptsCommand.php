<?php

namespace App\Console\Commands;

use App\Models\ExamAttempt;
use App\Models\ExamStudentAccommodation;
use App\Models\UserNotification;
use App\Services\AdaptiveEngineService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

class FinalizeExpiredAttemptsCommand extends Command
{
    protected $signature = 'exams:finalize-expired';

    protected $description = 'Automatically finalize expired in-progress exam attempts past their time limit or close window.';

    public function handle(AdaptiveEngineService $engine): int
    {
        $finalized = 0;

        $inProgress = ExamAttempt::query()
            ->where('status', 'in_progress')
            ->with('exam')
            ->get();

        foreach ($inProgress as $attempt) {
            $exam = $attempt->exam;
            if (! $exam) {
                continue;
            }

            $accommodation = ExamStudentAccommodation::query()
                ->where('exam_id', $exam->id)
                ->where('user_id', $attempt->user_id)
                ->first();

            $limitMinutes = null;
            if ($exam->time_limit_minutes !== null && (int) $exam->time_limit_minutes > 0) {
                $limitMinutes = $accommodation
                    ? $accommodation->effectiveTimeLimitMinutes((int) $exam->time_limit_minutes)
                    : (int) $exam->time_limit_minutes;
            }

            $timeExpired = $attempt->expires_at !== null
                ? $attempt->isExpired()
                : ($limitMinutes !== null
                    && $attempt->started_at !== null
                    && $attempt->started_at->copy()->addMinutes($limitMinutes)->isPast());

            $effectiveClosesAt = $exam->closes_at;
            if ($accommodation?->custom_closes_at && ($effectiveClosesAt === null || $accommodation->custom_closes_at->gt($effectiveClosesAt))) {
                $effectiveClosesAt = $accommodation->custom_closes_at;
            }

            $windowClosed = ! $attempt->is_practice
                && $effectiveClosesAt !== null
                && $effectiveClosesAt->isPast();

            if (! $timeExpired && ! $windowClosed) {
                continue;
            }

            $engine->finalizeAttempt($attempt, $windowClosed ? 'scheduler_window_closed' : 'scheduler_time_expired');
            $finalized++;

            UserNotification::query()->create([
                'user_id' => $attempt->user_id,
                'type' => 'exam_auto_finalized',
                'title_en' => "Attempt auto-finalized: {$exam->title}",
                'title_ar' => "تم إنهاء المحاولة تلقائياً: {$exam->title}",
                'body_en' => 'Your in-progress exam session reached its scheduled deadline and was automatically submitted.',
                'body_ar' => 'انتهى الوقت أو نافذة الإتاحة المحددة للاختبار وتم اعتماد محاولتك تلقائياً.',
                'action_url' => route('attempts.results', $attempt, false),
                'metadata' => ['exam_id' => $exam->id, 'attempt_id' => $attempt->id],
            ]);
        }

        Cache::forever('scheduler_last_run:exams:finalize-expired', [
            'command' => 'exams:finalize-expired',
            'ran_at' => now()->toIso8601String(),
            'processed' => $finalized,
            'message' => "Finalized {$finalized} expired in-progress attempt(s).",
        ]);

        $this->info("Finalized {$finalized} expired attempt(s).");

        return self::SUCCESS;
    }
}
