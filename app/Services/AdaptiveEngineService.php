<?php

namespace App\Services;

use App\Models\AttemptAnswer;
use App\Models\Certificate;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Group;
use App\Models\Question;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Support\Collection;

class AdaptiveEngineService
{
    private const THETA_MIN = -3.5;

    private const THETA_MAX = 3.5;

    private const THETA_STEP = 0.05;

    /**
     * Compute probability of a correct response under 2PL or 3PL IRT.
     */
    public function probabilityCorrect(float $theta, Question $question, string $mode = 'irt_3pl'): float
    {
        $a = max(0.1, (float) $question->discrimination);
        $b = (float) $question->difficulty;
        $c = $mode === 'irt_2pl' ? 0.0 : min(0.45, max(0.0, (float) $question->guessing));

        $exponent = max(-20.0, min(20.0, -$a * ($theta - $b)));
        $logistic = 1.0 / (1.0 + exp($exponent));

        return $c + (1.0 - $c) * $logistic;
    }

    /**
     * Compute Fisher Information I_i(theta) for an item at a given ability theta.
     */
    public function fisherInformation(float $theta, Question $question, string $mode = 'irt_3pl'): float
    {
        $a = max(0.1, (float) $question->discrimination);
        $c = $mode === 'irt_2pl' ? 0.0 : min(0.45, max(0.0, (float) $question->guessing));

        $p = $this->probabilityCorrect($theta, $question, $mode);
        $q = 1.0 - $p;

        if ($p <= 1e-9 || $q <= 1e-9 || (1.0 - $c) <= 1e-9) {
            return 0.0;
        }

        $num = ($a ** 2) * (($p - $c) ** 2) * $q;
        $den = ((1.0 - $c) ** 2) * $p;

        return $den > 0.0 ? $num / $den : 0.0;
    }

    /**
     * Estimate candidate ability (theta) and Standard Error (SE) using
     * Bayesian Expected A Posteriori (EAP) over a quadrature grid.
     *
     * @param  Collection<int, AttemptAnswer>  $answers
     * @return array{theta: float, se: float}
     */
    public function estimateAbility(Collection $answers, float $priorMean = 0.0, string $mode = 'irt_3pl'): array
    {
        $gradedAnswers = $answers
            ->filter(fn (AttemptAnswer $answer): bool => ! $answer->isPendingGrading() && $answer->question !== null)
            ->values();

        if ($gradedAnswers->isEmpty()) {
            return [
                'theta' => round($this->clampTheta($priorMean), 3),
                'se' => 1.000,
            ];
        }

        $grid = [];
        $logWeights = [];
        $priorSd = 1.0;

        for ($t = self::THETA_MIN; $t <= self::THETA_MAX + 1e-6; $t += self::THETA_STEP) {
            $theta = round($t, 4);
            $grid[] = $theta;

            // Normal prior log-density
            $z = ($theta - $priorMean) / $priorSd;
            $logPost = -0.5 * ($z ** 2);

            foreach ($gradedAnswers as $answer) {
                $question = $answer->question;
                if (! $question) {
                    continue;
                }

                $p = $this->probabilityCorrect($theta, $question, $mode);
                $p = max(1e-6, min(1.0 - 1e-6, $p));
                $logPost += $answer->is_correct ? log($p) : log(1.0 - $p);
            }

            $logWeights[] = $logPost;
        }

        // Log-sum-exp normalization for numerical stability
        $maxLog = max($logWeights);
        $weights = [];
        $weightSum = 0.0;

        foreach ($logWeights as $lw) {
            $w = exp($lw - $maxLog);
            $weights[] = $w;
            $weightSum += $w;
        }

        if ($weightSum <= 0.0) {
            return [
                'theta' => round($this->clampTheta($priorMean), 3),
                'se' => 1.000,
            ];
        }

        $mean = 0.0;
        foreach ($grid as $idx => $theta) {
            $mean += $theta * ($weights[$idx] / $weightSum);
        }

        $variance = 0.0;
        foreach ($grid as $idx => $theta) {
            $variance += (($theta - $mean) ** 2) * ($weights[$idx] / $weightSum);
        }

        return [
            'theta' => round($this->clampTheta($mean), 3),
            'se' => round(max(0.05, sqrt($variance)), 3),
        ];
    }

