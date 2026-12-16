<?php

namespace App\Http\Controllers;

use App\Exceptions\AiGovernanceException;
use App\Models\AttemptProctorSnapshot;
use App\Models\AttemptViolation;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\ExamEnrollment;
use App\Models\ExamVoucher;
use App\Models\Question;
use App\Models\QuestionReport;
use App\Services\AdaptiveEngineService;
use App\Services\AiQuestionGeneratorService;
use App\Services\PlanEntitlementService;
use App\Services\WebhookDispatcherService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ExamAttemptController extends Controller
{
    public function start(Request $request, Exam $exam, AdaptiveEngineService $engine): Response|RedirectResponse
    {
        $user = $request->user();
        abort_unless($exam->isAccessibleBy($user), 403);

        $isPrivileged = $exam->isManagedBy($user);
        $wantsPractice = $request->boolean('practice');

        if (! $isPrivileged && ! $user->hasVerifiedEmail()) {
            return redirect()->route('verification.notice')
                ->with('error', 'Please verify your email address before taking an exam.');
        }

        if ($wantsPractice && ! $exam->canStartPracticeFor($user)) {
            return $this->startRedirectError($request, 'Practice mode is not available for this exam right now.');
        }

        $accommodation = $exam->accommodationFor($user);
        $effectiveClosesAt = $accommodation?->custom_closes_at ?? $exam->closes_at;

        if (! $isPrivileged) {
            if (! $wantsPractice && $effectiveClosesAt && now()->gt($effectiveClosesAt)) {
                return $this->startRedirectError($request, "This exam closed on {$effectiveClosesAt->format('M j, Y H:i')}.");
            }
            if ($exam->starts_at && now()->lt($exam->starts_at)) {
                return $this->startRedirectError($request, "This exam opens on {$exam->starts_at->format('M j, Y H:i')}.");
            }
        }

        $existing = ExamAttempt::query()
            ->where('exam_id', $exam->id)
            ->where('user_id', $user->id)
            ->where('is_practice', $wantsPractice)
            ->where('status', 'in_progress')
            ->latest('id')
            ->first();

        if ($existing) {
            if (! $existing->isExpired()) {
                if (! $this->verifyOrClaimSessionLock($request, $existing)) {
                    return $this->startRedirectError(
                        $request,
                        'This exam attempt is locked to another active browser session. Ask your instructor to unlock it from Live Sessions if needed.'
                    );
                }

                return redirect()->route('attempts.show', $existing);
            }

            $engine->finalizeAttempt($existing, 'time_expired');
        }

        $effectiveMaxAttempts = $exam->max_attempts !== null
            ? (int) $exam->max_attempts + (int) ($accommodation?->extra_attempts ?? 0)
            : null;

        if (! $isPrivileged && ! $wantsPractice && $effectiveMaxAttempts !== null) {
            $finishedCount = ExamAttempt::query()
                ->where('exam_id', $exam->id)
                ->where('user_id', $user->id)
                ->where('is_practice', false)
                ->where('status', '!=', 'in_progress')
                ->count();

            if ($finishedCount >= $effectiveMaxAttempts) {
                return $this->startRedirectError(
                    $request,
                    "You have reached the maximum allowed attempts ({$effectiveMaxAttempts}) for this exam."
                );
            }
        }

        $activeQuestionsCount = $exam->questions()->where('is_active', true)->count();
        if ($activeQuestionsCount === 0) {
            return $this->startRedirectError($request, 'This exam does not have any active calibrated questions yet.');
        }

        if (
            $wantsPractice
            && ! $isPrivileged
            && ! app(PlanEntitlementService::class)->canUseFeature($user, 'unlimited_practice_mistake_bank')
        ) {
            $practiceUsed = ExamAttempt::query()
                ->where('user_id', $user->id)
                ->where('is_practice', true)
                ->where('created_at', '>=', now()->subDays(30))
                ->count();

            if ($practiceUsed >= 3) {
                return $this->startRedirectError(
                    $request,
                    'Free plan includes 3 adaptive practice runs per month. Upgrade to Student Pro for unlimited practice.'
                );
            }
        }

        $effectiveTimeLimitMinutes = ($exam->time_limit_minutes > 0 && $accommodation)
            ? $accommodation->effectiveTimeLimitMinutes((int) $exam->time_limit_minutes)
            : (int) $exam->time_limit_minutes;

        $needsPin = ! $isPrivileged && ! $wantsPractice && $exam->requiresPin();
        $needsVoucher = ! $isPrivileged && ! $wantsPractice && $exam->requiresVoucher() && ! $exam->hasEnrollmentFor($user);

        if ($needsPin || $needsVoucher) {
            if ($request->isMethod('get')) {
                $exam->load('topic:id,name,color');

                return Inertia::render('Exam/AccessPin', [
                    'exam' => [
                        'id' => $exam->id,
                        'title' => $exam->title,
                        'description' => $exam->description,
                        'time_limit_minutes' => $effectiveTimeLimitMinutes,
                        'min_questions' => $exam->min_questions,
                        'max_questions' => $exam->max_questions,
                        'practice_enabled' => $exam->canStartPracticeFor($user),
                        'requires_pin' => $needsPin,
                        'requires_voucher' => $needsVoucher,
                        'access_price' => $exam->access_price,
                        'access_currency' => $exam->access_currency ?? 'USD',
                        'topic' => $exam->topic,
                    ],
                ]);
            }

            if ($needsPin) {
                $submittedPin = $request->input('access_pin');
                if (! $exam->matchesPin(is_string($submittedPin) ? $submittedPin : null)) {
                    throw ValidationException::withMessages([
                        'access_pin' => 'The exam access PIN is invalid. Please try again.',
                    ]);
                }
            }

            if ($needsVoucher) {
                $submittedVoucher = Str::upper(trim((string) $request->input('voucher_code', '')));
                if ($submittedVoucher === '') {
                    throw ValidationException::withMessages([
                        'voucher_code' => 'A valid access voucher code is required to unlock this exam.',
                    ]);
                }

                $redeemedVoucher = DB::transaction(function () use ($exam, $user, $submittedVoucher): ?ExamVoucher {
                    /** @var ExamVoucher|null $voucher */
                    $voucher = ExamVoucher::query()
                        ->where('exam_id', $exam->id)
                        ->where('code', $submittedVoucher)
                        ->lockForUpdate()
                        ->first();

                    if (! $voucher || ! $voucher->isRedeemable()) {
                        return null;
                    }

                    $voucher->increment('uses_count');
                    $voucher->update([
                        'redeemed_by_user_id' => $user->id,
                        'redeemed_at' => now(),
                    ]);

                    ExamEnrollment::query()->firstOrCreate(
                        [
                            'exam_id' => $exam->id,
                            'user_id' => $user->id,
                        ],
                        [
                            'voucher_id' => $voucher->id,
                            'amount_paid' => $voucher->price ?? $exam->access_price,
                            'currency' => $voucher->currency ?? $exam->access_currency ?? 'USD',
                            'unlocked_at' => now(),
                        ]
                    );

                    return $voucher->fresh();
                });

                if (! $redeemedVoucher) {
                    throw ValidationException::withMessages([
                        'voucher_code' => 'This voucher code is invalid, expired, or has already been redeemed.',
                    ]);
                }

                if ($exam->creator_id) {
                    try {
                        app(WebhookDispatcherService::class)->dispatch(
                            (int) $exam->creator_id,
                            'voucher.redeemed',
                            [
                                'exam_id' => $exam->id,
                                'exam_title' => $exam->title,
                                'voucher_code' => $redeemedVoucher->code,
                                'student_id' => $user->id,
                                'student_email' => $user->email,
                                'price' => $redeemedVoucher->price,
                                'currency' => $redeemedVoucher->currency,
                            ]
                        );
                    } catch (\Throwable $e) {
                        report($e);
                    }
                }
            }
        }

        $sessionToken = Str::random(40);
        $uaHash = $this->userAgentHash($request);

        $attempt = ExamAttempt::create([
            'exam_id' => $exam->id,
            'user_id' => $user->id,
            'status' => 'in_progress',
            'is_practice' => $wantsPractice,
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
            'expires_at' => $effectiveTimeLimitMinutes > 0 ? now()->addMinutes($effectiveTimeLimitMinutes) : null,
        ]);

        $request->session()->put($this->sessionLockKey($attempt->id), $sessionToken);

        $firstQuestion = $engine->selectNextQuestion($attempt);
        if (! $firstQuestion) {
            $engine->finalizeAttempt($attempt, 'pool_exhausted');

            return redirect()->route('attempts.results', $attempt);
        }

        $attempt->update(['current_question_id' => $firstQuestion->id]);

        return redirect()->route('attempts.show', $attempt);
    }

    private function startRedirectError(Request $request, string $message): RedirectResponse
    {
        if ($request->isMethod('get')) {
            return redirect()->route('home')->with('error', $message);
        }

        return back()->with('error', $message);
    }

    public function show(Request $request, ExamAttempt $attempt, AdaptiveEngineService $engine): Response|RedirectResponse
    {
        abort_unless($attempt->user_id === $request->user()->id, 403);

        if (! $attempt->isInProgress()) {
            return redirect()->route('attempts.results', $attempt);
        }

        if ($attempt->isExpired()) {
            $engine->finalizeAttempt($attempt, 'time_expired');

            return redirect()->route('attempts.results', $attempt);
        }

        if (! $this->verifyOrClaimSessionLock($request, $attempt)) {
            return redirect()->route('home')->with(
                'error',
                'This exam attempt is locked to another active browser session. Ask your instructor to unlock it from Live Sessions if needed.'
            );
        }

        $this->detectEnvironmentDrift($request, $attempt, $engine);
        $attempt->update(['last_heartbeat_at' => now()]);

        $exam = $attempt->exam()->with(['topic:id,name,color', 'creator:id,name'])->firstOrFail();

        $question = $attempt->currentQuestion()->with('topic:id,name,color')->first();
        if (! $question) {
            $question = $engine->selectNextQuestion($attempt);
            if (! $question) {
                $engine->finalizeAttempt($attempt, 'pool_exhausted');

                return redirect()->route('attempts.results', $attempt);
            }
            $attempt->update(['current_question_id' => $question->id]);
            $question->load('topic:id,name,color');
        }

        $remainingSeconds = $attempt->expires_at
            ? max(0, (int) now()->diffInSeconds($attempt->expires_at, false))
            : null;

        $history = $attempt->answers()
            ->get(['step_number', 'is_correct', 'theta_after', 'se_after', 'item_difficulty'])
            ->map(fn ($a) => [
                'step' => $a->step_number,
                'is_correct' => $a->is_correct,
                'theta' => $a->theta_after,
                'se' => $a->se_after,
                'difficulty' => $a->item_difficulty,
            ]);

        $isPractice = (bool) $attempt->is_practice;
        $questionPayload = $question->toRunnerPayload($attempt->id, (bool) $exam->shuffle_options, $isPractice);

        return Inertia::render('Exam/Runner', [
            'attempt' => [
                'id' => $attempt->id,
                'is_practice' => $isPractice,
                'questions_answered' => $attempt->questions_answered,
                'correct_count' => $attempt->correct_count,
                'current_theta' => $attempt->current_theta,
                'current_se' => $attempt->current_se,
                'remaining_seconds' => $remainingSeconds,
                'violations_count' => (int) $attempt->violations_count,
                'started_at' => $attempt->started_at->toIso8601String(),
            ],
            'exam' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'creator_name' => $exam->creator?->name,
                'adaptive_mode' => $exam->adaptive_mode,
                'min_questions' => $exam->min_questions,
                'max_questions' => $exam->max_questions,
                'target_se' => $exam->target_se,
                'show_feedback_immediately' => ($isPractice || $exam->show_feedback_immediately) && ! $exam->isResultsHiddenFor($request->user()),
                'shuffle_options' => (bool) $exam->shuffle_options,
                'proctoring_enabled' => $isPractice ? false : (bool) $exam->proctoring_enabled,
                'require_fullscreen' => $isPractice ? false : (bool) $exam->require_fullscreen,
                'max_violations' => $isPractice ? null : $exam->max_violations,
                'require_webcam' => $isPractice ? false : (bool) $exam->require_webcam,
                'webcam_interval_seconds' => (int) ($exam->webcam_interval_seconds ?? 60),
                'hide_results_until_close' => (bool) $exam->hide_results_until_close,
                'topic' => $exam->topic,
            ],
            'question' => $questionPayload,
            'history' => $history,
            'lastFeedback' => $request->session()->get('last_feedback'),
        ]);
    }

    public function answer(Request $request, ExamAttempt $attempt, AdaptiveEngineService $engine): RedirectResponse
    {
        abort_unless($attempt->user_id === $request->user()->id, 403);

        if (! $this->verifyOrClaimSessionLock($request, $attempt)) {
            return redirect()->route('home')->with(
                'error',
                'This exam attempt is locked to another active browser session.'
            );
        }

        $validated = $request->validate([
            'question_id' => ['required', 'integer'],
            'selected_option' => ['nullable', 'string', 'max:10000'],
            'selected_options' => ['nullable', 'array', 'min:1', 'max:10'],
            'selected_options.*' => ['string', 'max:120'],
            'response_time_seconds' => ['nullable', 'integer', 'min:0', 'max:3600'],
        ]);

        $result = DB::transaction(function () use ($attempt, $validated, $engine) {
            /** @var ExamAttempt $lockedAttempt */
            $lockedAttempt = ExamAttempt::query()
                ->with('exam')
                ->whereKey($attempt->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $lockedAttempt->isInProgress()) {
                return ['status' => 'already_completed'];
            }

            if ($lockedAttempt->isExpired()) {
                $engine->finalizeAttempt($lockedAttempt, 'time_expired');

                return ['status' => 'expired'];
            }

            if ((int) $lockedAttempt->current_question_id !== (int) $validated['question_id']) {
                return ['status' => 'stale_question'];
            }

            $question = Question::query()->findOrFail($validated['question_id']);
            $rawSelection = $validated['selected_options'] ?? $validated['selected_option'] ?? '';
            $normalizedSelection = $this->validateAndNormalizeResponse($question, $rawSelection);

            $lockedAttempt->last_heartbeat_at = now();

            $submission = $engine->submitAnswer(
                $lockedAttempt,
                $question,
                $normalizedSelection,
                (int) ($validated['response_time_seconds'] ?? 0)
            );

            return [
                'status' => $submission['completed'] ? 'completed' : 'continue',
                'is_practice' => (bool) $lockedAttempt->is_practice,
                'answer' => $submission['answer'],
                'question' => $question,
                'exam' => $lockedAttempt->exam,
            ];
        });

        if ($result['status'] === 'stale_question') {
            return redirect()->route('attempts.show', $attempt)
                ->with('error', 'That question was already submitted.');
        }

        if (in_array($result['status'], ['already_completed', 'expired', 'completed'], true)) {
            return redirect()->route('attempts.results', $attempt);
        }

        $exam = $result['exam'];
        if (($result['is_practice'] || $exam->show_feedback_immediately) && ! $exam->isResultsHiddenFor($request->user())) {
            $answer = $result['answer'];
            $question = $result['question'];
            $request->session()->flash('last_feedback', [
                'question_type' => $question->question_type ?? 'mcq',
                'is_correct' => $answer->is_correct,
                'grading_status' => $answer->grading_status ?? 'auto',
                'selected_option' => $answer->selected_option,
                'correct_option' => $question->correct_option,
                'correct_answer_display' => $question->formatCorrectDisplay(),
                'explanation' => $question->explanation,
                'theta_before' => $answer->theta_before,
                'theta_after' => $answer->theta_after,
                'item_difficulty' => $answer->item_difficulty,
            ]);
        }

        return redirect()->route('attempts.show', $attempt);
    }

    public function heartbeat(Request $request, ExamAttempt $attempt, AdaptiveEngineService $engine): JsonResponse
    {
        abort_unless($attempt->user_id === $request->user()->id, 403);

        if (! $this->verifyOrClaimSessionLock($request, $attempt)) {
            return response()->json([
                'status' => 'session_locked',
                'redirect_url' => route('home'),
            ], 409);
        }

        if (! $attempt->isInProgress()) {
            return response()->json([
                'status' => $attempt->status,
                'redirect_url' => route('attempts.results', $attempt),
            ]);
        }

        if ($attempt->isExpired()) {
            $engine->finalizeAttempt($attempt, 'time_expired');

            return response()->json([
                'status' => 'expired',
                'redirect_url' => route('attempts.results', $attempt),
            ]);
        }

        $this->detectEnvironmentDrift($request, $attempt, $engine);
        $attempt->update(['last_heartbeat_at' => now()]);

        $remainingSeconds = $attempt->expires_at
            ? max(0, (int) now()->diffInSeconds($attempt->expires_at, false))
            : null;

        return response()->json([
            'status' => 'in_progress',
            'remaining_seconds' => $remainingSeconds,
            'violations_count' => (int) $attempt->violations_count,
            'server_time' => now()->toIso8601String(),
        ]);
    }

    public function recordViolation(Request $request, ExamAttempt $attempt, AdaptiveEngineService $engine): JsonResponse
    {
        abort_unless($attempt->user_id === $request->user()->id, 403);

        $validated = $request->validate([
            'type' => ['required', 'string', Rule::in([
                'tab_switch',
                'window_blur',
                'fullscreen_exit',
                'copy_paste',
                'context_menu',
                'devtools_shortcut',
                'webcam_denied',
                'webcam_missing',
                'ip_mismatch',
                'device_mismatch',
            ])],
            'details' => ['nullable', 'string', 'max:500'],
        ]);

        $payload = DB::transaction(function () use ($attempt, $validated, $engine): array {
            /** @var ExamAttempt $locked */
            $locked = ExamAttempt::query()
                ->with('exam')
                ->whereKey($attempt->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $locked->isInProgress()) {
                return [
                    'violations_count' => (int) $locked->violations_count,
                    'max_violations' => $locked->exam?->max_violations,
                    'terminated' => true,
                    'redirect_url' => route('attempts.results', $locked),
                ];
            }

            AttemptViolation::create([
                'attempt_id' => $locked->id,
                'type' => $validated['type'],
                'details' => $validated['details'] ?? null,
                'occurred_at' => now(),
            ]);

            $newCount = (int) $locked->violations_count + 1;
            $locked->violations_count = $newCount;
            $locked->last_violation_at = now();
            $locked->integrity_risk_score = $engine->computeIntegrityRiskScore($locked);
            $locked->save();

            $exam = $locked->exam;
            $maxViolations = $exam?->max_violations;
            $shouldTerminate = $exam
                && ! $locked->is_practice
                && $exam->proctoring_enabled
                && $maxViolations !== null
                && $newCount >= (int) $maxViolations;

            if ($shouldTerminate) {
                $engine->finalizeAttempt($locked, 'proctoring_violation');

                if ($exam->creator_id) {
                    try {
                        app(WebhookDispatcherService::class)->dispatch(
                            (int) $exam->creator_id,
                            'proctoring.violation_limit',
                            [
                                'attempt_id' => $locked->id,
                                'exam_id' => $exam->id,
                                'user_id' => $locked->user_id,
                                'violations_count' => $newCount,
                                'integrity_risk_score' => (int) $locked->integrity_risk_score,
                            ]
                        );
                    } catch (\Throwable $e) {
                        report($e);
                    }
                }

                return [
                    'violations_count' => $newCount,
                    'max_violations' => (int) $maxViolations,
                    'integrity_risk_score' => (int) $locked->integrity_risk_score,
                    'terminated' => true,
                    'redirect_url' => route('attempts.results', $locked),
                ];
            }

            return [
                'violations_count' => $newCount,
                'max_violations' => $maxViolations !== null ? (int) $maxViolations : null,
                'integrity_risk_score' => (int) $locked->integrity_risk_score,
                'terminated' => false,
                'redirect_url' => null,
            ];
        });

        return response()->json($payload);
    }

    public function uploadProctorSnapshot(Request $request, ExamAttempt $attempt): JsonResponse
    {
        abort_unless($attempt->user_id === $request->user()->id, 403);

        if (! $attempt->isInProgress() || $attempt->is_practice) {
            return response()->json(['ok' => false, 'message' => 'Snapshot ignored for inactive/practice attempt.'], 422);
        }

        $validated = $request->validate([
            'capture_type' => ['nullable', Rule::in(['pre_exam', 'periodic', 'manual', 'flagged'])],
            'image' => ['nullable', 'image', 'max:2048'],
            'image_data' => ['nullable', 'string', 'max:2500000'],
            'face_detected' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $path = null;
        if ($request->hasFile('image')) {
            $path = $request->file('image')->store('proctor-snapshots', 'public');
        } elseif (! empty($validated['image_data'])) {
            $raw = (string) $validated['image_data'];
            if (preg_match('/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i', $raw, $m) === 1) {
                $ext = strtolower($m[1]) === 'jpeg' ? 'jpg' : strtolower($m[1]);
                $decoded = base64_decode($m[2], true);
                if (is_string($decoded) && $decoded !== '') {
                    $filename = 'proctor-snapshots/attempt-'.$attempt->id.'-'.Str::random(12).".{$ext}";
                    Storage::disk('public')->put($filename, $decoded);
                    $path = $filename;
                }
            }
        }

        if (! $path) {
            return response()->json(['ok' => false, 'message' => 'Valid image file or base64 data URL required.'], 422);
        }

        $snapshot = AttemptProctorSnapshot::query()->create([
            'attempt_id' => $attempt->id,
            'capture_type' => $validated['capture_type'] ?? 'periodic',
            'image_path' => $path,
            'ip_address' => $request->ip(),
            'face_detected' => array_key_exists('face_detected', $validated) ? (bool) $validated['face_detected'] : true,
            'notes' => $validated['notes'] ?? null,
            'captured_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'snapshot' => [
                'id' => $snapshot->id,
                'capture_type' => $snapshot->capture_type,
                'image_url' => $snapshot->imageUrl(),
                'captured_at' => $snapshot->captured_at?->toIso8601String(),
            ],
        ], 201);
    }

    public function reportQuestion(Request $request, ExamAttempt $attempt): JsonResponse|RedirectResponse
    {
        $user = $request->user();
        abort_unless($attempt->user_id === $user->id, 403);

        $validated = $request->validate([
            'question_id' => ['required', 'integer'],
            'reason' => ['required', 'string', Rule::in([
                'typo',
                'wrong_answer',
                'unclear',
                'technical_media',
                'other',
            ])],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $questionId = (int) $validated['question_id'];
        $belongsToAttempt = (int) $attempt->current_question_id === $questionId
            || $attempt->answers()->where('question_id', $questionId)->exists();

        abort_unless($belongsToAttempt, 403);

        $report = QuestionReport::updateOrCreate(
            [
                'question_id' => $questionId,
                'user_id' => $user->id,
                'status' => 'open',
            ],
            [
                'exam_id' => $attempt->exam_id,
                'attempt_id' => $attempt->id,
                'reason' => $validated['reason'],
                'notes' => isset($validated['notes']) && trim($validated['notes']) !== '' ? trim($validated['notes']) : null,
            ]
        );

        if ($request->expectsJson()) {
            return response()->json([
                'ok' => true,
                'report_id' => $report->id,
            ]);
        }

        return back()->with('success', 'Thank you. Your report has been sent to the instructor for review.');
    }

    public function finish(Request $request, ExamAttempt $attempt, AdaptiveEngineService $engine): RedirectResponse
    {
        abort_unless($attempt->user_id === $request->user()->id, 403);

        if ($attempt->isInProgress()) {
            $engine->finalizeAttempt($attempt, 'manual_submit');
        }

        return redirect()->route('attempts.results', $attempt);
    }

    public function results(Request $request, ExamAttempt $attempt, AdaptiveEngineService $engine): Response|RedirectResponse
    {
        $user = $request->user();
        $attempt->loadMissing('exam:id,creator_id,hide_results_until_close,closes_at');
        abort_unless(
            $attempt->user_id === $user->id
            || $attempt->exam?->isManagedBy($user),
            403
        );

        if ($attempt->isInProgress()) {
            if ($attempt->isExpired()) {
                $engine->finalizeAttempt($attempt, 'time_expired');
                $attempt->refresh();
            } else {
                return redirect()->route('attempts.show', $attempt);
            }
        }

        $exam = $attempt->exam()->with(['topic:id,name,color', 'creator:id,name', 'creator.branding'])->firstOrFail();
        $resultsHidden = $exam->isResultsHiddenFor($user);

        $answers = $resultsHidden
            ? collect()
            : $attempt->answers()->with(['question.topic:id,name,color'])->get();

        $durationSeconds = ($attempt->started_at && $attempt->completed_at)
            ? max(0, (int) $attempt->started_at->diffInSeconds($attempt->completed_at))
            : (int) $attempt->answers()->sum('response_time_seconds');

        $attempt->loadMissing(['user:id,name,email', 'violations', 'proctorSnapshots', 'certificate']);
        $canProvideFeedback = $exam->isManagedBy($user);
        $rapidGuessing = $resultsHidden
            ? ['count' => 0, 'total' => 0, 'rate_percent' => 0.0, 'flagged_steps' => []]
            : $engine->computeAttemptRapidGuessing($attempt);
        $computedRiskScore = $resultsHidden
            ? 0
            : max((int) ($attempt->integrity_risk_score ?? 0), $engine->computeIntegrityRiskScore($attempt, $rapidGuessing['count']));

        if ($resultsHidden) {
            return Inertia::render('Exam/Results', [
                'resultsHidden' => true,
                'resultsAvailableAt' => $exam->closes_at?->toIso8601String(),
                'attempt' => [
                    'id' => $attempt->id,
                    'status' => $attempt->status,
                    'current_theta' => null,
                    'current_se' => null,
                    'final_score' => null,
                    'passed' => null,
                    'proficiency_band' => null,
                    'questions_answered' => $attempt->questions_answered,
                    'correct_count' => null,
                    'termination_reason' => $attempt->termination_reason,
                    'violations_count' => (int) $attempt->violations_count,
                    'instructor_feedback' => $attempt->instructor_feedback,
                    'instructor_feedback_at' => $attempt->instructor_feedback_at?->toIso8601String(),
                    'duration_seconds' => $durationSeconds,
                    'started_at' => $attempt->started_at?->toIso8601String(),
                    'completed_at' => $attempt->completed_at?->toIso8601String(),
                ],
                'student' => $attempt->user ? [
                    'id' => $attempt->user->id,
                    'name' => $attempt->user->name,
                    'email' => $attempt->user->email,
                ] : null,
                'canProvideFeedback' => false,
                'exam' => [
                    'id' => $exam->id,
                    'title' => $exam->title,
                    'creator_name' => $exam->creator?->name,
                    'adaptive_mode' => $exam->adaptive_mode,
                    'passing_theta' => $exam->passing_theta,
                    'passing_score' => $engine->thetaToScaledScore((float) $exam->passing_theta),
                    'target_se' => $exam->target_se,
                    'closes_at' => $exam->closes_at?->toIso8601String(),
                    'topic' => $exam->topic,
                ],
                'trajectory' => [],
                'topicBreakdown' => [],
                'violations' => [],
                'review' => [],
            ]);
        }

        $trajectory = [
            [
                'step' => 0,
                'theta' => (float) $exam->initial_theta,
                'se' => 1.000,
                'difficulty' => null,
                'is_correct' => null,
                'topic' => null,
            ],
        ];

        foreach ($answers as $ans) {
            $trajectory[] = [
                'step' => $ans->step_number,
                'theta' => $ans->theta_after,
                'se' => $ans->se_after,
                'difficulty' => $ans->item_difficulty,
                'is_correct' => $ans->is_correct,
                'topic' => $ans->question?->topic?->name ?? $exam->topic?->name,
            ];
        }

        $topicBreakdown = $answers
            ->groupBy(fn ($ans) => $ans->question?->topic?->name ?? $exam->topic?->name ?? 'General')
            ->map(function ($group, $topicName) {
                $total = $group->count();
                $correct = $group->where('is_correct', true)->count();
                $avgDiff = round((float) $group->avg('item_difficulty'), 2);
                $color = $group->first()?->question?->topic?->color ?? '#4f46e5';

                return [
                    'topic' => $topicName,
                    'color' => $color,
                    'total' => $total,
                    'correct' => $correct,
                    'accuracy' => $total > 0 ? round(($correct / $total) * 100, 1) : 0,
                    'avg_difficulty' => $avgDiff,
                ];
            })
            ->values();

        $pendingGradingCount = $answers->filter(fn ($ans): bool => $ans->isPendingGrading())->count();

        return Inertia::render('Exam/Results', [
            'resultsHidden' => false,
            'resultsAvailableAt' => null,
            'attempt' => [
                'id' => $attempt->id,
                'status' => $attempt->status,
                'is_practice' => (bool) $attempt->is_practice,
                'has_pending_grading' => $pendingGradingCount > 0,
                'pending_grading_count' => $pendingGradingCount,
                'current_theta' => $attempt->current_theta,
                'current_se' => $attempt->current_se,
                'final_score' => $attempt->final_score ?? $engine->thetaToScaledScore((float) $attempt->current_theta),
                'passed' => $attempt->passed,
                'proficiency_band' => $engine->proficiencyBand((float) $attempt->current_theta),
                'questions_answered' => $attempt->questions_answered,
                'correct_count' => $attempt->correct_count,
                'termination_reason' => $attempt->termination_reason,
                'violations_count' => (int) $attempt->violations_count,
                'device_mismatch_count' => (int) ($attempt->device_mismatch_count ?? 0),
                'integrity_risk_score' => $computedRiskScore,
                'initial_ip' => $canProvideFeedback ? $attempt->initial_ip : null,
                'last_ip' => $canProvideFeedback ? $attempt->last_ip : null,
                'rapid_guessing' => $rapidGuessing,
                'instructor_feedback' => $attempt->instructor_feedback,
                'instructor_feedback_at' => $attempt->instructor_feedback_at?->toIso8601String(),
                'ai_summary' => $attempt->ai_summary,
                'ai_summary_generated_at' => $attempt->ai_summary_generated_at?->toIso8601String(),
                'duration_seconds' => $durationSeconds,
                'started_at' => $attempt->started_at?->toIso8601String(),
                'completed_at' => $attempt->completed_at?->toIso8601String(),
                'certificate' => (! $attempt->is_practice && $attempt->certificate) ? [
                    'certificate_code' => $attempt->certificate->certificate_code,
                    'issued_at' => $attempt->certificate->issued_at?->toIso8601String(),
                    'is_valid' => ! $attempt->certificate->isRevoked(),
                    'verification_url' => route('certificates.show', $attempt->certificate->certificate_code),
                ] : null,
            ],
            'student' => $attempt->user ? [
                'id' => $attempt->user->id,
                'name' => $attempt->user->name,
                'email' => $attempt->user->email,
            ] : null,
            'canProvideFeedback' => $canProvideFeedback,
            'exam' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'creator_name' => $exam->creator?->name,
                'adaptive_mode' => $exam->adaptive_mode,
                'passing_theta' => $exam->passing_theta,
                'passing_score' => $engine->thetaToScaledScore((float) $exam->passing_theta),
                'target_se' => $exam->target_se,
                'closes_at' => $exam->closes_at?->toIso8601String(),
                'practice_enabled' => $exam->canStartPracticeFor($user),
                'requires_pin' => $exam->requiresPin(),
                'requires_voucher' => $exam->requiresVoucher() && ! $exam->hasEnrollmentFor($user),
                'topic' => $exam->topic,
            ],
            'trajectory' => $trajectory,
            'topicBreakdown' => $topicBreakdown,
            'violations' => $attempt->violations->map(fn (AttemptViolation $v): array => [
                'id' => $v->id,
                'type' => $v->type,
                'details' => $v->details,
                'occurred_at' => $v->occurred_at?->toIso8601String(),
            ])->values(),
            'proctorSnapshots' => $canProvideFeedback
                ? $attempt->proctorSnapshots->map(fn (AttemptProctorSnapshot $s): array => [
                    'id' => $s->id,
                    'capture_type' => $s->capture_type,
                    'image_url' => $s->imageUrl(),
                    'ip_address' => $s->ip_address,
                    'face_detected' => (bool) $s->face_detected,
                    'captured_at' => $s->captured_at?->toIso8601String(),
                ])->values()
                : [],
            'teacherBranding' => $exam->creator?->branding?->toFrontendPayload(),
            'review' => $answers->map(fn ($ans) => [
                'id' => $ans->id,
                'question_id' => $ans->question_id,
                'step_number' => $ans->step_number,
                'question_type' => $ans->question?->question_type ?? 'mcq',
                'selected_option' => $ans->selected_option,
                'correct_option' => $ans->question?->correct_option,
                'correct_display' => $ans->question?->formatCorrectDisplay(),
                'answer_config' => $ans->question?->answer_config,
                'is_correct' => $ans->is_correct,
                'grading_status' => $ans->grading_status ?? 'auto',
                'awarded_points' => $ans->awarded_points,
                'max_points' => $ans->max_points,
                'grader_feedback' => $ans->grader_feedback,
                'graded_at' => $ans->graded_at?->toIso8601String(),
                'response_time_seconds' => $ans->response_time_seconds,
                'theta_before' => $ans->theta_before,
                'theta_after' => $ans->theta_after,
                'item_difficulty' => $ans->item_difficulty,
                'item_information' => $ans->item_information,
                'difficulty_label' => $ans->question?->difficultyLabel(),
                'stem' => $ans->question?->stem,
                'code_snippet' => $ans->question?->code_snippet,
                'image_url' => $ans->question?->imageUrl(),
                'audio_url' => $ans->question?->audioUrl(),
                'options' => $ans->question?->options ?? [],
                'explanation' => $ans->question?->explanation,
                'topic' => $ans->question?->topic,
            ]),
        ]);
    }

    public function generateAiSummary(
        Request $request,
        ExamAttempt $attempt,
        AdaptiveEngineService $engine,
        AiQuestionGeneratorService $ai
    ): JsonResponse {
        $user = $request->user();
        $attempt->loadMissing('exam:id,title,creator_id,topic_id,hide_results_until_close,closes_at,practice_enabled');

        abort_unless(
            $attempt->user_id === $user->id || $attempt->exam?->isManagedBy($user),
            403
        );

        if (! app(PlanEntitlementService::class)->canUseFeature($user, 'ai_study_summary')) {
            return response()->json([
                'ok' => false,
                'message' => 'AI Post-Exam Study Summary requires a Pro subscription.',
                'reason' => 'pro_required',
            ], 403);
        }

        if ($attempt->isInProgress()) {
            return response()->json([
                'ok' => false,
                'message' => 'Complete the attempt before generating an AI study summary.',
            ], 422);
        }

        if ($attempt->exam?->isResultsHiddenFor($user)) {
            abort(403, 'Results are hidden until the exam closes.');
        }

        $validated = $request->validate([
            'locale' => ['nullable', Rule::in(['en', 'ar'])],
        ]);

        $locale = (string) ($validated['locale'] ?? 'en');
        try {
            $summary = $ai->generateAttemptStudySummary($attempt, $engine, $locale, $user);
        } catch (AiGovernanceException $e) {
            return response()->json([
                'ok' => false,
                'message' => $e->getMessage(),
                'reason' => $e->reason,
            ], $e->statusCode);
        }

        $attempt->update([
            'ai_summary' => $summary,
            'ai_summary_generated_at' => now(),
        ]);

        return response()->json([
            'ok' => true,
            'ai_summary' => $summary,
            'generated_at' => $attempt->ai_summary_generated_at?->toIso8601String(),
        ]);
    }

    private function sessionLockKey(int $attemptId): string
    {
        return "attempt_lock_{$attemptId}";
    }

    private function verifyOrClaimSessionLock(Request $request, ExamAttempt $attempt): bool
    {
        $sessionKey = $this->sessionLockKey($attempt->id);

        if ($attempt->active_session_token === null) {
            $token = Str::random(40);
            $attempt->update(['active_session_token' => $token]);
            $request->session()->put($sessionKey, $token);

            return true;
        }

        return hash_equals(
            (string) $attempt->active_session_token,
            (string) $request->session()->get($sessionKey, '')
        );
    }

    /**
     * @param  string|array<int, string>  $rawSelection
     */
    private function validateAndNormalizeResponse(Question $question, string|array $rawSelection): string
    {
        $type = $question->question_type ?? 'mcq';

        if ($type === 'numeric') {
            $normalized = $question->normalizeAnswerForType($rawSelection);
            if ($normalized === '' || ! is_numeric($normalized)) {
                throw ValidationException::withMessages([
                    'selected_option' => 'Please enter a valid numeric value.',
                ]);
            }

            return $normalized;
        }

        if ($type === 'short_answer') {
            $normalized = $question->normalizeAnswerForType($rawSelection);
            if ($normalized === '') {
                throw ValidationException::withMessages([
                    'selected_option' => 'Please enter your answer before submitting.',
                ]);
            }

            return $normalized;
        }

        if ($type === 'essay') {
            $normalized = $question->normalizeAnswerForType($rawSelection);
            if ($normalized === '') {
                throw ValidationException::withMessages([
                    'selected_option' => 'Please write your essay response before submitting.',
                ]);
            }

            return $normalized;
        }

        if ($type === 'ordering') {
            $normalized = Question::normalizeOrderedSelection($rawSelection);
            $submittedIds = array_values(array_filter(explode(',', $normalized)));
            $expectedIds = collect($question->options ?? [])
                ->pluck('id')
                ->map(fn ($id): string => strtolower((string) $id))
                ->all();

            $sortedSubmitted = $submittedIds;
            $sortedExpected = $expectedIds;
            sort($sortedSubmitted);
            sort($sortedExpected);

            if ($submittedIds === [] || $sortedSubmitted !== $sortedExpected) {
                throw ValidationException::withMessages([
                    'selected_option' => 'Please order all items before submitting.',
                ]);
            }

            return $normalized;
        }

        if ($type === 'matching') {
            $normalized = Question::normalizeSelection($rawSelection);
            $entries = array_values(array_filter(explode(',', $normalized)));
            $expectedLeft = collect($question->options ?? [])
                ->pluck('id')
                ->map(fn ($id): string => strtolower((string) $id))
                ->sort()
                ->values()
                ->all();
            $validRight = collect($question->answer_config['pairs'] ?? [])
                ->pluck('right_id')
                ->map(fn ($id): string => strtolower((string) $id))
                ->all();

            $seenLeft = [];
            foreach ($entries as $entry) {
                if (! str_contains($entry, ':')) {
                    throw ValidationException::withMessages([
                        'selected_option' => 'Please match every item to a choice.',
                    ]);
                }
                [$left, $right] = explode(':', $entry, 2);
                if (! in_array($left, $expectedLeft, true) || ! in_array($right, $validRight, true)) {
                    throw ValidationException::withMessages([
                        'selected_option' => 'Please select valid matching pairs.',
                    ]);
                }
                $seenLeft[] = $left;
            }

            sort($seenLeft);
            if ($seenLeft !== $expectedLeft) {
                throw ValidationException::withMessages([
                    'selected_option' => 'Please match every item before submitting.',
                ]);
            }

            return $normalized;
        }

        $normalized = Question::normalizeSelection($rawSelection);
        $pickedKeys = array_values(array_filter(explode(',', $normalized)));
        $allowedKeys = collect($question->options ?? [])
            ->pluck('id')
            ->map(fn ($id): string => strtolower((string) $id))
            ->all();

        if ($allowedKeys === []) {
            $allowedKeys = $type === 'true_false' ? ['a', 'b'] : ['a', 'b', 'c', 'd'];
        }

        if ($pickedKeys === [] || array_diff($pickedKeys, $allowedKeys) !== []) {
            throw ValidationException::withMessages([
                'selected_option' => 'Please select a valid option.',
            ]);
        }

        if ($type !== 'multi_select' && count($pickedKeys) !== 1) {
            throw ValidationException::withMessages([
                'selected_option' => 'This question expects a single selected option.',
            ]);
        }

        return $normalized;
    }

    private function userAgentHash(Request $request): string
    {
        return hash('sha256', (string) $request->userAgent());
    }

    private function detectEnvironmentDrift(Request $request, ExamAttempt $attempt, AdaptiveEngineService $engine): void
    {
        if ($attempt->is_practice || ! $attempt->isInProgress()) {
            return;
        }

        $ip = (string) $request->ip();
        $uaHash = $this->userAgentHash($request);
        $ipChanged = $attempt->last_ip !== null && $ip !== '' && $attempt->last_ip !== $ip;
        $uaChanged = $attempt->last_user_agent_hash !== null && $attempt->last_user_agent_hash !== $uaHash;

        if (! $ipChanged && ! $uaChanged) {
            if ($attempt->initial_ip === null && $ip !== '') {
                $attempt->forceFill([
                    'initial_ip' => $ip,
                    'last_ip' => $ip,
                    'initial_user_agent_hash' => $uaHash,
                    'last_user_agent_hash' => $uaHash,
                ])->saveQuietly();
            }

            return;
        }

        if ($ipChanged) {
            AttemptViolation::query()->create([
                'attempt_id' => $attempt->id,
                'type' => 'ip_mismatch',
                'details' => "IP changed from {$attempt->last_ip} to {$ip}",
                'occurred_at' => now(),
            ]);
        }

        if ($uaChanged) {
            AttemptViolation::query()->create([
                'attempt_id' => $attempt->id,
                'type' => 'device_mismatch',
                'details' => 'Browser user-agent fingerprint changed mid-session.',
                'occurred_at' => now(),
            ]);
        }

        $attempt->device_mismatch_count = (int) $attempt->device_mismatch_count + ($ipChanged ? 1 : 0) + ($uaChanged ? 1 : 0);
        $attempt->violations_count = (int) $attempt->violations_count + ($ipChanged ? 1 : 0) + ($uaChanged ? 1 : 0);
        $attempt->last_ip = $ip !== '' ? $ip : $attempt->last_ip;
        $attempt->last_user_agent_hash = $uaHash;
        $attempt->last_violation_at = now();
        $attempt->integrity_risk_score = $engine->computeIntegrityRiskScore($attempt);
        $attempt->save();
    }
}
