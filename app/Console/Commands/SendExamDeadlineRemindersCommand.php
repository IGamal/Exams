<?php

namespace App\Console\Commands;

use App\Mail\GroupExamReminderMail;
use App\Models\ExamAssignment;
use App\Models\ExamAttempt;
use App\Models\UserNotification;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;

class SendExamDeadlineRemindersCommand extends Command
{
    protected $signature = 'exams:send-deadline-reminders {--hours=48 : Lookahead window in hours}';

    protected $description = 'Notify enrolled students when assigned exams have due dates or closing windows (48h / 24h / 2h stages).';

    public function handle(): int
    {
        $hours = max(1, min(168, (int) $this->option('hours')));
        $now = now();
        $horizon = $now->copy()->addHours($hours);
        $sent = 0;

        $assignments = ExamAssignment::query()
            ->with(['exam.creator', 'group.members'])
            ->whereHas('exam', fn ($q) => $q->where('status', 'published')->where('auto_reminders_enabled', true))
            ->get();

        foreach ($assignments as $assignment) {
            $exam = $assignment->exam;
            $group = $assignment->group;
            if (! $exam || ! $group || ! $group->is_active) {
                continue;
            }

            $deadline = $assignment->due_at ?? $exam->closes_at;
            if ($deadline === null || $deadline->isPast() || $deadline->gt($horizon)) {
                continue;
            }

            $minutesLeft = max(1, (int) $now->diffInMinutes($deadline));
            $hoursLeft = max(1, (int) ceil($minutesLeft / 60));

            $stage = match (true) {
                $minutesLeft <= 120 => '2h',
                $minutesLeft <= 1440 => '24h',
                default => '48h',
            };

            foreach ($group->members as $student) {
                if (! $student->is_active) {
                    continue;
                }

                $alreadyCompleted = ExamAttempt::query()
                    ->where('exam_id', $exam->id)
                    ->where('user_id', $student->id)
                    ->where('status', 'completed')
                    ->where('is_practice', false)
                    ->exists();
                if ($alreadyCompleted) {
                    continue;
                }

                $alreadyReminded = UserNotification::query()
                    ->where('user_id', $student->id)
                    ->where('type', 'exam_deadline_reminder')
                    ->where('created_at', '>=', $now->copy()->subHours(48))
                    ->get(['id', 'metadata'])
                    ->contains(function (UserNotification $n) use ($exam, $stage): bool {
                        $meta = $n->metadata ?? [];
                        if ((int) ($meta['exam_id'] ?? 0) !== $exam->id) {
                            return false;
                        }

                        return ($meta['stage'] ?? '48h') === $stage;
                    });

                if ($alreadyReminded) {
                    continue;
                }

                $timePhraseEn = $stage === '2h'
                    ? "under {$hoursLeft}h ({$deadline->format('M d, H:i')})"
                    : "approximately {$hoursLeft}h ({$deadline->format('M d, H:i')})";
                $timePhraseAr = $stage === '2h'
                    ? "أقل من {$hoursLeft} ساعة"
                    : "قرابة {$hoursLeft} ساعة";

                UserNotification::query()->create([
                    'user_id' => $student->id,
                    'type' => 'exam_deadline_reminder',
                    'title_en' => $stage === '2h'
                        ? "Final 2h Reminder: {$exam->title}"
                        : "Upcoming exam deadline: {$exam->title}",
                    'title_ar' => $stage === '2h'
                        ? "تذكير نهائي (ساعتان): {$exam->title}"
                        : "تذكير بموعد إغلاق اختبار: {$exam->title}",
                    'body_en' => "Your assigned exam in {$group->name} closes in {$timePhraseEn}.",
                    'body_ar' => "يتبقى {$timePhraseAr} على انتهاء موعد اختبارك في مجموعة {$group->name}.",
                    'action_url' => route('exams.take', $exam, false),
                    'metadata' => [
                        'exam_id' => $exam->id,
                        'group_id' => $group->id,
                        'stage' => $stage,
                        'deadline' => $deadline->toIso8601String(),
                    ],
                ]);

                if (in_array($stage, ['24h', '2h'], true) && $student->email && config('mail.default') !== 'array') {
                    try {
                        Mail::to($student->email)->queue(new GroupExamReminderMail(
                            $student,
                            $exam,
                            $group,
                            route('exams.take', $exam),
                            $exam->creator?->name ?? 'Adaptive Exams',
                            $deadline->format('M j, Y H:i'),
                            $assignment->notes ?: null
                        ));
                    } catch (\Throwable $e) {
                        report($e);
                    }
                }

                $sent++;
            }
        }

        Cache::forever('scheduler_last_run:exams:send-deadline-reminders', [
            'command' => 'exams:send-deadline-reminders',
            'ran_at' => now()->toIso8601String(),
            'processed' => $sent,
            'message' => "Dispatched {$sent} exam deadline reminder(s).",
        ]);

        $this->info("Dispatched {$sent} deadline reminder(s).");

        return self::SUCCESS;
    }
}
