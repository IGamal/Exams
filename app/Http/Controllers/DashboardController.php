<?php

namespace App\Http\Controllers;

use App\Models\AttemptAnswer;
use App\Models\Certificate;
use App\Models\Exam;
use App\Models\ExamAssignment;
use App\Models\ExamAttempt;
use App\Models\ExamEnrollment;
use App\Models\ExamStudentAccommodation;
use App\Models\Group;
use App\Models\Question;
use App\Models\SiteSetting;
use App\Models\StudentMistakeReview;
use App\Models\Topic;
use App\Models\UserNotification;
use App\Services\AdaptiveEngineService;
use App\Services\PlanEntitlementService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function legalPage(string $slug): Response
    {
        abort_unless(in_array($slug, ['privacy', 'terms', 'faq'], true), 404);
        $settings = SiteSetting::current();

        return Inertia::render('Legal/StaticPage', [
            'pageKey' => $slug,
            'legalContent' => [
                'privacy_en' => $settings->privacy_en ?: SiteSetting::defaultPrivacyEn(),
                'privacy_ar' => $settings->privacy_ar ?: SiteSetting::defaultPrivacyAr(),
                'terms_en' => $settings->terms_en ?: SiteSetting::defaultTermsEn(),
                'terms_ar' => $settings->terms_ar ?: SiteSetting::defaultTermsAr(),
                'faq_items' => is_array($settings->faq_json) && count($settings->faq_json) > 0
                    ? $settings->faq_json
                    : SiteSetting::defaultFaqs(),
            ],
        ]);
    }

    public function index(Request $request, AdaptiveEngineService $engine): Response
    {
        $user = $request->user();

        $topics = Topic::query()
            ->orderBy('name')
            ->get(['id', 'name', 'slug', 'color', 'description']);

        $examsQuery = Exam::query()
            ->with(['topic:id,name,slug,color', 'creator:id,name'])
            ->withCount(['questions' => fn ($q) => $q->where('is_active', true)])
            ->withMin(['questions' => fn ($q) => $q->where('is_active', true)], 'difficulty')
            ->withMax(['questions' => fn ($q) => $q->where('is_active', true)], 'difficulty')
            ->where('status', 'published')
            ->where('visibility', Exam::VISIBILITY_PUBLIC)
            ->orderBy('id');

        if ($request->filled('topic')) {
            $examsQuery->whereHas('topic', fn ($q) => $q->where('slug', $request->string('topic')));
        }

        $activeAttemptByExam = [];
        $activePracticeAttemptByExam = [];
        $bestAttemptByExam = [];
        $completedCountByExam = [];
        $accommodationsByExam = collect();
        $enrolledExamIds = [];
        $studentSummary = null;

        if ($user) {
            $enrolledExamIds = ExamEnrollment::query()
                ->where('user_id', $user->id)
                ->pluck('exam_id')
                ->all();
            $accommodationsByExam = ExamStudentAccommodation::query()
                ->where('user_id', $user->id)
                ->get()
                ->keyBy('exam_id');
            $userAttempts = ExamAttempt::query()
                ->with('exam:id,creator_id,hide_results_until_close,closes_at')
                ->where('user_id', $user->id)
                ->orderByDesc('id')
                ->get();

            foreach ($userAttempts as $attempt) {
                if ($attempt->status === 'in_progress' && ! $attempt->isExpired()) {
                    if ($attempt->is_practice) {
                        $activePracticeAttemptByExam[$attempt->exam_id] ??= $attempt->id;
                    } else {
                        $activeAttemptByExam[$attempt->exam_id] ??= $attempt->id;
                    }
                }
                if ($attempt->status !== 'in_progress' && ! $attempt->is_practice) {
                    $completedCountByExam[$attempt->exam_id] = ($completedCountByExam[$attempt->exam_id] ?? 0) + 1;
                    $isHidden = $attempt->exam?->isResultsHiddenFor($user) ?? false;

                    if (! isset($bestAttemptByExam[$attempt->exam_id])) {
                        $bestAttemptByExam[$attempt->exam_id] = [
                            'id' => $attempt->id,
                            'final_score' => $isHidden ? null : $attempt->final_score,
                            'passed' => $isHidden ? null : $attempt->passed,
                            'theta' => $isHidden ? null : $attempt->current_theta,
                            'results_hidden' => $isHidden,
                        ];
                    } elseif (! $isHidden && ($bestAttemptByExam[$attempt->exam_id]['final_score'] === null || $attempt->final_score > $bestAttemptByExam[$attempt->exam_id]['final_score'])) {
                        $bestAttemptByExam[$attempt->exam_id] = [
                            'id' => $attempt->id,
                            'final_score' => $attempt->final_score,
                            'passed' => $attempt->passed,
                            'theta' => $attempt->current_theta,
                            'results_hidden' => false,
                        ];
                    }
                }
            }

            $officialCompleted = $userAttempts
                ->where('status', '!=', 'in_progress')
                ->where('is_practice', false);

            $unlockedCompletedAttemptIds = $officialCompleted
                ->filter(fn (ExamAttempt $a): bool => ! ($a->exam?->isResultsHiddenFor($user) ?? false))
                ->pluck('id')
                ->all();

            $missedQuestionIds = ! empty($unlockedCompletedAttemptIds)
                ? AttemptAnswer::query()
                    ->whereIn('attempt_id', $unlockedCompletedAttemptIds)
                    ->where('is_correct', false)
                    ->distinct()
                    ->pluck('question_id')
                : collect();

            $masteredCount = $missedQuestionIds->isNotEmpty()
                ? StudentMistakeReview::query()
                    ->where('user_id', $user->id)
                    ->whereIn('question_id', $missedQuestionIds)
                    ->whereNotNull('mastered_at')
                    ->count()
                : 0;

            $hasUnlimitedPractice = app(PlanEntitlementService::class)->canUseFeature($user, 'unlimited_practice_mistake_bank');
            $practiceUsed30d = ExamAttempt::query()
                ->where('user_id', $user->id)
                ->where('is_practice', true)
                ->where('created_at', '>=', now()->subDays(30))
                ->count();

            $studentSummary = [
                'completed_count' => $officialCompleted->count(),
                'certificates_count' => Certificate::query()->where('user_id', $user->id)->whereNull('revoked_at')->count(),
                'open_mistakes_count' => max(0, $missedQuestionIds->count() - $masteredCount),
                'total_mistakes_count' => $missedQuestionIds->count(),
                'practice_used_30d' => $practiceUsed30d,
                'practice_limit' => $hasUnlimitedPractice ? null : 3,
            ];
        }

        $exams = $examsQuery->get()->map(function (Exam $exam) use ($activeAttemptByExam, $activePracticeAttemptByExam, $bestAttemptByExam, $completedCountByExam, $accommodationsByExam, $enrolledExamIds, $engine, $user) {
            /** @var ExamStudentAccommodation|null $acc */
            $acc = $accommodationsByExam->get($exam->id);
            $effectiveClosesAt = $acc?->custom_closes_at ?? $exam->closes_at;
            $effectiveMaxAttempts = $exam->max_attempts !== null
                ? (int) $exam->max_attempts + (int) ($acc?->extra_attempts ?? 0)
                : null;
            $effectiveTimeLimit = ($exam->time_limit_minutes > 0 && $acc)
                ? $acc->effectiveTimeLimitMinutes((int) $exam->time_limit_minutes)
                : (int) $exam->time_limit_minutes;

            $attemptsUsed = $completedCountByExam[$exam->id] ?? 0;
            $notOpenedYet = $exam->starts_at !== null && now()->lt($exam->starts_at);
            $isClosed = $effectiveClosesAt !== null && now()->gt($effectiveClosesAt);
            $limitReached = $effectiveMaxAttempts !== null && $attemptsUsed >= $effectiveMaxAttempts;

            return [
                'id' => $exam->id,
                'title' => $exam->title,
                'slug' => $exam->slug,
                'description' => $exam->description,
                'visibility' => $exam->visibility ?? Exam::VISIBILITY_PUBLIC,
                'adaptive_mode' => $exam->adaptive_mode,
                'selection_strategy' => $exam->selection_strategy ?? Exam::SELECTION_DETERMINISTIC,
                'min_questions' => $exam->min_questions,
                'max_questions' => $exam->max_questions,
                'target_se' => $exam->target_se,
                'passing_score' => $engine->thetaToScaledScore((float) $exam->passing_theta),
                'time_limit_minutes' => $effectiveTimeLimit,
                'base_time_limit_minutes' => $exam->time_limit_minutes,
                'show_feedback_immediately' => $exam->show_feedback_immediately,
                'practice_enabled' => (bool) $exam->practice_enabled,
                'can_practice' => $exam->canStartPracticeFor($user),
                'starts_at' => $exam->starts_at?->toIso8601String(),
                'closes_at' => $effectiveClosesAt?->toIso8601String(),
                'max_attempts' => $effectiveMaxAttempts,
                'accommodation' => $acc ? [
                    'time_multiplier' => $acc->time_multiplier,
                    'extra_minutes' => $acc->extra_minutes,
                    'extra_attempts' => $acc->extra_attempts,
                    'custom_closes_at' => $acc->custom_closes_at?->toIso8601String(),
                ] : null,
                'requires_pin' => $exam->requiresPin(),
                'requires_voucher' => $exam->requiresVoucher(),
                'access_price' => $exam->access_price,
                'access_currency' => $exam->access_currency ?? 'USD',
                'has_enrollment' => in_array($exam->id, $enrolledExamIds, true),
                'proctoring_enabled' => (bool) $exam->proctoring_enabled,
                'require_fullscreen' => (bool) $exam->require_fullscreen,
                'hide_results_until_close' => (bool) $exam->hide_results_until_close,
                'attempts_used' => $attemptsUsed,
                'schedule_status' => $isClosed ? 'closed' : ($notOpenedYet ? 'upcoming' : 'open'),
                'limit_reached' => $limitReached && ! isset($activeAttemptByExam[$exam->id]),
                'questions_count' => $exam->questions_count,
                'difficulty_min' => $exam->questions_min_difficulty !== null ? round((float) $exam->questions_min_difficulty, 2) : -2.0,
                'difficulty_max' => $exam->questions_max_difficulty !== null ? round((float) $exam->questions_max_difficulty, 2) : 2.0,
                'topic' => $exam->topic,
                'creator' => $exam->creator,
                'active_attempt_id' => $activeAttemptByExam[$exam->id] ?? null,
                'active_practice_attempt_id' => $activePracticeAttemptByExam[$exam->id] ?? null,
                'best_attempt' => $bestAttemptByExam[$exam->id] ?? null,
            ];
        });

        $recentAttempts = [];
        if ($user) {
            $recentAttempts = ExamAttempt::query()
                ->with(['exam:id,title,slug,passing_theta,topic_id,creator_id,hide_results_until_close,closes_at', 'exam.topic:id,name,color', 'certificate:id,attempt_id,certificate_code'])
                ->where('user_id', $user->id)
                ->orderByDesc('id')
                ->limit(8)
                ->get()
                ->map(function (ExamAttempt $a) use ($engine, $user): array {
                    $resultsHidden = $a->exam?->isResultsHiddenFor($user) ?? false;

                    return [
                        'id' => $a->id,
                        'exam_id' => $a->exam_id,
                        'exam_title' => $a->exam?->title,
                        'topic' => $a->exam?->topic,
                        'status' => $a->status,
                        'is_practice' => (bool) $a->is_practice,
                        'results_hidden' => $resultsHidden,
                        'current_theta' => $resultsHidden ? null : $a->current_theta,
                        'current_se' => $resultsHidden ? null : $a->current_se,
                        'final_score' => $resultsHidden ? null : $a->final_score,
                        'passed' => $resultsHidden ? null : $a->passed,
                        'proficiency_band' => $resultsHidden ? null : $engine->proficiencyBand((float) $a->current_theta),
                        'certificate_code' => (! $resultsHidden && $a->certificate) ? $a->certificate->certificate_code : null,
                        'questions_answered' => $a->questions_answered,
                        'correct_count' => $resultsHidden ? null : $a->correct_count,
                        'termination_reason' => $a->termination_reason,
                        'started_at' => $a->started_at?->toIso8601String(),
                        'completed_at' => $a->completed_at?->toIso8601String(),
                    ];
                });
        }

        $enrolledGroups = [];
        $assignedExams = [];
        if ($user) {
            $groups = $user->groups()
                ->where('is_active', true)
                ->with('teacher:id,name')
                ->get(['groups.id', 'groups.name', 'groups.code', 'groups.color', 'groups.teacher_id']);

            $enrolledGroups = $groups->map(fn (Group $g): array => [
                'id' => $g->id,
                'name' => $g->name,
                'code' => $g->code,
                'color' => $g->color,
                'teacher_name' => $g->teacher?->name,
            ])->values();

            $groupIds = $groups->pluck('id')->all();
            if (! empty($groupIds)) {
                $assignmentModels = ExamAssignment::query()
                    ->whereIn('group_id', $groupIds)
                    ->with(['group:id,name,code,color', 'exam:id,title,status,visibility,topic_id,creator_id,time_limit_minutes,min_questions,max_questions,starts_at,closes_at,max_attempts,access_pin,practice_enabled,proctoring_enabled,hide_results_until_close', 'exam.topic:id,name,color'])
                    ->whereHas('exam', fn ($q) => $q->where('status', 'published'))
                    ->orderBy('due_at')
                    ->get();

                // Automatically emit an in-app due-soon notification once when a pending assignment is within 48h of deadline
                foreach ($assignmentModels as $dueCandidate) {
                    if (
                        $dueCandidate->due_at !== null
                        && $dueCandidate->due_at->isFuture()
                        && $dueCandidate->due_at->lte(now()->addHours(48))
                        && ! isset($completedCountByExam[$dueCandidate->exam_id])
                        && $dueCandidate->exam !== null
                    ) {
                        $alreadyNotified = UserNotification::query()
                            ->where('user_id', $user->id)
                            ->where('type', 'deadline_reminder')
                            ->where('metadata->assignment_id', $dueCandidate->id)
                            ->exists();

                        if (! $alreadyNotified) {
                            $dueFormatted = $dueCandidate->due_at->format('M j, H:i');
                            UserNotification::notifyUser(
                                userId: $user->id,
                                type: 'deadline_reminder',
                                titleEn: "Upcoming Deadline: {$dueCandidate->exam->title}",
                                titleAr: "اقترب الموعد النهائي: {$dueCandidate->exam->title}",
                                bodyEn: "Complete your assigned exam before {$dueFormatted}.",
                                bodyAr: "يُرجى إتمام الاختبار المكلف به قبل {$dueFormatted}.",
                                actionUrl: "/exams/{$dueCandidate->exam_id}/take",
                                metadata: ['assignment_id' => $dueCandidate->id, 'exam_id' => $dueCandidate->exam_id],
                            );
                        }
                    }
                }

                $assignedExams = $assignmentModels
                    ->map(function (ExamAssignment $a) use ($activeAttemptByExam, $activePracticeAttemptByExam, $bestAttemptByExam, $completedCountByExam, $accommodationsByExam, $user): array {
                        /** @var ExamStudentAccommodation|null $acc */
                        $acc = $accommodationsByExam->get($a->exam_id);
                        $effectiveClosesAt = $acc?->custom_closes_at ?? $a->exam?->closes_at;
                        $effectiveMaxAttempts = $a->exam?->max_attempts !== null
                            ? (int) $a->exam->max_attempts + (int) ($acc?->extra_attempts ?? 0)
                            : null;
                        $effectiveTimeLimit = ($a->exam && $a->exam->time_limit_minutes > 0 && $acc)
                            ? $acc->effectiveTimeLimitMinutes((int) $a->exam->time_limit_minutes)
                            : (int) ($a->exam?->time_limit_minutes ?? 0);

                        $attemptsUsed = $completedCountByExam[$a->exam_id] ?? 0;
                        $notOpened = $a->exam?->starts_at !== null && now()->lt($a->exam->starts_at);
                        $isClosed = $effectiveClosesAt !== null && now()->gt($effectiveClosesAt);
                        $limitReached = $effectiveMaxAttempts !== null && $attemptsUsed >= $effectiveMaxAttempts;

                        return [
                            'id' => $a->id,
                            'exam_id' => $a->exam_id,
                            'group' => $a->group,
                            'exam' => $a->exam ? [
                                'id' => $a->exam->id,
                                'title' => $a->exam->title,
                                'status' => $a->exam->status,
                                'visibility' => $a->exam->visibility ?? Exam::VISIBILITY_PUBLIC,
                                'topic_id' => $a->exam->topic_id,
                                'time_limit_minutes' => $effectiveTimeLimit,
                                'min_questions' => $a->exam->min_questions,
                                'max_questions' => $a->exam->max_questions,
                                'requires_pin' => $a->exam->requiresPin(),
                                'practice_enabled' => (bool) $a->exam->practice_enabled,
                                'can_practice' => $a->exam->canStartPracticeFor($user),
                                'proctoring_enabled' => (bool) $a->exam->proctoring_enabled,
                                'topic' => $a->exam->topic,
                            ] : null,
                            'accommodation' => $acc ? [
                                'time_multiplier' => $acc->time_multiplier,
                                'extra_minutes' => $acc->extra_minutes,
                                'extra_attempts' => $acc->extra_attempts,
                                'custom_closes_at' => $acc->custom_closes_at?->toIso8601String(),
                            ] : null,
                            'due_at' => $a->due_at?->toIso8601String(),
                            'notes' => $a->notes,
                            'active_attempt_id' => $activeAttemptByExam[$a->exam_id] ?? null,
                            'active_practice_attempt_id' => $activePracticeAttemptByExam[$a->exam_id] ?? null,
                            'best_attempt' => $bestAttemptByExam[$a->exam_id] ?? null,
                            'attempts_used' => $attemptsUsed,
                            'schedule_status' => $isClosed ? 'closed' : ($notOpened ? 'upcoming' : 'open'),
                            'limit_reached' => $limitReached && ! isset($activeAttemptByExam[$a->exam_id]),
                        ];
                    })
                    ->values();
            }
        }

        return Inertia::render('Dashboard', [
            'topics' => $topics,
            'selectedTopic' => $request->string('topic')->toString(),
            'exams' => $exams,
            'recentAttempts' => $recentAttempts,
            'enrolledGroups' => $enrolledGroups,
            'assignedExams' => $assignedExams,
            'studentSummary' => $studentSummary,
            'stats' => [
                'published_exams' => Exam::where('status', 'published')->where('visibility', Exam::VISIBILITY_PUBLIC)->count(),
                'calibrated_items' => Question::where('is_active', true)->count(),
                'completed_attempts' => ExamAttempt::where('status', '!=', 'in_progress')->where('is_practice', false)->count(),
            ],
        ]);
    }

    public function joinGroup(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);

        $validated = $request->validate([
            'code' => ['required', 'string', 'max:24'],
        ]);

        $code = Str::upper(trim($validated['code']));
        $group = Group::query()
            ->where('code', $code)
            ->where('is_active', true)
            ->first();

        if (! $group) {
            return back()->with('error', 'No active group found with that join code.');
        }

        $group->members()->syncWithoutDetaching([
            $user->id => ['joined_at' => now()],
        ]);

        return back()->with('success', "Joined group \"{$group->name}\".");
    }
}