    /**
     * Select the next best item using Maximum Fisher Information with gentle
     * sub-topic balancing so multi-topic exams sample across domains.
     */
    public function selectNextQuestion(ExamAttempt $attempt): ?Question
    {
        $exam = $attempt->exam()->first();
        if (! $exam) {
            return null;
        }

        $answeredQuestionIds = $attempt->answers()->pluck('question_id')->all();

        $candidates = Question::query()
            ->where('exam_id', $exam->id)
            ->where('is_active', true)
            ->whereNotIn('id', $answeredQuestionIds)
            ->get();

        if ($candidates->isEmpty()) {
            return null;
        }

        if ($attempt->is_practice && is_array($attempt->practice_focus_config) && $attempt->practice_focus_config !== []) {
            $focus = $attempt->practice_focus_config;

            if (! empty($focus['question_ids']) && is_array($focus['question_ids'])) {
                $targetIds = array_map('intval', $focus['question_ids']);
                $filtered = $candidates->filter(fn (Question $q): bool => in_array((int) $q->id, $targetIds, true))->values();
                if ($filtered->isNotEmpty()) {
                    $candidates = $filtered;
                }
            }

            if (! empty($focus['topic_ids']) && is_array($focus['topic_ids'])) {
                $topicIds = array_map('intval', $focus['topic_ids']);
                $filtered = $candidates->filter(fn (Question $q): bool => in_array((int) $q->topic_id, $topicIds, true))->values();
                if ($filtered->isNotEmpty()) {
                    $candidates = $filtered;
                }
            }

            $band = $focus['difficulty_band'] ?? null;
            if (is_string($band) && in_array($band, ['easy', 'medium', 'hard'], true)) {
                $filtered = $candidates->filter(function (Question $q) use ($band): bool {
                    $b = (float) $q->difficulty;

                    return match ($band) {
                        'easy' => $b < -0.4,
                        'hard' => $b > 0.8,
                        default => $b >= -0.4 && $b <= 0.8,
                    };
                })->values();
                if ($filtered->isNotEmpty()) {
                    $candidates = $filtered;
                }
            }
        }

        // Count how many questions per sub-topic have already been asked
        $topicCounts = $attempt->answers()
            ->with('question:id,topic_id')
            ->get()
            ->groupBy(fn (AttemptAnswer $a) => (int) ($a->question?->topic_id ?? 0))
            ->map->count()
            ->all();

        $theta = (float) $attempt->current_theta;
        $mode = $exam->adaptive_mode ?? 'irt_3pl';

        $weakTopicWeights = [];
        $missedQuestionIds = [];
        if ($attempt->is_practice && $attempt->user_id) {
            $pastMisses = AttemptAnswer::query()
                ->whereHas('attempt', function ($q) use ($attempt): void {
                    $q->where('user_id', $attempt->user_id)
                        ->where('id', '!=', $attempt->id)
                        ->where('status', '!=', 'in_progress');
                })
                ->where('is_correct', false)
                ->where('grading_status', '!=', 'pending')
                ->with('question:id,topic_id')
                ->get(['id', 'question_id']);

            $missedQuestionIds = $pastMisses->pluck('question_id')->unique()->all();
            $weakTopicWeights = $pastMisses
                ->groupBy(fn (AttemptAnswer $a): int => (int) ($a->question?->topic_id ?? 0))
                ->map->count()
                ->all();
        }

        $picked = $this->pickCandidateFromPool(
            exam: $exam,
            candidates: $candidates,
            topicCounts: $topicCounts,
            answeredCount: count($answeredQuestionIds),
            theta: $theta,
            mode: $mode,
            isPractice: (bool) $attempt->is_practice,
            weakTopicWeights: $weakTopicWeights,
            missedQuestionIds: $missedQuestionIds,
        );

        return $picked['question'] ?? null;
    }

    /**
     * Select a single candidate from the pool honoring Content Blueprinting quotas/weights
     * and the exam's configured selection strategy (deterministic, randomesque Top-K, or pure random).
     *
     * @param  Collection<int, Question>  $candidates
     * @param  array<int, int>  $topicCounts
     * @param  array<int, int>  $weakTopicWeights
     * @param  array<int, int>  $missedQuestionIds
     * @return array{question: ?Question, info: ?float}
     */
    private function pickCandidateFromPool(
        Exam $exam,
        Collection $candidates,
        array $topicCounts,
        int $answeredCount,
        float $theta,
        string $mode,
        bool $isPractice = false,
        array $weakTopicWeights = [],
        array $missedQuestionIds = [],
    ): array {
        if ($candidates->isEmpty()) {
            return ['question' => null, 'info' => null];
        }

        $blueprintRules = $this->normalizeBlueprintRules($exam);
        $maxQuestions = max(1, (int) $exam->max_questions);
        $remainingSlots = max(1, $maxQuestions - $answeredCount);

        $eligible = $candidates;

        if ($blueprintRules !== []) {
            // 1. Respect hard max_items caps per topic whenever alternative candidates remain
            $underMax = $eligible->filter(function (Question $q) use ($blueprintRules, $topicCounts): bool {
                $tid = (int) ($q->topic_id ?? 0);
                if (! isset($blueprintRules[$tid])) {
                    return true;
                }
                $maxAllowed = $blueprintRules[$tid]['max_items'];
                if ($maxAllowed === null) {
                    return true;
                }

                return (int) ($topicCounts[$tid] ?? 0) < $maxAllowed;
            })->values();

            if ($underMax->isNotEmpty()) {
                $eligible = $underMax;
            }

            // 2. Enforce urgent min_items guarantees when remaining slots are tight
            $unmetMinTopicIds = [];
            $totalUnmetMin = 0;
            foreach ($blueprintRules as $tid => $rule) {
                $minReq = (int) ($rule['min_items'] ?? 0);
                $asked = (int) ($topicCounts[$tid] ?? 0);
                if ($minReq > $asked) {
                    $unmetMinTopicIds[] = $tid;
                    $totalUnmetMin += ($minReq - $asked);
                }
            }

            if ($unmetMinTopicIds !== [] && $remainingSlots <= $totalUnmetMin) {
                $urgentPool = $eligible->filter(
                    fn (Question $q): bool => in_array((int) ($q->topic_id ?? 0), $unmetMinTopicIds, true)
                )->values();

                if ($urgentPool->isNotEmpty()) {
                    $eligible = $urgentPool;
                }
            }
        }

        $strategy = $exam->selection_strategy ?? Exam::SELECTION_DETERMINISTIC;

        // Pure Random Subset mode: pick uniformly at random (honoring blueprint quotas/weights)
        if ($strategy === Exam::SELECTION_RANDOM) {
            $pool = $eligible;

            if ($blueprintRules !== []) {
                // Prioritize topics below min_items or behind their target weight_percent
                $underWeight = $eligible->filter(function (Question $q) use ($blueprintRules, $topicCounts, $maxQuestions): bool {
                    $tid = (int) ($q->topic_id ?? 0);
                    if (! isset($blueprintRules[$tid])) {
                        return false;
                    }
                    $rule = $blueprintRules[$tid];
                    $asked = (int) ($topicCounts[$tid] ?? 0);
                    $minReq = (int) ($rule['min_items'] ?? 0);
                    if ($asked < $minReq) {
                        return true;
                    }
                    $target = ($rule['weight_percent'] / 100.0) * $maxQuestions;

                    return $asked < $target;
                })->values();

                if ($underWeight->isNotEmpty()) {
                    $pool = $underWeight;
                }
            }

            /** @var Question $chosen */
            $chosen = $pool->random();
            $info = $this->fisherInformation($theta, $chosen, $mode);

            return [
                'question' => $chosen,
                'info' => round($info, 4),
            ];
        }

        $scored = $eligible->map(function (Question $question) use ($theta, $mode, $topicCounts, $isPractice, $weakTopicWeights, $missedQuestionIds, $blueprintRules, $maxQuestions): array {
            $info = $this->fisherInformation($theta, $question, $mode);
            $topicKey = (int) ($question->topic_id ?? 0);
            $priorInTopic = (int) ($topicCounts[$topicKey] ?? 0);

            if ($blueprintRules !== []) {
                $rule = $blueprintRules[$topicKey] ?? null;
                if ($rule !== null) {
                    $minReq = (int) ($rule['min_items'] ?? 0);
                    $targetCount = max(0.0, ($rule['weight_percent'] / 100.0) * $maxQuestions);

                    if ($priorInTopic < $minReq) {
                        $topicFactor = 2.25;
                    } elseif ($targetCount > 0.0 && $priorInTopic < $targetCount) {
                        $deficitRatio = ($targetCount - $priorInTopic) / max(1.0, $targetCount);
                        $topicFactor = 1.0 + (0.9 * $deficitRatio);
                    } else {
                        $topicFactor = 0.35 / (1.0 + 0.35 * $priorInTopic);
                    }
                } else {
                    $topicFactor = 0.5 / (1.0 + 0.35 * $priorInTopic);
                }
            } else {
                // Default gentle topic-balancing dampener
                $topicFactor = 1.0 / (1.0 + 0.35 * $priorInTopic);
            }

            $exposureFactor = 1.0 / (1.0 + 0.02 * min(25, (int) $question->exposure_count));

            // In Practice Mode, gently steer toward the learner's historical weak topics & previously missed items
            $practiceBoost = 1.0;
            if ($isPractice) {
                $topicMisses = (int) ($weakTopicWeights[$topicKey] ?? 0);
                if ($topicMisses > 0) {
                    $practiceBoost += 0.25 * min(3, $topicMisses);
                }
                if (in_array($question->id, $missedQuestionIds, true)) {
                    $practiceBoost *= 1.3;
                }
            }

            return [
                'question' => $question,
                'score' => $info * $topicFactor * $exposureFactor * $practiceBoost,
                'info' => round($info, 4),
            ];
        })->sortByDesc('score')->values();

        if ($strategy === Exam::SELECTION_RANDOMESQUE && $scored->count() > 1) {
            $k = max(2, min(10, (int) ($exam->randomesque_k ?? 3)));
            $topSlice = $scored->take(min($k, $scored->count()))->values();
            $picked = $topSlice->get(random_int(0, $topSlice->count() - 1));

            return [
                'question' => $picked['question'] ?? null,
                'info' => $picked['info'] ?? null,
            ];
        }

        $best = $scored->first();

        return [
            'question' => $best['question'] ?? null,
            'info' => $best['info'] ?? null,
        ];
    }

