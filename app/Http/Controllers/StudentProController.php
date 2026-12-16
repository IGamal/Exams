<?php

namespace App\Http\Controllers;

use App\Exceptions\AiGovernanceException;
use App\Models\AttemptAnswer;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\StudentMistakeReview;
use App\Models\StudentStudyGoal;
use App\Models\User;
use App\Services\AdaptiveEngineService;
use App\Services\AiQuestionGeneratorService;
use App\Services\AuditLogger;
use App\Services\PlanEntitlementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StudentProController extends Controller
{
    public function __construct(private readonly PlanEntitlementService $entitlements) {}

    public function askAiTutor(
        Request $request,
        Question $question,
        AiQuestionGeneratorService $ai
    ): JsonResponse {
        $user = $request->user();
        abort_unless($user !== null, 403);

        if (! $this->entitlements->canUseFeature($user, 'ai_socratic_tutor')) {
            return response()->json([
                'ok' => false,
                'message' => 'AI Socratic Tutor requires a Student Pro subscription.',
                'reason' => 'pro_required',
            ], 403);
        }

        if (! $this->hasEncounteredUnlockedQuestion($user, $question)) {
            return response()->json([
                'ok' => false,
                'message' => 'You can request AI coaching only for questions from unlocked completed attempts.',
            ], 403);
        }

        $validated = $request->validate([
            'locale' => ['nullable', Rule::in(['en', 'ar'])],
            'student_choice' => ['nullable', 'string', 'max:500'],
        ]);

        $locale = (string) ($validated['locale'] ?? 'en');
        $studentChoice = isset($validated['student_choice']) && trim((string) $validated['student_choice']) !== ''
            ? trim((string) $validated['student_choice'])
            : $this->latestSelectedOption($user, $question);

        try {
            $tutor = $ai->generateSocraticMistakeTutor($question, $studentChoice, $locale, $user);
        } catch (AiGovernanceException $e) {
            return response()->json([
                'ok' => false,
                'message' => $e->getMessage(),
                'reason' => $e->reason,
            ], $e->statusCode);
        }

        StudentMistakeReview::query()->updateOrCreate(
            [
                'user_id' => $user->id,
                'question_id' => $question->id,
            ],
            [
                'ai_tutor_explanation' => $tutor['formatted_summary'] ?? null,
                'ai_tutor_locale' => $locale,
                'ai_tutor_generated_at' => now(),
            ]
        );

        return response()->json([
            'ok' => true,
            'tutor' => $tutor,
        ]);
    }

    public function submitSpacedRepetitionReview(Request $request, Question $question): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);
        abort_unless(
            $this->entitlements->canUseFeature($user, 'spaced_repetition_drills'),
            403,
            'Spaced repetition scheduling requires a Student Pro subscription.'
        );
        abort_unless($this->hasEncounteredUnlockedQuestion($user, $question, mustBeWrong: true), 403);

        $validated = $request->validate([
            'rating' => ['required', Rule::in(['again', 'hard', 'good', 'easy'])],
        ]);

        $review = StudentMistakeReview::query()->firstOrNew([
            'user_id' => $user->id,
            'question_id' => $question->id,
        ]);
        $review->applySpacedRepetitionRating($validated['rating']);
        $review->save();

        return back()->with(
            'success',
            "Spaced repetition updated ({$validated['rating']}). Next review in {$review->interval_days} day(s)."
        );
    }

    public function startTargetedPractice(Request $request, AdaptiveEngineService $engine): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);
        abort_unless(
            $this->entitlements->canUseFeature($user, 'unlimited_practice_mistake_bank'),
            403,
            'Custom targeted practice drills require a Student Pro subscription.'
        );

        if (! $user->isInstructor() && ! $user->hasVerifiedEmail()) {
            return redirect()->route('verification.notice')
                ->with('error', 'Please verify your email address before taking a practice session.');
        }

        $validated = $request->validate([
            'exam_id' => ['required', 'integer', 'exists:exams,id'],
            'topic_ids' => ['nullable', 'array'],
            'topic_ids.*' => ['integer', 'exists:topics,id'],
            'focus_mistakes_only' => ['nullable', 'boolean'],
            'difficulty_band' => ['nullable', Rule::in(['adaptive', 'easy', 'medium', 'hard'])],
            'question_count' => ['nullable', 'integer', 'min:2', 'max:20'],
        ]);

        /** @var Exam $exam */
        $exam = Exam::query()->findOrFail((int) $validated['exam_id']);
        abort_unless($exam->isAccessibleBy($user), 403);

        if (! $exam->canStartPracticeFor($user)) {
            return back()->with('error', 'Practice mode is not enabled on the selected exam.');
        }

        $activeQuestions = $exam->questions()->where('is_active', true)->count();
        if ($activeQuestions === 0) {
            return back()->with('error', 'The selected exam does not have any active calibrated questions yet.');
        }

        $questionIds = [];
        if (! empty($validated['focus_mistakes_only'])) {
            $questionIds = AttemptAnswer::query()
                ->whereHas('attempt', function ($q) use ($user, $exam): void {
                    $q->where('user_id', $user->id)
                        ->where('exam_id', $exam->id)
                        ->where('status', '!=', 'in_progress');
                })
                ->where('is_correct', false)
                ->distinct()
                ->pluck('question_id')
                ->map(fn ($id): int => (int) $id)
                ->all();
        }

        // Close any stale in-progress practice attempt for this exam so the new focus config takes effect cleanly
        ExamAttempt::query()
            ->where('exam_id', $exam->id)
            ->where('user_id', $user->id)
            ->where('is_practice', true)
            ->where('status', 'in_progress')
            ->get()
            ->each(function (ExamAttempt $stale) use ($engine): void {
                $engine->finalizeAttempt($stale, 'manual_submit');
            });

        $focusConfig = [
            'topic_ids' => ! empty($validated['topic_ids'])
                ? array_values(array_unique(array_map('intval', $validated['topic_ids'])))
                : [],
            'question_ids' => $questionIds,
            'difficulty_band' => ($validated['difficulty_band'] ?? 'adaptive') !== 'adaptive'
                ? $validated['difficulty_band']
                : null,
            'question_count' => isset($validated['question_count'])
                ? (int) $validated['question_count']
                : null,
        ];

        $sessionToken = Str::random(40);
        $uaHash = hash('sha256', (string) $request->userAgent());

        $attempt = ExamAttempt::query()->create([
            'exam_id' => $exam->id,
            'user_id' => $user->id,
            'status' => 'in_progress',
            'is_practice' => true,
            'practice_focus_config' => $focusConfig,
            'current_theta' => (float) $exam->initial_theta,
            'current_se' => 1.000,
            'questions_answered' => 0,
            'correct_count' => 0,
            'active_session_token' => $sessionToken,
            'initial_ip' => $request->ip(),
            'initial_user_agent_hash' => $uaHash,
            'last_ip' => $request->ip(),
            'last_user_agent_hash' => $uaHash,
            'violations_count' => 0,
            'device_mismatch_count' => 0,
            'integrity_risk_score' => 0,
            'last_heartbeat_at' => now(),
            'started_at' => now(),
            'expires_at' => $exam->time_limit_minutes > 0 ? now()->addMinutes((int) $exam->time_limit_minutes) : null,
        ]);

        $request->session()->put("attempt_lock_{$attempt->id}", $sessionToken);

        $firstQuestion = $engine->selectNextQuestion($attempt);
        if (! $firstQuestion) {
            $engine->finalizeAttempt($attempt, 'pool_exhausted');

            return redirect()->route('attempts.results', $attempt);
        }

        $attempt->update(['current_question_id' => $firstQuestion->id]);

        return redirect()->route('attempts.show', $attempt);
    }

    public function storeStudyGoal(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);
        abort_unless(
            $this->entitlements->canUseFeature($user, 'student_study_planner'),
            403,
            'Study goals & readiness planner require a Student Pro subscription.'
        );

        $validated = $this->validateStudyGoal($request);
        $goal = StudentStudyGoal::query()->create([
            'user_id' => $user->id,
            ...$this->buildGoalAttributes($validated),
        ]);

        AuditLogger::record($user, 'student.study_goal_created', $goal, $goal->title, [], $request);

        return back()->with('success', "Study goal \"{$goal->title}\" created.");
    }

    public function updateStudyGoal(Request $request, StudentStudyGoal $goal): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null && $goal->user_id === $user->id, 403);
        abort_unless(
            $this->entitlements->canUseFeature($user, 'student_study_planner'),
            403,
            'Study goals & readiness planner require a Student Pro subscription.'
        );

        $validated = $this->validateStudyGoal($request);
        $goal->update($this->buildGoalAttributes($validated));

        return back()->with('success', "Study goal \"{$goal->title}\" updated.");
    }

    public function destroyStudyGoal(Request $request, StudentStudyGoal $goal): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null && $goal->user_id === $user->id, 403);
        abort_unless(
            $this->entitlements->canUseFeature($user, 'student_study_planner'),
            403,
            'Study goals & readiness planner require a Student Pro subscription.'
        );

        $goal->delete();

        return back()->with('success', 'Study goal deleted.');
    }

    public function generateStudyRoadmap(
        Request $request,
        StudentStudyGoal $goal,
        AdaptiveEngineService $engine,
        AiQuestionGeneratorService $ai
    ): RedirectResponse {
        $user = $request->user();
        abort_unless($user !== null && $goal->user_id === $user->id, 403);
        abort_unless(
            $this->entitlements->canUseFeature($user, 'student_study_planner'),
            403,
            'AI Study Roadmap generation requires a Student Pro subscription.'
        );

        $validated = $request->validate([
            'locale' => ['nullable', Rule::in(['en', 'ar'])],
        ]);
        $locale = (string) ($validated['locale'] ?? 'en');

        $completedAttempts = ExamAttempt::query()
            ->where('user_id', $user->id)
            ->where('status', '!=', 'in_progress')
            ->with('exam:id,creator_id,hide_results_until_close,closes_at')
            ->orderByDesc('id')
            ->get()
            ->filter(fn (ExamAttempt $a): bool => ! ($a->exam?->isResultsHiddenFor($user) ?? false));

        $unlockedIds = $completedAttempts->pluck('id')->all();
        $latestOfficial = $completedAttempts->firstWhere('is_practice', false);
        $currentTheta = $latestOfficial ? (float) $latestOfficial->current_theta : null;

        $topicMastery = $this->buildTopicMasterySummary($unlockedIds);
        $missedCount = ! empty($unlockedIds)
            ? AttemptAnswer::query()
                ->whereIn('attempt_id', $unlockedIds)
                ->where('is_correct', false)
                ->distinct('question_id')
                ->count('question_id')
            : 0;

        try {
            $roadmap = $ai->generateStudentStudyRoadmap(
                goal: $goal,
                student: $user,
                topicMastery: $topicMastery,
                pendingMistakesCount: $missedCount,
                locale: $locale,
                currentTheta: $currentTheta
            );
        } catch (AiGovernanceException $e) {
            return back()->with('error', $e->getMessage());
        }

        $goal->update([
            'ai_roadmap' => $roadmap,
            'ai_roadmap_generated_at' => now(),
        ]);

        return back()->with('success', 'Personalized AI study roadmap generated.');
    }

    /**
     * @return array<string, mixed>
     */
    private function validateStudyGoal(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'topic_id' => ['nullable', 'integer', 'exists:topics,id'],
            'target_theta' => ['required', 'numeric', 'min:-2.5', 'max:3.0'],
            'target_score' => ['nullable', 'numeric', 'min:1', 'max:100'],
            'weekly_hours' => ['required', 'integer', 'min:1', 'max:80'],
            'daily_question_goal' => ['required', 'integer', 'min:1', 'max:200'],
            'target_exam_date' => ['nullable', 'date'],
            'status' => ['nullable', Rule::in(['active', 'achieved', 'paused'])],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function buildGoalAttributes(array $validated): array
    {
        $theta = round((float) $validated['target_theta'], 2);
        $targetScore = isset($validated['target_score']) && $validated['target_score'] !== null && $validated['target_score'] !== ''
            ? round((float) $validated['target_score'], 1)
            : round(min(99.0, max(1.0, 50.0 + ($theta * 15.0))), 1);

        return [
            'topic_id' => ! empty($validated['topic_id']) ? (int) $validated['topic_id'] : null,
            'title' => trim((string) $validated['title']),
            'target_theta' => $theta,
            'target_score' => $targetScore,
            'weekly_hours' => (int) $validated['weekly_hours'],
            'daily_question_goal' => (int) $validated['daily_question_goal'],
            'target_exam_date' => ! empty($validated['target_exam_date']) ? $validated['target_exam_date'] : null,
            'status' => $validated['status'] ?? 'active',
            'notes' => isset($validated['notes']) && trim((string) $validated['notes']) !== ''
                ? trim((string) $validated['notes'])
                : null,
        ];
    }

    private function hasEncounteredUnlockedQuestion(User $user, Question $question, bool $mustBeWrong = false): bool
    {
        $query = AttemptAnswer::query()
            ->where('question_id', $question->id)
            ->whereHas('attempt', function ($q) use ($user): void {
                $q->where('user_id', $user->id)
                    ->where('status', '!=', 'in_progress');
            })
            ->with('attempt.exam:id,creator_id,hide_results_until_close,closes_at');

        if ($mustBeWrong) {
            $query->where('is_correct', false);
        }

        return $query->get()
            ->contains(fn (AttemptAnswer $ans): bool => ! ($ans->attempt?->exam?->isResultsHiddenFor($user) ?? false));
    }

    private function latestSelectedOption(User $user, Question $question): ?string
    {
        return AttemptAnswer::query()
            ->where('question_id', $question->id)
            ->whereHas('attempt', fn ($q) => $q->where('user_id', $user->id)->where('status', '!=', 'in_progress'))
            ->latest('id')
            ->value('selected_option');
    }

    /**
     * @param  array<int, int>  $unlockedAttemptIds
     * @return array<int, array<string, mixed>>
     */
    private function buildTopicMasterySummary(array $unlockedAttemptIds): array
    {
        if (empty($unlockedAttemptIds)) {
            return [];
        }

        return AttemptAnswer::query()
            ->whereIn('attempt_id', $unlockedAttemptIds)
            ->with(['question.topic:id,name', 'attempt.exam.topic:id,name'])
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
                    'topic' => $firstTopic?->name ?? 'General',
                    'total' => $total,
                    'correct' => $correct,
                    'accuracy' => $total > 0 ? round(($correct / $total) * 100, 1) : 0.0,
                ];
            })
            ->values()
            ->all();
    }
}
