<?php

namespace App\Http\Controllers;

use App\Models\AttemptAnswer;
use App\Models\Certificate;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\StudentMistakeReview;
use App\Models\StudentStudyGoal;
use App\Models\Topic;
use App\Models\User;
use App\Services\AdaptiveEngineService;
use App\Services\PlanEntitlementService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Inertia\Inertia;
use Inertia\Response;

class StudentHubController extends Controller
{
    public function index(
        Request $request,
        AdaptiveEngineService $engine,
        PlanEntitlementService $entitlements,
        ?string $tab = null
    ): Response {
        $user = $request->user();
        abort_unless($user !== null, 403);

        $validTabs = ['overview', 'attempts', 'certificates', 'mistakes', 'planner'];
        $requestedTab = $tab ?: $request->string('tab')->toString();
        $initialTab = in_array($requestedTab, $validTabs, true) ? $requestedTab : 'overview';

        $allAttempts = ExamAttempt::query()
            ->where('user_id', $user->id)
            ->with([
                'exam:id,title,slug,topic_id,creator_id,passing_theta,adaptive_mode,practice_enabled,hide_results_until_close,closes_at,starts_at,status,visibility',
                'exam.topic:id,name,color',
                'certificate:id,attempt_id,certificate_code,revoked_at',
            ])
            ->orderByDesc('id')
            ->get();

        $officialCompleted = $allAttempts
            ->where('status', '!=', 'in_progress')
            ->where('is_practice', false);

        $unlockedOfficialCompleted = $officialCompleted
            ->filter(fn (ExamAttempt $a): bool => ! ($a->exam?->isResultsHiddenFor($user) ?? false))
            ->values();

        $unlockedAllCompletedIds = $allAttempts
            ->where('status', '!=', 'in_progress')
            ->filter(fn (ExamAttempt $a): bool => ! ($a->exam?->isResultsHiddenFor($user) ?? false))
            ->pluck('id')
            ->all();

        $passedCount = $unlockedOfficialCompleted->where('passed', true)->count();
        $unlockedOfficialCount = $unlockedOfficialCompleted->count();

        $thetaHistory = $unlockedOfficialCompleted
            ->sortBy(fn (ExamAttempt $a): int => $a->completed_at?->getTimestamp() ?? $a->id)
            ->values()
            ->map(fn (ExamAttempt $a, int $idx): array => [
                'index' => $idx + 1,
                'attempt_id' => $a->id,
                'exam_title' => $a->exam?->title ?? 'Exam',
                'topic' => $a->exam?->topic?->name,
                'color' => $a->exam?->topic?->color ?? '#4f46e5',
                'theta' => round((float) $a->current_theta, 2),
                'se' => round((float) $a->current_se, 2),
                'final_score' => $a->final_score !== null ? round((float) $a->final_score, 1) : null,
                'passed' => (bool) $a->passed,
                'date_label' => ($a->completed_at ?? $a->started_at)?->format('M j') ?? '',
                'completed_at' => $a->completed_at?->toIso8601String(),
            ])
            ->all();

        $topicMastery = $this->buildTopicMastery($unlockedAllCompletedIds);

        $attemptsPayload = $allAttempts->map(function (ExamAttempt $a) use ($user, $engine): array {
            $resultsHidden = $a->exam?->isResultsHiddenFor($user) ?? false;
            $durationSeconds = ($a->started_at && $a->completed_at)
                ? max(0, (int) $a->started_at->diffInSeconds($a->completed_at))
                : null;

            return [
                'id' => $a->id,
                'exam_id' => $a->exam_id,
                'exam_title' => $a->exam?->title ?? 'Exam',
                'topic' => $a->exam?->topic,
                'status' => $a->status,
                'is_practice' => (bool) $a->is_practice,
                'results_hidden' => $resultsHidden,
                'current_theta' => $resultsHidden ? null : $a->current_theta,
                'current_se' => $resultsHidden ? null : $a->current_se,
                'final_score' => $resultsHidden ? null : $a->final_score,
                'passed' => $resultsHidden ? null : $a->passed,
                'proficiency_band' => $resultsHidden ? null : $engine->proficiencyBand((float) $a->current_theta),
                'questions_answered' => $a->questions_answered,
                'correct_count' => $resultsHidden ? null : $a->correct_count,
                'termination_reason' => $a->termination_reason,
                'duration_seconds' => $durationSeconds,
                'has_feedback' => ! empty($a->instructor_feedback),
                'certificate_code' => (! $resultsHidden && ! $a->is_practice && $a->certificate)
                    ? $a->certificate->certificate_code
                    : null,
                'started_at' => $a->started_at?->toIso8601String(),
                'completed_at' => $a->completed_at?->toIso8601String(),
            ];
        })->values();

        $certificates = Certificate::query()
            ->where('user_id', $user->id)
            ->with([
                'exam:id,title,creator_id,topic_id,hide_results_until_close,closes_at',
                'exam.topic:id,name,color',
                'exam.creator:id,name',
            ])
            ->orderByDesc('id')
            ->get()
            ->map(function (Certificate $cert) use ($user): array {
                $isLocked = $cert->exam?->isResultsHiddenFor($user) ?? false;

                if ($isLocked) {
                    return [
                        'id' => $cert->id,
                        'certificate_code' => $cert->certificate_code,
                        'exam_title' => $cert->exam_title,
                        'results_hidden' => true,
                        'results_available_at' => $cert->exam?->closes_at?->toIso8601String(),
                        'is_valid' => false,
                    ];
                }

                return [
                    'id' => $cert->id,
                    'certificate_code' => $cert->certificate_code,
                    'attempt_id' => $cert->attempt_id,
                    'recipient_name' => $cert->recipient_name,
                    'exam_title' => $cert->exam_title,
                    'final_score' => (float) $cert->final_score,
                    'theta' => (float) $cert->theta,
                    'proficiency_band' => $cert->proficiency_band,
                    'issued_at' => $cert->issued_at?->toIso8601String(),
                    'revoked_at' => $cert->revoked_at?->toIso8601String(),
                    'is_valid' => ! $cert->isRevoked(),
                    'results_hidden' => false,
                    'verification_url' => route('certificates.show', $cert->certificate_code),
                    'topic' => $cert->exam?->topic,
                    'instructor_name' => $cert->exam?->creator?->name,
                ];
            })->values();

        $mistakes = $this->buildMistakeBank($user, $unlockedAllCompletedIds);

        $weakTopicIds = $topicMastery
            ->filter(fn (array $tm): bool => $tm['topic_id'] !== null && (float) $tm['accuracy'] < 75.0)
            ->pluck('topic_id')
            ->all();

        $recommendedExams = Exam::query()
            ->where('status', 'published')
            ->where('visibility', Exam::VISIBILITY_PUBLIC)
            ->when(! empty($weakTopicIds), fn ($q) => $q->whereIn('topic_id', $weakTopicIds))
            ->with(['topic:id,name,color'])
            ->withCount(['questions' => fn ($q) => $q->where('is_active', true)])
            ->orderByDesc('practice_enabled')
            ->limit(3)
            ->get()
            ->filter(fn (Exam $exam): bool => $exam->questions_count > 0 && $exam->isAccessibleBy($user))
            ->map(fn (Exam $exam): array => [
                'id' => $exam->id,
                'title' => $exam->title,
                'topic' => $exam->topic,
                'practice_enabled' => $exam->canStartPracticeFor($user),
                'min_questions' => $exam->min_questions,
                'max_questions' => $exam->max_questions,
                'time_limit_minutes' => $exam->time_limit_minutes,
                'requires_pin' => $exam->requiresPin(),
                'requires_voucher' => $exam->requiresVoucher() && ! $exam->hasEnrollmentFor($user),
            ])
            ->values();

        $masteredMistakesCount = $mistakes->where('is_mastered', true)->count();
        $totalMistakesCount = $mistakes->count();
        $dueMistakesCount = $mistakes->where('is_due_for_review', true)->count();
        $latestTheta = $unlockedOfficialCompleted->isNotEmpty()
            ? round((float) $unlockedOfficialCompleted->first()->current_theta, 2)
            : null;

        $studyGoals = StudentStudyGoal::query()
            ->with('topic:id,name,color')
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->get()
            ->map(fn (StudentStudyGoal $g): array => $g->toFrontendPayload($latestTheta))
            ->values();

        $practiceExams = Exam::query()
            ->where('status', 'published')
            ->where('practice_enabled', true)
            ->with(['topic:id,name,color'])
            ->withCount(['questions' => fn ($q) => $q->where('is_active', true)])
            ->orderBy('title')
            ->get()
            ->filter(fn (Exam $ex): bool => $ex->questions_count > 0 && $ex->isAccessibleBy($user) && $ex->canStartPracticeFor($user))
            ->map(fn (Exam $ex): array => [
                'id' => $ex->id,
                'title' => $ex->title,
                'topic' => $ex->topic,
                'max_questions' => $ex->max_questions,
                'questions_count' => $ex->questions_count,
            ])
            ->values();

        $canPeerBenchmarks = $entitlements->canUseFeature($user, 'student_peer_benchmarks');
        $peerBenchmarks = $canPeerBenchmarks
            ? [
                'locked' => false,
                ...$engine->computeStudentPeerBenchmarks($user, $unlockedOfficialCompleted),
            ]
            : [
                'locked' => true,
                'overall_percentile' => null,
                'compared_exams_count' => 0,
                'per_exam' => [],
            ];

        $hasUnlimitedPractice = $entitlements->canUseFeature($user, 'unlimited_practice_mistake_bank');
        $practiceUsed30d = ExamAttempt::query()
            ->where('user_id', $user->id)
            ->where('is_practice', true)
            ->where('created_at', '>=', now()->subDays(30))
            ->count();

        $practiceQuota = [
            'unlimited' => $hasUnlimitedPractice,
            'used' => $practiceUsed30d,
            'limit' => $hasUnlimitedPractice ? null : 3,
        ];

        $stats = [
            'total_attempts' => $allAttempts->count(),
            'official_completed' => $officialCompleted->count(),
            'practice_completed' => $allAttempts->where('status', '!=', 'in_progress')->where('is_practice', true)->count(),
            'passed_count' => $passedCount,
            'pass_rate' => $unlockedOfficialCount > 0 ? round(($passedCount / $unlockedOfficialCount) * 100, 1) : null,
            'avg_score' => $unlockedOfficialCompleted->isNotEmpty()
                ? round((float) $unlockedOfficialCompleted->avg('final_score'), 1)
                : null,
            'best_score' => $unlockedOfficialCompleted->isNotEmpty()
                ? round((float) $unlockedOfficialCompleted->max('final_score'), 1)
                : null,
            'latest_theta' => $latestTheta,
            'certificates_count' => $certificates->where('results_hidden', false)->where('is_valid', true)->count(),
            'total_mistakes_count' => $totalMistakesCount,
            'pending_mistakes_count' => max(0, $totalMistakesCount - $masteredMistakesCount),
            'mastered_mistakes_count' => $masteredMistakesCount,
            'due_mistakes_count' => $dueMistakesCount,
        ];

        return Inertia::render('Student/Index', [
            'initialTab' => $initialTab,
            'stats' => $stats,
            'thetaHistory' => $thetaHistory,
            'topicMastery' => $topicMastery->values(),
            'attempts' => $attemptsPayload,
            'certificates' => $certificates,
            'mistakes' => $mistakes->values(),
            'recommendedExams' => $recommendedExams,
            'studyGoals' => $studyGoals,
            'practiceExams' => $practiceExams,
            'peerBenchmarks' => $peerBenchmarks,
            'practiceQuota' => $practiceQuota,
            'topics' => Topic::query()->orderBy('name')->get(['id', 'name', 'color']),
        ]);
    }