    /**
     * @return array<int, array{topic_id: int, weight_percent: float, min_items: ?int, max_items: ?int}>
     */
    public function normalizeBlueprintRules(Exam $exam): array
    {
        $raw = $exam->content_blueprint;
        if (! is_array($raw) || $raw === []) {
            return [];
        }

        $rules = [];
        foreach ($raw as $entry) {
            if (! is_array($entry)) {
                continue;
            }
            $tid = isset($entry['topic_id']) ? (int) $entry['topic_id'] : 0;
            if ($tid <= 0) {
                continue;
            }
            $weight = isset($entry['weight_percent']) && is_numeric($entry['weight_percent'])
                ? max(0.0, min(100.0, (float) $entry['weight_percent']))
                : 0.0;
            $minItems = isset($entry['min_items']) && $entry['min_items'] !== '' && is_numeric($entry['min_items'])
                ? max(0, (int) $entry['min_items'])
                : null;
            $maxItems = isset($entry['max_items']) && $entry['max_items'] !== '' && is_numeric($entry['max_items'])
                ? max(0, (int) $entry['max_items'])
                : null;

            if ($minItems !== null && $maxItems !== null && $maxItems < $minItems) {
                $maxItems = $minItems;
            }

            $rules[$tid] = [
                'topic_id' => $tid,
                'weight_percent' => $weight,
                'min_items' => $minItems,
                'max_items' => $maxItems,
            ];
        }

        return $rules;
    }

    /**
     * Record a student's answer, update theta/SE, and either select the next
     * adaptive item or finalize the attempt if stopping rules are satisfied.
     *
     * @return array{attempt: ExamAttempt, answer: AttemptAnswer, next_question: ?Question, completed: bool}
     */
    public function submitAnswer(
        ExamAttempt $attempt,
        Question $question,
        string $selectedOption,
        int $responseTimeSeconds = 0
    ): array {
        $exam = $attempt->exam;
        $mode = $exam->adaptive_mode ?? 'irt_3pl';

        $thetaBefore = (float) $attempt->current_theta;
        $normalizedSelection = $question->normalizeAnswerForType($selectedOption);
        $isManual = $question->isManualGraded();
        $isCorrect = $isManual ? false : $question->isCorrectSelection($normalizedSelection);
        $itemInfo = $this->fisherInformation($thetaBefore, $question, $mode);

        $stepNumber = (int) $attempt->questions_answered + 1;

        $answer = AttemptAnswer::create([
            'attempt_id' => $attempt->id,
            'question_id' => $question->id,
            'step_number' => $stepNumber,
            'selected_option' => $normalizedSelection,
            'is_correct' => $isCorrect,
            'grading_status' => $isManual ? 'pending' : 'auto',
            'awarded_points' => null,
            'max_points' => $isManual ? $question->essayMaxPoints() : null,
            'response_time_seconds' => max(0, $responseTimeSeconds),
            'theta_before' => $thetaBefore,
            'theta_after' => $thetaBefore,
            'se_after' => (float) $attempt->current_se,
            'item_difficulty' => (float) $question->difficulty,
            'item_information' => round($itemInfo, 4),
            'answered_at' => now(),
        ]);

        $question->increment('exposure_count');

        $allAnswers = $attempt->answers()->with('question')->get();
        $estimate = $this->estimateAbility($allAnswers, (float) $exam->initial_theta, $mode);

        $answer->update([
            'theta_after' => $estimate['theta'],
            'se_after' => $estimate['se'],
        ]);

        $attempt->questions_answered = $stepNumber;
        $attempt->correct_count = (int) $attempt->correct_count + ($isCorrect ? 1 : 0);
        $attempt->current_theta = $estimate['theta'];
        $attempt->current_se = $estimate['se'];

        $terminationReason = $this->evaluateStoppingRule($attempt, $exam);
        $nextQuestion = null;

        if ($terminationReason === null) {
            $nextQuestion = $this->selectNextQuestion($attempt);
            if ($nextQuestion === null) {
                $terminationReason = 'pool_exhausted';
            }
        }

        if ($terminationReason !== null) {
            $this->finalizeAttempt($attempt, $terminationReason);
        } else {
            $attempt->current_question_id = $nextQuestion->id;
            $attempt->save();
        }

        return [
            'attempt' => $attempt->fresh(),
            'answer' => $answer->fresh(),
            'next_question' => $nextQuestion,
            'completed' => $terminationReason !== null,
        ];
    }

    public function evaluateStoppingRule(ExamAttempt $attempt, Exam $exam): ?string
    {
        if ($attempt->isExpired()) {
            return 'time_expired';
        }

        if (
            $attempt->is_practice
            && is_array($attempt->practice_focus_config)
            && ! empty($attempt->practice_focus_config['question_count'])
        ) {
            $customCap = max(1, min((int) $exam->max_questions, (int) $attempt->practice_focus_config['question_count']));
            if ((int) $attempt->questions_answered >= $customCap) {
                return 'max_questions';
            }
        }

        if ((int) $attempt->questions_answered >= (int) $exam->max_questions) {
            return 'max_questions';
        }

        if (
            (int) $attempt->questions_answered >= (int) $exam->min_questions &&
            (float) $attempt->current_se <= (float) $exam->target_se
        ) {
            return 'precision_reached';
        }

        return null;
    }

    public function finalizeAttempt(ExamAttempt $attempt, string $reason = 'manual_submit'): ExamAttempt
    {
        $exam = $attempt->exam;
        $theta = (float) $attempt->current_theta;

        $attempt->status = $reason === 'time_expired' ? 'expired' : 'completed';
        $attempt->termination_reason = $reason;
        $attempt->final_score = $this->thetaToScaledScore($theta);
        $attempt->passed = $theta >= (float) $exam->passing_theta;
        $attempt->current_question_id = null;
        $attempt->completed_at = now();
        $attempt->integrity_risk_score = $this->computeIntegrityRiskScore($attempt);
        $attempt->save();

        $hasPendingGrading = $attempt->hasPendingGrading();

        if ($attempt->passed && ! $attempt->is_practice && ! $hasPendingGrading) {
            $this->issueCertificateIfEligible($attempt, $exam);
        }

        if ($exam && ! $attempt->is_practice && $exam->creator_id) {
            try {
                app(WebhookDispatcherService::class)->dispatch(
                    (int) $exam->creator_id,
                    'attempt.completed',
                    [
                        'attempt_id' => $attempt->id,
                        'exam_id' => $exam->id,
                        'exam_title' => $exam->title,
                        'user_id' => $attempt->user_id,
                        'status' => $attempt->status,
                        'final_score' => $attempt->final_score,
                        'theta' => $attempt->current_theta,
                        'passed' => (bool) $attempt->passed,
                        'integrity_risk_score' => (int) $attempt->integrity_risk_score,
                        'completed_at' => $attempt->completed_at?->toIso8601String(),
                    ]
                );
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return $attempt;
    }

    /**
     * Recalculate attempt IRT ability, final score, pass status, and certificate issuance
     * after a manual essay grade is saved or updated.
     */
    public function recalculateAfterGrading(ExamAttempt $attempt): ExamAttempt
    {
        $attempt->loadMissing(['exam', 'answers.question']);
        $exam = $attempt->exam;

        if (! $exam) {
            return $attempt;
        }

        $mode = $exam->adaptive_mode ?? 'irt_3pl';
        $allAnswers = $attempt->answers;
        $estimate = $this->estimateAbility($allAnswers, (float) $exam->initial_theta, $mode);

        $correctCount = $allAnswers
            ->filter(fn (AttemptAnswer $a): bool => ! $a->isPendingGrading() && (bool) $a->is_correct)
            ->count();

        $attempt->correct_count = $correctCount;
        $attempt->current_theta = $estimate['theta'];
        $attempt->current_se = $estimate['se'];

        if ($attempt->status !== 'in_progress') {
            $attempt->final_score = $this->thetaToScaledScore($estimate['theta']);
            $attempt->passed = $estimate['theta'] >= (float) $exam->passing_theta;
        }

        $attempt->save();

        if ($attempt->status !== 'in_progress' && $attempt->passed && ! $attempt->is_practice && ! $attempt->hasPendingGrading()) {
            $this->issueCertificateIfEligible($attempt, $exam);
        }

        return $attempt->fresh();
    }

    private function issueCertificateIfEligible(ExamAttempt $attempt, ?Exam $exam): void
    {
        $wasMissing = Certificate::query()->where('attempt_id', $attempt->id)->doesntExist();
        $certificate = Certificate::issueForAttempt($attempt, $this);

        if ($certificate && $wasMissing && $exam) {
            UserNotification::notifyUser(
                userId: $attempt->user_id,
                type: 'certificate_issued',
                titleEn: "Certificate Earned: {$exam->title}",
                titleAr: "شهادة إتمام جديدة: {$exam->title}",
                bodyEn: "Congratulations! You passed with score {$attempt->final_score}% ({$certificate->certificate_code}).",
                bodyAr: "تهانينا! اجتزت الاختبار بنسبة {$attempt->final_score}% (رمز التحقق: {$certificate->certificate_code}).",
                actionUrl: $exam->hide_results_until_close && $exam->closes_at && now()->lt($exam->closes_at)
                    ? "/attempts/{$attempt->id}/results"
                    : "/certificates/{$certificate->certificate_code}",
                metadata: [
                    'certificate_code' => $certificate->certificate_code,
                    'attempt_id' => $attempt->id,
                    'exam_id' => $exam->id,
                ],
            );

            if ($exam->creator_id) {
                try {
                    app(WebhookDispatcherService::class)->dispatch(
                        (int) $exam->creator_id,
                        'certificate.issued',
                        [
                            'certificate_code' => $certificate->certificate_code,
                            'recipient_name' => $certificate->recipient_name,
                            'attempt_id' => $attempt->id,
                            'exam_id' => $exam->id,
                            'exam_title' => $exam->title,
                            'final_score' => $certificate->final_score,
                            'theta' => $certificate->theta,
                            'issued_at' => $certificate->issued_at?->toIso8601String(),
                        ]
                    );
                } catch (\Throwable $e) {
                    report($e);
                }
            }
        }
    }

    /**
     * Compute the Test Information Function I(theta) curve, expected SE(theta),
     * difficulty distribution buckets, and actionable coverage gaps for an exam pool.
     *
     * @return array<string, mixed>
     */
    public function computeTestInformationProfile(Exam $exam): array
    {
        $mode = $exam->adaptive_mode ?? 'irt_3pl';
        $activeQuestions = $exam->relationLoaded('questions')
            ? $exam->questions->where('is_active', true)->values()
            : $exam->questions()->where('is_active', true)->get();

        $curve = [];
        $peakTheta = 0.0;
        $peakInfo = 0.0;
        $coreInfos = [];

        for ($step = -12; $step <= 12; $step++) {
            $theta = round($step * 0.25, 2);
            $tif = 0.0;

            foreach ($activeQuestions as $question) {
                $tif += $this->fisherInformation($theta, $question, $mode);
            }

            $expectedSe = $tif > 0.0001 ? round(min(2.5, 1.0 / sqrt($tif)), 3) : 2.5;
            $roundedTif = round($tif, 3);

            $curve[] = [
                'theta' => $theta,
                'information' => $roundedTif,
                'expected_se' => $expectedSe,
            ];

            if ($roundedTif > $peakInfo) {
                $peakInfo = $roundedTif;
                $peakTheta = $theta;
            }

            if ($theta >= -1.5 && $theta <= 1.5) {
                $coreInfos[] = $tif;
            }
        }

        $passingTheta = (float) $exam->passing_theta;
        $passingInfo = 0.0;
        foreach ($activeQuestions as $question) {
            $passingInfo += $this->fisherInformation($passingTheta, $question, $mode);
        }
        $passingSe = $passingInfo > 0.0001 ? round(min(2.5, 1.0 / sqrt($passingInfo)), 3) : 2.5;

        $buckets = [
            'foundational' => $activeQuestions->filter(fn (Question $q): bool => (float) $q->difficulty < -1.0)->count(),
            'intermediate' => $activeQuestions->filter(fn (Question $q): bool => (float) $q->difficulty >= -1.0 && (float) $q->difficulty < 0.25)->count(),
            'advanced' => $activeQuestions->filter(fn (Question $q): bool => (float) $q->difficulty >= 0.25 && (float) $q->difficulty < 1.25)->count(),
            'expert' => $activeQuestions->filter(fn (Question $q): bool => (float) $q->difficulty >= 1.25)->count(),
        ];

        $gaps = [];
        $activeCount = $activeQuestions->count();
        if ($activeCount < (int) $exam->max_questions) {
            $gaps[] = [
                'code' => 'pool_below_max',
                'severity' => 'critical',
                'current' => $activeCount,
                'target' => (int) $exam->max_questions,
            ];
        }

        if ($buckets['foundational'] < 2) {
            $gaps[] = [
                'code' => 'low_foundational',
                'severity' => $buckets['foundational'] === 0 ? 'warning' : 'info',
                'current' => $buckets['foundational'],
                'target' => 2,
            ];
        }
        if ($buckets['intermediate'] < 2) {
            $gaps[] = [
                'code' => 'low_intermediate',
                'severity' => $buckets['intermediate'] === 0 ? 'warning' : 'info',
                'current' => $buckets['intermediate'],
                'target' => 2,
            ];
        }
        if ($buckets['advanced'] < 2) {
            $gaps[] = [
                'code' => 'low_advanced',
                'severity' => $buckets['advanced'] === 0 ? 'warning' : 'info',
                'current' => $buckets['advanced'],
                'target' => 2,
            ];
        }
        if ($buckets['expert'] < 2) {
            $gaps[] = [
                'code' => 'low_expert',
                'severity' => $buckets['expert'] === 0 ? 'warning' : 'info',
                'current' => $buckets['expert'],
                'target' => 2,
            ];
        }

        if ($activeCount > 0 && $passingSe > max(0.65, (float) $exam->target_se + 0.15)) {
            $gaps[] = [
                'code' => 'weak_passing_precision',
                'severity' => 'warning',
                'current' => $passingSe,
                'target' => round((float) $exam->target_se, 2),
            ];
        }

        // Check Content Blueprint topic coverage shortfalls
        $blueprintRules = $this->normalizeBlueprintRules($exam);
        if ($blueprintRules !== []) {
            $byTopic = $activeQuestions->groupBy(fn (Question $q): int => (int) ($q->topic_id ?? 0))->map->count();
            foreach ($blueprintRules as $tid => $rule) {
                $available = (int) ($byTopic->get($tid, 0));
                $needed = max(
                    (int) ($rule['min_items'] ?? 0),
                    (int) ceil(($rule['weight_percent'] / 100.0) * max(1, (int) $exam->max_questions))
                );
                if ($needed > 0 && $available < $needed) {
                    $gaps[] = [
                        'code' => 'blueprint_shortfall',
                        'severity' => 'warning',
                        'topic_id' => $tid,
                        'current' => $available,
                        'target' => $needed,
                    ];
                }
            }
        }

        return [
            'active_count' => $activeCount,
            'peak_theta' => $peakTheta,
            'peak_information' => $peakInfo,
            'avg_core_information' => $coreInfos !== [] ? round(array_sum($coreInfos) / count($coreInfos), 3) : 0.0,
            'passing_theta' => round($passingTheta, 2),
            'passing_information' => round($passingInfo, 3),
            'passing_expected_se' => $passingSe,
            'target_se' => round((float) $exam->target_se, 2),
            'buckets' => $buckets,
            'curve' => $curve,
            'gaps' => $gaps,
        ];
    }

    /**
     * Compute empirical point-biserial correlation (r_pb) between item correctness
     * and candidate ability (theta) to flag poorly discriminating or miskeyed items.
     *
     * @param  Collection<int, AttemptAnswer>  $answers
     */
    public function computePointBiserial(Collection $answers): ?float
    {
        $valid = $answers->filter(fn (AttemptAnswer $a): bool => ! $a->isPendingGrading())->values();
        $n = $valid->count();
        if ($n < 5) {
            return null;
        }

        $thetas = [];
        $correctThetas = [];
        $wrongThetas = [];

        foreach ($valid as $answer) {
            $theta = $answer->attempt?->current_theta !== null
                ? (float) $answer->attempt->current_theta
                : (float) $answer->theta_before;

            $thetas[] = $theta;
            if ($answer->is_correct) {
                $correctThetas[] = $theta;
            } else {
                $wrongThetas[] = $theta;
            }
        }

        $n1 = count($correctThetas);
        $n0 = count($wrongThetas);
        if ($n1 === 0 || $n0 === 0) {
            return null;
        }

        $meanAll = array_sum($thetas) / $n;
        $varianceSum = 0.0;
        foreach ($thetas as $t) {
            $varianceSum += ($t - $meanAll) ** 2;
        }
        $sd = sqrt($varianceSum / $n);
        if ($sd <= 1e-6) {
            return null;
        }

        $mean1 = array_sum($correctThetas) / $n1;
        $mean0 = array_sum($wrongThetas) / $n0;
        $p = $n1 / $n;
        $q = $n0 / $n;

        $rpb = (($mean1 - $mean0) / $sd) * sqrt($p * $q);

        return round(max(-1.0, min(1.0, $rpb)), 3);
    }

    public function thetaToScaledScore(float $theta): float
    {
        // Maps [-3.0, +3.0] cleanly onto [0, 100]
        $score = 50.0 + ($theta * (50.0 / 3.0));

        return round(max(0.0, min(100.0, $score)), 1);
    }

    public function proficiencyBand(float $theta): string
    {
        if ($theta < -1.0) {
            return 'Foundational';
        }
        if ($theta < 0.25) {
            return 'Developing';
        }
        if ($theta < 1.25) {
            return 'Proficient';
        }

        return 'Mastery';
    }

    /**
     * Suggest an updated difficulty parameter (b) by inverting the IRT probability curve
     * at theta = 0 from the observed empirical pass rate (%).
     */
    public function suggestDifficulty(Question $question, float $empiricalPPercent, string $mode = 'irt_3pl'): float
    {
        $a = max(0.3, (float) $question->discrimination);
        $c = $mode === 'irt_2pl' ? 0.0 : min(0.4, max(0.0, (float) $question->guessing));

        $p = max(0.01, min(0.99, $empiricalPPercent / 100.0));
        $denom = max(0.1, 1.0 - $c);
        $pStar = max(0.04, min(0.96, ($p - $c) / $denom));

        $suggestedB = -log($pStar / (1.0 - $pStar)) / $a;

        return round($this->clampTheta($suggestedB), 2);
    }

    /**
     * Statelessly simulate an adaptive preview (dry run) from an ordered list of
     * question responses without persisting any database records.
     *
     * @param  array<int, array{question_id: int, selected_option: string}>  $historyInput
     * @return array<string, mixed>
     */
    public function simulatePreview(Exam $exam, array $historyInput): array
    {
        $mode = $exam->adaptive_mode ?? 'irt_3pl';
        $activePool = $exam->questions()
            ->with('topic:id,name,color')
            ->where('is_active', true)
            ->get()
            ->keyBy('id');

        $syntheticAnswers = collect();
        $trajectory = [
            [
                'step' => 0,
                'theta' => round((float) $exam->initial_theta, 3),
                'se' => 1.000,
                'difficulty' => null,
                'is_correct' => null,
            ],
        ];
        $topicCounts = [];
        $askedIds = [];
        $lastFeedback = null;
        $correctCount = 0;

        foreach ($historyInput as $entry) {
            $qId = (int) ($entry['question_id'] ?? 0);
            /** @var Question|null $question */
            $question = $activePool->get($qId);
            if (! $question || in_array($qId, $askedIds, true)) {
                continue;
            }
            $selectedOption = $question->normalizeAnswerForType((string) ($entry['selected_option'] ?? ''));

            $askedIds[] = $qId;
            $thetaBefore = $syntheticAnswers->isEmpty()
                ? (float) $exam->initial_theta
                : (float) end($trajectory)['theta'];

            $isCorrect = $question->isCorrectSelection($selectedOption);
            if ($isCorrect) {
                $correctCount++;
            }

            $ans = new AttemptAnswer([
                'question_id' => $question->id,
                'selected_option' => $selectedOption,
                'is_correct' => $isCorrect,
                'theta_before' => $thetaBefore,
                'item_difficulty' => (float) $question->difficulty,
            ]);
            $ans->setRelation('question', $question);
            $syntheticAnswers->push($ans);

            $estimate = $this->estimateAbility($syntheticAnswers, (float) $exam->initial_theta, $mode);
            $step = $syntheticAnswers->count();

            $topicKey = $question->topic_id ?? 0;
            $topicCounts[$topicKey] = ($topicCounts[$topicKey] ?? 0) + 1;

            $trajectory[] = [
                'step' => $step,
                'theta' => $estimate['theta'],
                'se' => $estimate['se'],
                'difficulty' => (float) $question->difficulty,
                'is_correct' => $isCorrect,
            ];

            $lastFeedback = [
                'stem' => $question->stem,
                'question_type' => $question->question_type ?? 'mcq',
                'is_correct' => $isCorrect,
                'selected_option' => $selectedOption,
                'correct_option' => $question->correct_option,
                'correct_display' => $question->formatCorrectDisplay(),
                'explanation' => $question->explanation,
                'theta_before' => round($thetaBefore, 3),
                'theta_after' => $estimate['theta'],
                'item_difficulty' => (float) $question->difficulty,
            ];
        }

        $questionsAnswered = $syntheticAnswers->count();
        $latest = end($trajectory);
        $currentTheta = (float) ($latest['theta'] ?? $exam->initial_theta);
        $currentSe = (float) ($latest['se'] ?? 1.0);

        $terminationReason = null;
        if ($questionsAnswered >= (int) $exam->max_questions && $questionsAnswered > 0) {
            $terminationReason = 'max_questions';
        } elseif ($questionsAnswered >= (int) $exam->min_questions && $currentSe <= (float) $exam->target_se) {
            $terminationReason = 'precision_reached';
        }

        $nextQuestion = null;
        $nextItemInfo = null;
        if ($terminationReason === null) {
            $remaining = $activePool->reject(fn (Question $q): bool => in_array($q->id, $askedIds, true))->values();
            if ($remaining->isEmpty()) {
                $terminationReason = 'pool_exhausted';
            } else {
                $picked = $this->pickCandidateFromPool(
                    exam: $exam,
                    candidates: $remaining,
                    topicCounts: $topicCounts,
                    answeredCount: $questionsAnswered,
                    theta: $currentTheta,
                    mode: $mode,
                );
                $nextQuestion = $picked['question'];
                $nextItemInfo = $picked['info'];
            }
        }

        return [
            'completed' => $terminationReason !== null,
            'termination_reason' => $terminationReason,
            'questions_answered' => $questionsAnswered,
            'correct_count' => $correctCount,
            'current_theta' => $currentTheta,
            'current_se' => $currentSe,
            'final_score' => $terminationReason !== null ? $this->thetaToScaledScore($currentTheta) : null,
            'passed' => $terminationReason !== null ? ($currentTheta >= (float) $exam->passing_theta) : null,
            'proficiency_band' => $this->proficiencyBand($currentTheta),
            'trajectory' => $trajectory,
            'last_feedback' => $lastFeedback,
            'next_question' => $nextQuestion ? [
                ...$nextQuestion->toRunnerPayload(0, false),
                'guessing' => $mode === 'irt_2pl' ? 0.0 : $nextQuestion->guessing,
                'fisher_information' => $nextItemInfo,
            ] : null,
        ];
    }

    /**
     * Detect rapid-guessing items where candidates responded in <= 4 seconds on non-trivial items.
     *
     * @return array{count: int, total: int, rate_percent: float, flagged_steps: array<int, int>}
     */
    public function computeAttemptRapidGuessing(ExamAttempt $attempt): array
    {
        $answers = $attempt->relationLoaded('answers')
            ? $attempt->answers
            : $attempt->answers()->with('question:id,stem,difficulty')->get();

        $total = $answers->count();
        if ($total === 0) {
            return [
                'count' => 0,
                'total' => 0,
                'rate_percent' => 0.0,
                'flagged_steps' => [],
            ];
        }

        $flaggedSteps = [];
        foreach ($answers as $answer) {
            $sec = (int) $answer->response_time_seconds;
            if ($sec > 0 && $sec <= 4) {
                $diff = (float) $answer->item_difficulty;
                $stemLen = mb_strlen((string) ($answer->question?->stem ?? ''));
                if ($diff >= -0.25 || $stemLen >= 45) {
                    $flaggedSteps[] = (int) $answer->step_number;
                }
            }
        }

        $count = count($flaggedSteps);

        return [
            'count' => $count,
            'total' => $total,
            'rate_percent' => round(($count / $total) * 100, 1),
            'flagged_steps' => $flaggedSteps,
        ];
    }

    /**
     * Compute a deterministic 0-100 integrity risk score combining proctoring violations,
     * IP/device mismatch anomalies, and rapid-guessing behavior.
     */
    public function computeIntegrityRiskScore(ExamAttempt $attempt, ?int $rapidGuessCount = null): int
    {
        if ($attempt->is_practice) {
            return 0;
        }

        $violations = $attempt->relationLoaded('violations')
            ? $attempt->violations
            : $attempt->violations()->get(['id', 'type']);

        $weights = [
            'devtools_shortcut' => 25,
            'ip_mismatch' => 25,
            'device_mismatch' => 25,
            'webcam_missing' => 20,
            'webcam_denied' => 20,
            'fullscreen_exit' => 15,
            'copy_paste' => 15,
            'tab_switch' => 12,
            'window_blur' => 10,
            'context_menu' => 8,
        ];

        $score = 0;
        if ($violations->isNotEmpty()) {
            foreach ($violations as $violation) {
                $score += $weights[$violation->type] ?? 10;
            }
        } elseif ((int) $attempt->violations_count > 0) {
            $score += (int) $attempt->violations_count * 12;
        }

        $score += min(40, (int) ($attempt->device_mismatch_count ?? 0) * 18);

        $rapidCount = $rapidGuessCount ?? $this->computeAttemptRapidGuessing($attempt)['count'];
        $score += min(25, $rapidCount * 6);

        return max(0, min(100, $score));
    }

    /**
     * Build cohort learning-gain analytics (Pre-Test vs Post-Test delta-theta) and
     * rapid-guessing anomaly summaries for a group.
     *
     * @param  array<int, int>  $scopedExamIds
     * @return array<string, mixed>
     */
    public function computeGroupCohortReport(Group $group, array $scopedExamIds = []): array
    {
        $studentMembers = $group->relationLoaded('members')
            ? $group->members->where('role', 'student')->values()
            : $group->members()->where('role', 'student')->get(['users.id', 'users.name', 'users.email']);

        if ($studentMembers->isEmpty()) {
            return [
                'summary' => [
                    'students_total' => 0,
                    'students_with_growth' => 0,
                    'avg_delta_theta' => null,
                    'improved_count' => 0,
                    'steady_count' => 0,
                    'declined_count' => 0,
                    'rapid_guess_attempts' => 0,
                    'high_risk_attempts' => 0,
                ],
                'student_gains' => [],
            ];
        }

        $attemptsQuery = ExamAttempt::query()
            ->whereIn('user_id', $studentMembers->pluck('id'))
            ->where('is_practice', false)
            ->where('status', '!=', 'in_progress')
            ->with(['exam:id,title', 'answers:id,attempt_id,response_time_seconds,item_difficulty,step_number,question_id', 'answers.question:id,stem'])
            ->orderBy('completed_at')
            ->orderBy('id');

        if (! empty($scopedExamIds)) {
            $attemptsQuery->whereIn('exam_id', $scopedExamIds);
        }

        $attemptsByUser = $attemptsQuery->get()->groupBy('user_id');

        $gains = [];
        $deltas = [];
        $improved = 0;
        $steady = 0;
        $declined = 0;
        $rapidGuessAttempts = 0;
        $highRiskAttempts = 0;

        foreach ($studentMembers as $student) {
            /** @var Collection<int, ExamAttempt> $list */
            $list = $attemptsByUser->get($student->id, collect())->values();
            if ($list->isEmpty()) {
                continue;
            }

            /** @var ExamAttempt $first */
            $first = $list->first();
            /** @var ExamAttempt $latest */
            $latest = $list->last();

            $hasMultiple = $list->count() >= 2;
            $deltaTheta = $hasMultiple
                ? round((float) $latest->current_theta - (float) $first->current_theta, 3)
                : null;

            if ($deltaTheta !== null) {
                $deltas[] = $deltaTheta;
                if ($deltaTheta >= 0.15) {
                    $improved++;
                } elseif ($deltaTheta <= -0.15) {
                    $declined++;
                } else {
                    $steady++;
                }
            }

            $rapidCountTotal = 0;
            $maxRiskScore = 0;
            foreach ($list as $att) {
                $rg = $this->computeAttemptRapidGuessing($att);
                if ($rg['count'] > 0) {
                    $rapidCountTotal += $rg['count'];
                    $rapidGuessAttempts++;
                }
                $risk = max((int) ($att->integrity_risk_score ?? 0), $this->computeIntegrityRiskScore($att, $rg['count']));
                if ($risk >= 50) {
                    $highRiskAttempts++;
                }
                if ($risk > $maxRiskScore) {
                    $maxRiskScore = $risk;
                }
            }

            $gains[] = [
                'student_id' => $student->id,
                'name' => $student->name,
                'email' => $student->email,
                'attempts_count' => $list->count(),
                'pre_theta' => round((float) $first->current_theta, 2),
                'pre_score' => $first->final_score !== null ? round((float) $first->final_score, 1) : null,
                'pre_exam_title' => $first->exam?->title,
                'post_theta' => round((float) $latest->current_theta, 2),
                'post_score' => $latest->final_score !== null ? round((float) $latest->final_score, 1) : null,
                'post_exam_title' => $latest->exam?->title,
                'delta_theta' => $deltaTheta,
                'rapid_guesses_count' => $rapidCountTotal,
                'max_risk_score' => $maxRiskScore,
            ];
        }

        usort($gains, fn (array $a, array $b): int => ($b['delta_theta'] ?? -99) <=> ($a['delta_theta'] ?? -99));

        return [
            'summary' => [
                'students_total' => $studentMembers->count(),
                'students_with_growth' => count($deltas),
                'avg_delta_theta' => $deltas !== [] ? round(array_sum($deltas) / count($deltas), 3) : null,
                'improved_count' => $improved,
                'steady_count' => $steady,
                'declined_count' => $declined,
                'rapid_guess_attempts' => $rapidGuessAttempts,
                'high_risk_attempts' => $highRiskAttempts,
            ],
            'student_gains' => $gains,
        ];
    }

    /**
     * Compute anonymous cohort percentile benchmarks for a student's unlocked completed official attempts.
     *
     * @param  Collection<int, ExamAttempt>  $unlockedOfficialAttempts
     * @return array{overall_percentile: ?int, compared_exams_count: int, per_exam: array<int, array<string, mixed>>}
     */
    public function computeStudentPeerBenchmarks(User $user, Collection $unlockedOfficialAttempts): array
    {
        if ($unlockedOfficialAttempts->isEmpty()) {
            return [
                'overall_percentile' => null,
                'compared_exams_count' => 0,
                'per_exam' => [],
            ];
        }

        $bestByExam = $unlockedOfficialAttempts
            ->groupBy('exam_id')
            ->map(fn (Collection $rows): ?ExamAttempt => $rows->sortByDesc('current_theta')->first())
            ->filter();

        $examIds = $bestByExam->keys()->all();
        if (empty($examIds)) {
            return [
                'overall_percentile' => null,
                'compared_exams_count' => 0,
                'per_exam' => [],
            ];
        }

        $peerThetasByExam = ExamAttempt::query()
            ->whereIn('exam_id', $examIds)
            ->where('is_practice', false)
            ->where('status', '!=', 'in_progress')
            ->get(['exam_id', 'current_theta'])
            ->groupBy('exam_id');

        $perExam = [];
        $percentiles = [];

        foreach ($bestByExam as $examId => $studentAttempt) {
            $cohortThetas = $peerThetasByExam->get($examId, collect())
                ->pluck('current_theta')
                ->map(fn ($v): float => (float) $v)
                ->values();

            $cohortSize = $cohortThetas->count();
            if ($cohortSize === 0) {
                continue;
            }

            $myTheta = (float) $studentAttempt->current_theta;
            $atOrBelow = $cohortThetas->filter(fn (float $t): bool => $t <= $myTheta + 1e-6)->count();
            $percentile = $cohortSize === 1
                ? 50
                : (int) max(1, min(99, round(($atOrBelow / $cohortSize) * 100)));

            $percentiles[] = $percentile;
            $perExam[] = [
                'exam_id' => (int) $examId,
                'exam_title' => $studentAttempt->exam?->title ?? 'Exam',
                'student_theta' => round($myTheta, 2),
                'student_score' => $studentAttempt->final_score !== null ? round((float) $studentAttempt->final_score, 1) : $this->thetaToScaledScore($myTheta),
                'cohort_avg_theta' => round((float) $cohortThetas->avg(), 2),
                'cohort_size' => $cohortSize,
                'percentile' => $percentile,
            ];
        }

        return [
            'overall_percentile' => $percentiles !== [] ? (int) round(array_sum($percentiles) / count($percentiles)) : null,
            'compared_exams_count' => count($perExam),
            'per_exam' => $perExam,
        ];
    }

    private function clampTheta(float $theta): float
    {
        return max(-3.0, min(3.0, $theta));
    }
}