    public function toggleMistakeMastered(Request $request, Question $question): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);
        $this->ensureUserEncounteredUnlockedMistake($user, $question);

        $review = StudentMistakeReview::query()->firstOrNew([
            'user_id' => $user->id,
            'question_id' => $question->id,
        ]);

        $review->mastered_at = $review->mastered_at === null ? now() : null;
        $review->save();

        return back()->with(
            'success',
            $review->mastered_at !== null
                ? 'Question marked as mastered in your Mistake Bank.'
                : 'Question moved back to Needs Review.'
        );
    }

    public function updateMistakeNotes(Request $request, Question $question): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);
        $this->ensureUserEncounteredUnlockedMistake($user, $question);

        $validated = $request->validate([
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $notes = trim((string) ($validated['notes'] ?? ''));

        StudentMistakeReview::query()->updateOrCreate(
            [
                'user_id' => $user->id,
                'question_id' => $question->id,
            ],
            [
                'notes' => $notes !== '' ? $notes : null,
            ]
        );

        return back()->with('success', 'Study note saved.');
    }

    /**
     * @param  array<int, int>  $unlockedAttemptIds
     * @return Collection<int, array<string, mixed>>
     */
    private function buildTopicMastery(array $unlockedAttemptIds): Collection
    {
        if (empty($unlockedAttemptIds)) {
            return collect();
        }

        return AttemptAnswer::query()
            ->whereIn('attempt_id', $unlockedAttemptIds)
            ->with(['question.topic:id,name,color', 'attempt.exam.topic:id,name,color'])
            ->get()
            ->groupBy(function (AttemptAnswer $ans): string {
                $topic = $ans->question?->topic ?? $ans->attempt?->exam?->topic;

                return $topic ? "t:{$topic->id}" : 'general';
            })
            ->map(function (Collection $answers): array {
                $firstTopic = $answers->first()?->question?->topic ?? $answers->first()?->attempt?->exam?->topic;
                $total = $answers->count();
                $correct = $answers->where('is_correct', true)->count();

                return [
                    'topic_id' => $firstTopic?->id,
                    'topic' => $firstTopic?->name ?? 'General',
                    'color' => $firstTopic?->color ?? '#4f46e5',
                    'total' => $total,
                    'correct' => $correct,
                    'accuracy' => $total > 0 ? round(($correct / $total) * 100, 1) : 0.0,
                    'avg_difficulty' => round((float) $answers->avg('item_difficulty'), 2),
                ];
            })
            ->sortByDesc('accuracy')
            ->values();
    }

    /**
     * @param  array<int, int>  $unlockedAttemptIds
     * @return Collection<int, array<string, mixed>>
     */
    private function buildMistakeBank(User $user, array $unlockedAttemptIds): Collection
    {
        if (empty($unlockedAttemptIds)) {
            return collect();
        }

        $wrongAnswers = AttemptAnswer::query()
            ->whereIn('attempt_id', $unlockedAttemptIds)
            ->where('is_correct', false)
            ->with([
                'question.topic:id,name,color',
                'attempt:id,exam_id,is_practice,completed_at',
                'attempt.exam:id,title,creator_id,topic_id,practice_enabled,hide_results_until_close,closes_at,starts_at,status,visibility',
                'attempt.exam.topic:id,name,color',
            ])
            ->orderByDesc('id')
            ->get();

        if ($wrongAnswers->isEmpty()) {
            return collect();
        }

        $reviews = StudentMistakeReview::query()
            ->where('user_id', $user->id)
            ->whereIn('question_id', $wrongAnswers->pluck('question_id')->unique()->all())
            ->get()
            ->keyBy('question_id');

        return $wrongAnswers
            ->groupBy('question_id')
            ->map(function (Collection $entries) use ($reviews, $user): ?array {
                /** @var AttemptAnswer $latest */
                $latest = $entries->first();
                $question = $latest->question;
                if (! $question) {
                    return null;
                }

                $exam = $latest->attempt?->exam;
                $topic = $question->topic ?? $exam?->topic;
                /** @var StudentMistakeReview|null $review */
                $review = $reviews->get($question->id);

                return [
                    'question_id' => $question->id,
                    'miss_count' => $entries->count(),
                    'last_missed_at' => ($latest->answered_at ?? $latest->attempt?->completed_at)?->toIso8601String(),
                    'last_selected_option' => $latest->selected_option,
                    'last_attempt_id' => $latest->attempt_id,
                    'is_mastered' => $review?->isMastered() ?? false,
                    'mastered_at' => $review?->mastered_at?->toIso8601String(),
                    'notes' => $review?->notes ?? '',
                    'repetitions' => (int) ($review?->repetitions ?? 0),
                    'interval_days' => (int) ($review?->interval_days ?? 1),
                    'ease_factor' => (float) ($review?->ease_factor ?? 2.5),
                    'last_confidence' => $review?->last_confidence,
                    'last_reviewed_at' => $review?->last_reviewed_at?->toIso8601String(),
                    'next_review_at' => $review?->next_review_at?->toIso8601String(),
                    'is_due_for_review' => $review ? $review->isDueForReview() : true,
                    'ai_tutor_explanation' => $review?->ai_tutor_explanation,
                    'ai_tutor_locale' => $review?->ai_tutor_locale,
                    'exam' => $exam ? [
                        'id' => $exam->id,
                        'title' => $exam->title,
                        'can_practice' => $exam->canStartPracticeFor($user),
                    ] : null,
                    'topic' => $topic,
                    'question' => [
                        ...$question->toRunnerPayload($latest->attempt_id, false, true),
                        'correct_option' => $question->correct_option,
                        'correct_answer_display' => $question->formatCorrectDisplay(),
                        'answer_config' => $question->answer_config,
                        'explanation' => $question->explanation,
                    ],
                ];
            })
            ->filter()
            ->values();
    }

    private function ensureUserEncounteredUnlockedMistake(User $user, Question $question): void
    {
        $missed = AttemptAnswer::query()
            ->where('question_id', $question->id)
            ->where('is_correct', false)
            ->whereHas('attempt', function ($q) use ($user): void {
                $q->where('user_id', $user->id)
                    ->where('status', '!=', 'in_progress');
            })
            ->with('attempt.exam:id,creator_id,hide_results_until_close,closes_at')
            ->get()
            ->contains(fn (AttemptAnswer $ans): bool => ! ($ans->attempt?->exam?->isResultsHiddenFor($user) ?? false));

        abort_unless($missed, 403);
    }
}
