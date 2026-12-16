<?php

namespace App\Http\Controllers;

use App\Exceptions\AiGovernanceException;
use App\Mail\GroupExamAssignedMail;
use App\Mail\GroupExamReminderMail;
use App\Mail\StudentAccountCreatedMail;
use App\Models\AttemptAnswer;
use App\Models\AttemptProctorSnapshot;
use App\Models\AttemptViolation;
use App\Models\Exam;
use App\Models\ExamAssignment;
use App\Models\ExamAttempt;
use App\Models\ExamStudentAccommodation;
use App\Models\ExamVoucher;
use App\Models\Group;
use App\Models\Question;
use App\Models\QuestionReport;
use App\Models\TeacherApiToken;
use App\Models\TeacherBranding;
use App\Models\TeacherWebhook;
use App\Models\Topic;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\AdaptiveEngineService;
use App\Services\AiQuestionGeneratorService;
use App\Services\AuditLogger;
use App\Services\DocumentTextExtractor;
use App\Services\PlanEntitlementService;
use App\Services\QuestionImportParserService;
use App\Support\CsvExporter;
use App\Support\MediaStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StudioController extends Controller
{
    public function index(Request $request, AdaptiveEngineService $engine, ?string $tab = null): Response
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);

        $examsQuery = Exam::query()
            ->with(['topic:id,name,color', 'creator:id,name', 'collaborators:id,name'])
            ->withCount([
                'questions',
                'questions as active_questions_count' => fn ($q) => $q->where('is_active', true),
                'attempts as completed_attempts_count' => fn ($q) => $q->where('status', '!=', 'in_progress')->where('is_practice', false),
                'attempts as passed_attempts_count' => fn ($q) => $q->where('passed', true)->where('is_practice', false),
                'assignments',
                'collaborators',
            ])
            ->withAvg(['attempts as avg_theta' => fn ($q) => $q->where('status', '!=', 'in_progress')->where('is_practice', false)], 'current_theta')
            ->withAvg(['attempts as avg_score' => fn ($q) => $q->where('status', '!=', 'in_progress')->where('is_practice', false)], 'final_score')
            ->managedBy($user)
            ->orderByDesc('id');

        $exams = $examsQuery
            ->get()
            ->map(function (Exam $exam) use ($engine, $user): array {
                $completed = (int) $exam->completed_attempts_count;
                $passedCount = (int) $exam->passed_attempts_count;

                return [
                    'id' => $exam->id,
                    'title' => $exam->title,
                    'slug' => $exam->slug,
                    'description' => $exam->description,
                    'topic_id' => $exam->topic_id,
                    'status' => $exam->status,
                    'visibility' => $exam->visibility ?? Exam::VISIBILITY_PUBLIC,
                    'adaptive_mode' => $exam->adaptive_mode,
                    'selection_strategy' => $exam->selection_strategy ?? Exam::SELECTION_DETERMINISTIC,
                    'randomesque_k' => (int) ($exam->randomesque_k ?? 3),
                    'content_blueprint' => $exam->content_blueprint ?? [],
                    'min_questions' => $exam->min_questions,
                    'max_questions' => $exam->max_questions,
                    'target_se' => $exam->target_se,
                    'initial_theta' => $exam->initial_theta,
                    'passing_theta' => $exam->passing_theta,
                    'passing_score' => $engine->thetaToScaledScore((float) $exam->passing_theta),
                    'time_limit_minutes' => $exam->time_limit_minutes,
                    'show_feedback_immediately' => $exam->show_feedback_immediately,
                    'practice_enabled' => (bool) $exam->practice_enabled,
                    'take_url' => route('exams.take', $exam),
                    'starts_at' => $exam->starts_at?->toIso8601String(),
                    'closes_at' => $exam->closes_at?->toIso8601String(),
                    'max_attempts' => $exam->max_attempts,
                    'shuffle_options' => (bool) $exam->shuffle_options,
                    'proctoring_enabled' => (bool) $exam->proctoring_enabled,
                    'require_fullscreen' => (bool) $exam->require_fullscreen,
                    'max_violations' => $exam->max_violations,
                    'require_webcam' => (bool) $exam->require_webcam,
                    'webcam_interval_seconds' => (int) ($exam->webcam_interval_seconds ?? 60),
                    'access_pin' => $exam->access_pin,
                    'requires_voucher' => (bool) $exam->requires_voucher,
                    'access_price' => $exam->access_price,
                    'access_currency' => $exam->access_currency ?? 'USD',
                    'hide_results_until_close' => (bool) $exam->hide_results_until_close,
                    'auto_reminders_enabled' => (bool) ($exam->auto_reminders_enabled ?? true),
                    'topic' => $exam->topic,
                    'creator' => $exam->creator,
                    'is_primary_owner' => $user->isAdmin() || $exam->creator_id === $user->id,
                    'collaborators_count' => (int) $exam->collaborators_count,
                    'questions_count' => $exam->questions_count,
                    'active_questions_count' => $exam->active_questions_count,
                    'completed_attempts_count' => $completed,
                    'assignments_count' => $exam->assignments_count,
                    'avg_theta' => $exam->avg_theta !== null ? round((float) $exam->avg_theta, 2) : null,
                    'avg_score' => $exam->avg_score !== null ? round((float) $exam->avg_score, 1) : null,
                    'pass_rate' => $completed > 0 ? round(($passedCount / $completed) * 100, 1) : null,
                ];
            });

        $examIds = $exams->pluck('id')->all();

        $questionModels = Question::query()
            ->where(function ($q) use ($examIds, $user): void {
                if ($user->isAdmin()) {
                    return;
                }
                if (! empty($examIds)) {
                    $q->whereIn('exam_id', $examIds)->orWhere(fn ($sq) => $sq->approvedShared());
                } else {
                    $q->approvedShared();
                }
            })
            ->with(['exam:id,title,adaptive_mode', 'topic:id,name,color'])
            ->withCount(['attemptAnswers' => fn ($q) => $q->where('grading_status', '!=', 'pending')])
            ->withCount(['attemptAnswers as correct_answers_count' => fn ($q) => $q->where('grading_status', '!=', 'pending')->where('is_correct', true)])
            ->withCount(['reports as open_reports_count' => fn ($q) => $q->where('status', 'open')])
            ->orderByDesc('id')
            ->get();

        $bankQuestionIds = $questionModels->pluck('id')->all();
        $answersByQuestionId = ! empty($bankQuestionIds)
            ? AttemptAnswer::query()
                ->whereIn('question_id', $bankQuestionIds)
                ->where('grading_status', '!=', 'pending')
                ->with('attempt:id,current_theta')
                ->get(['id', 'question_id', 'attempt_id', 'selected_option', 'is_correct', 'theta_before', 'grading_status'])
                ->groupBy('question_id')
            : collect();

        $questionBank = $questionModels->map(function (Question $q) use ($engine, $examIds, $user, $answersByQuestionId): array {
            $total = (int) $q->attempt_answers_count;
            $empiricalP = $total > 0 ? round(($q->correct_answers_count / $total) * 100, 1) : null;

            $mode = $q->exam?->adaptive_mode ?? 'irt_3pl';
            $a = (float) $q->discrimination;
            $b = (float) $q->difficulty;
            $c = $mode === 'irt_2pl' ? 0.0 : (float) $q->guessing;
            $expectedP = round(($c + (1.0 - $c) / (1.0 + exp($a * $b))) * 100, 1);

            /** @var Collection<int, AttemptAnswer> $qAnswers */
            $qAnswers = $answersByQuestionId->get($q->id, collect());
            $pointBiserial = $engine->computePointBiserial($qAnswers);

            $distractors = [];
            $qType = $q->question_type ?? 'mcq';
            if (in_array($qType, ['mcq', 'true_false', 'multi_select'], true) && is_array($q->options)) {
                $correctKeys = array_values(array_filter(explode(',', Question::normalizeSelection((string) $q->correct_option))));
                $countsByOpt = [];
                foreach ($qAnswers as $ans) {
                    $picked = array_values(array_filter(explode(',', Question::normalizeSelection((string) $ans->selected_option))));
                    foreach ($picked as $key) {
                        $countsByOpt[$key] = ($countsByOpt[$key] ?? 0) + 1;
                    }
                }

                foreach ($q->options as $opt) {
                    $optId = strtolower((string) ($opt['id'] ?? ''));
                    if ($optId === '') {
                        continue;
                    }
                    $optCount = (int) ($countsByOpt[$optId] ?? 0);
                    $optPercent = $total > 0 ? round(($optCount / $total) * 100, 1) : 0.0;
                    $isCorrectOpt = in_array($optId, $correctKeys, true);

                    $distractors[] = [
                        'id' => $optId,
                        'text' => (string) ($opt['text'] ?? ''),
                        'count' => $optCount,
                        'percent' => $optPercent,
                        'is_correct' => $isCorrectOpt,
                        'non_functioning' => ! $isCorrectOpt && $total >= 5 && $optPercent < 5.0,
                    ];
                }
            }

            $flags = [];
            if (! $q->is_active) {
                $flags[] = 'inactive';
            }
            if ($a < 0.70) {
                $flags[] = 'low_discrimination';
            }
            if ((int) $q->exposure_count >= 15) {
                $flags[] = 'high_exposure';
            }
            if ($empiricalP !== null && $total >= 5 && abs($empiricalP - $expectedP) >= 30.0) {
                $flags[] = 'miscalibrated';
            }
            if ($pointBiserial !== null && $pointBiserial < 0.15) {
                $flags[] = 'low_point_biserial';
            }

            $suggestedDifficulty = ($empiricalP !== null && $total >= 5)
                ? $engine->suggestDifficulty($q, $empiricalP, $mode)
                : null;

            return [
                'id' => $q->id,
                'exam_id' => $q->exam_id,
                'exam' => $q->exam,
                'topic_id' => $q->topic_id,
                'topic' => $q->topic,
                'question_type' => $qType,
                'stem' => $q->stem,
                'code_snippet' => $q->code_snippet,
                'image_url' => $q->imageUrl(),
                'audio_url' => $q->audioUrl(),
                'options' => $q->options,
                'answer_config' => $q->answer_config,
                'correct_option' => $q->correct_option,
                'correct_display' => $q->formatCorrectDisplay(),
                'open_reports_count' => (int) $q->open_reports_count,
                'explanation' => $q->explanation,
                'hint' => $q->hint,
                'difficulty' => $q->difficulty,
                'difficulty_label' => $q->difficultyLabel(),
                'discrimination' => $q->discrimination,
                'guessing' => $q->guessing,
                'exposure_count' => $q->exposure_count,
                'is_active' => $q->is_active,
                'is_shared' => (bool) $q->is_shared,
                'shared_status' => $q->shared_status ?? 'none',
                'shared_rejection_reason' => $q->shared_rejection_reason,
                'can_edit' => $user->isAdmin() || in_array($q->exam_id, $examIds, true),
                'responses_count' => $total,
                'correct_answers_count' => (int) $q->correct_answers_count,
                'empirical_p' => $empiricalP,
                'expected_p' => $expectedP,
                'point_biserial' => $pointBiserial,
                'distractors' => $distractors,
                'suggested_difficulty' => $suggestedDifficulty,
                'diagnostic_flags' => $flags,
            ];
        });

        $studentAttempts = ExamAttempt::query()
            ->whereIn('exam_id', $examIds)
            ->where('is_practice', false)
            ->with(['user:id,name,email', 'exam:id,title,topic_id', 'exam.topic:id,name,color', 'answers:id,attempt_id,response_time_seconds,item_difficulty,step_number,question_id', 'answers.question:id,stem'])
            ->withCount('proctorSnapshots')
            ->orderByDesc('id')
            ->limit(100)
            ->get()
            ->map(function (ExamAttempt $a) use ($engine): array {
                $rapid = $engine->computeAttemptRapidGuessing($a);
                $risk = max((int) ($a->integrity_risk_score ?? 0), $engine->computeIntegrityRiskScore($a, $rapid['count']));

                return [
                    'id' => $a->id,
                    'exam_id' => $a->exam_id,
                    'exam' => $a->exam,
                    'candidate' => $a->user,
                    'status' => $a->status,
                    'current_theta' => $a->current_theta,
                    'current_se' => $a->current_se,
                    'final_score' => $a->final_score,
                    'passed' => $a->passed,
                    'proficiency_band' => $engine->proficiencyBand((float) $a->current_theta),
                    'questions_answered' => $a->questions_answered,
                    'correct_count' => $a->correct_count,
                    'termination_reason' => $a->termination_reason,
                    'violations_count' => (int) $a->violations_count,
                    'device_mismatch_count' => (int) ($a->device_mismatch_count ?? 0),
                    'integrity_risk_score' => $risk,
                    'rapid_guess_count' => $rapid['count'],
                    'snapshots_count' => (int) $a->proctor_snapshots_count,
                    'instructor_feedback' => $a->instructor_feedback,
                    'instructor_feedback_at' => $a->instructor_feedback_at?->toIso8601String(),
                    'started_at' => $a->started_at?->toIso8601String(),
                    'completed_at' => $a->completed_at?->toIso8601String(),
                ];
            });

        $liveSessions = ExamAttempt::query()
            ->whereIn('exam_id', $examIds)
            ->where('status', 'in_progress')
            ->with([
                'user:id,name,email,avatar_path',
                'exam:id,title,max_questions,time_limit_minutes,topic_id,proctoring_enabled,max_violations,require_webcam',
                'violations' => fn ($q) => $q->limit(5),
                'proctorSnapshots' => fn ($q) => $q->limit(4),
            ])
            ->withCount('proctorSnapshots')
            ->orderByDesc('started_at')
            ->get()
            ->map(fn (ExamAttempt $a): array => [
                'id' => $a->id,
                'exam_id' => $a->exam_id,
                'exam' => $a->exam,
                'candidate' => $a->user ? [
                    'id' => $a->user->id,
                    'name' => $a->user->name,
                    'email' => $a->user->email,
                    'avatar_url' => $a->user->avatarUrl(),
                ] : null,
                'questions_answered' => $a->questions_answered,
                'correct_count' => $a->correct_count,
                'current_theta' => $a->current_theta,
                'current_se' => $a->current_se,
                'violations_count' => (int) $a->violations_count,
                'device_mismatch_count' => (int) ($a->device_mismatch_count ?? 0),
                'integrity_risk_score' => (int) ($a->integrity_risk_score ?? 0),
                'initial_ip' => $a->initial_ip,
                'last_ip' => $a->last_ip,
                'snapshots_count' => (int) $a->proctor_snapshots_count,
                'recent_snapshots' => $a->proctorSnapshots->map(fn (AttemptProctorSnapshot $s): array => [
                    'id' => $s->id,
                    'capture_type' => $s->capture_type,
                    'image_url' => $s->imageUrl(),
                    'captured_at' => $s->captured_at?->toIso8601String(),
                ])->values(),
                'has_session_lock' => ! empty($a->active_session_token),
                'is_online' => $a->last_heartbeat_at !== null && $a->last_heartbeat_at->greaterThan(now()->subSeconds(60)),
                'last_heartbeat_at' => $a->last_heartbeat_at?->toIso8601String(),
                'last_violation_at' => $a->last_violation_at?->toIso8601String(),
                'recent_violations' => $a->violations->map(fn (AttemptViolation $v): array => [
                    'id' => $v->id,
                    'type' => $v->type,
                    'details' => $v->details,
                    'occurred_at' => $v->occurred_at?->toIso8601String(),
                ])->values(),
                'started_at' => $a->started_at?->toIso8601String(),
                'expires_at' => $a->expires_at?->toIso8601String(),
                'remaining_seconds' => $a->expires_at ? max(0, (int) now()->diffInSeconds($a->expires_at, false)) : null,
                'is_expired' => $a->isExpired(),
            ]);

        $questionReports = QuestionReport::query()
            ->whereIn('exam_id', $examIds)
            ->with([
                'question:id,exam_id,stem,question_type',
                'exam:id,title',
                'reporter:id,name,email',
                'resolver:id,name',
            ])
            ->orderByRaw("CASE WHEN status = 'open' THEN 0 ELSE 1 END")
            ->orderByDesc('id')
            ->get()
            ->map(fn (QuestionReport $r): array => [
                'id' => $r->id,
                'question_id' => $r->question_id,
                'exam_id' => $r->exam_id,
                'attempt_id' => $r->attempt_id,
                'reason' => $r->reason,
                'notes' => $r->notes,
                'status' => $r->status,
                'resolution_note' => $r->resolution_note,
                'resolved_at' => $r->resolved_at?->toIso8601String(),
                'created_at' => $r->created_at?->toIso8601String(),
                'question' => $r->question,
                'exam' => $r->exam,
                'reporter' => $r->reporter,
                'resolver' => $r->resolver,
            ]);

        $completedThetas = ExamAttempt::query()
            ->whereIn('exam_id', $examIds)
            ->where('is_practice', false)
            ->where('status', '!=', 'in_progress')
            ->pluck('current_theta')
            ->map(fn ($v) => (float) $v);

        $thetaDistribution = [
            ['bucket' => 'very_low', 'range' => '< -1.5', 'count' => $completedThetas->filter(fn ($v) => $v < -1.5)->count()],
            ['bucket' => 'low', 'range' => '-1.5 .. -0.5', 'count' => $completedThetas->filter(fn ($v) => $v >= -1.5 && $v < -0.5)->count()],
            ['bucket' => 'mid', 'range' => '-0.5 .. +0.5', 'count' => $completedThetas->filter(fn ($v) => $v >= -0.5 && $v < 0.5)->count()],
            ['bucket' => 'high', 'range' => '+0.5 .. +1.5', 'count' => $completedThetas->filter(fn ($v) => $v >= 0.5 && $v < 1.5)->count()],
            ['bucket' => 'very_high', 'range' => '≥ +1.5', 'count' => $completedThetas->filter(fn ($v) => $v >= 1.5)->count()],
        ];

        $groupModels = Group::query()
            ->managedBy($user)
            ->withCount(['students', 'assignments'])
            ->orderByDesc('id')
            ->get(['id', 'name', 'code', 'color', 'teacher_id']);

        $allGroupedStudentIds = Group::query()
            ->whereIn('id', $groupModels->pluck('id'))
            ->with('students:id')
            ->get()
            ->flatMap(fn (Group $g) => $g->students->pluck('id'))
            ->unique()
            ->values();

        $totalAttempts = (int) $exams->sum('completed_attempts_count');
        $passRates = $exams->pluck('pass_rate')->filter(fn ($v) => $v !== null);
        $avgScores = $exams->pluck('avg_score')->filter(fn ($v) => $v !== null);
        $flaggedItemsCount = $questionBank->filter(fn (array $q) => count($q['diagnostic_flags']) > 0)->count();

        $studentsCountQuery = User::query()->where('role', 'student');
        if (! $user->isAdmin()) {
            $studentsCountQuery->where(function ($q) use ($user): void {
                $q->where('created_by_teacher_id', $user->id)
                    ->orWhereHas('groups', fn ($gq) => $gq->managedBy($user));
            });
        }

        $gradingQueue = ! empty($examIds)
            ? AttemptAnswer::query()
                ->whereHas('attempt', fn ($aq) => $aq->whereIn('exam_id', $examIds))
                ->where(function ($q): void {
                    $q->where('grading_status', '!=', 'auto')
                        ->orWhereHas('question', fn ($qq) => $qq->where('question_type', 'essay'));
                })
                ->with([
                    'attempt.user:id,name,email,avatar_path',
                    'attempt.exam:id,title,passing_theta',
                    'question:id,stem,answer_config,difficulty,topic_id,explanation',
                    'question.topic:id,name,color',
                    'grader:id,name',
                ])
                ->orderByRaw("CASE WHEN grading_status = 'pending' THEN 0 ELSE 1 END")
                ->orderByDesc('answered_at')
                ->limit(150)
                ->get()
                ->map(fn (AttemptAnswer $ans): array => [
                    'id' => $ans->id,
                    'attempt_id' => $ans->attempt_id,
                    'question_id' => $ans->question_id,
                    'exam_id' => $ans->attempt?->exam_id,
                    'exam_title' => $ans->attempt?->exam?->title,
                    'student' => $ans->attempt?->user ? [
                        'id' => $ans->attempt->user->id,
                        'name' => $ans->attempt->user->name,
                        'email' => $ans->attempt->user->email,
                        'avatar_url' => $ans->attempt->user->avatarUrl(),
                    ] : null,
                    'question' => $ans->question ? [
                        'id' => $ans->question->id,
                        'stem' => $ans->question->stem,
                        'difficulty' => $ans->question->difficulty,
                        'topic' => $ans->question->topic,
                        'rubric' => ($ans->question->answer_config ?? [])['rubric'] ?? null,
                        'sample_answer' => ($ans->question->answer_config ?? [])['sample_answer'] ?? $ans->question->explanation,
                        'pass_threshold_percent' => $ans->question->essayPassThresholdPercent(),
                    ] : null,
                    'student_answer' => $ans->selected_option,
                    'grading_status' => $ans->grading_status ?? 'pending',
                    'awarded_points' => $ans->awarded_points,
                    'max_points' => $ans->max_points ?? ($ans->question?->essayMaxPoints() ?? 10.0),
                    'is_correct' => (bool) $ans->is_correct,
                    'grader_feedback' => $ans->grader_feedback,
                    'grader_name' => $ans->grader?->name,
                    'answered_at' => $ans->answered_at?->toIso8601String(),
                    'graded_at' => $ans->graded_at?->toIso8601String(),
                    'attempt_status' => $ans->attempt?->status,
                    'is_practice' => (bool) ($ans->attempt?->is_practice ?? false),
                ])
            : collect();

        $pendingGradingCount = $gradingQueue->where('grading_status', 'pending')->count();

        $teacherStats = [
            'total_exams' => $exams->count(),
            'published_exams' => $exams->where('status', 'published')->count(),
            'draft_exams' => $exams->where('status', 'draft')->count(),
            'archived_exams' => $exams->where('status', 'archived')->count(),
            'total_questions' => $questionBank->count(),
            'active_questions' => $questionBank->where('is_active', true)->count(),
            'flagged_questions' => $flaggedItemsCount,
            'open_reports_count' => $questionReports->where('status', 'open')->count(),
            'pending_grading_count' => $pendingGradingCount,
            'total_attempts' => $totalAttempts,
            'in_progress_attempts' => $liveSessions->count(),
            'live_sessions_count' => $liveSessions->count(),
            'avg_pass_rate' => $passRates->isNotEmpty() ? round((float) $passRates->avg(), 1) : null,
            'avg_score' => $avgScores->isNotEmpty() ? round((float) $avgScores->avg(), 1) : null,
            'avg_theta' => $completedThetas->isNotEmpty() ? round((float) $completedThetas->avg(), 2) : null,
            'groups_count' => $groupModels->count(),
            'grouped_students_count' => $allGroupedStudentIds->count(),
            'active_assignments_count' => (int) $groupModels->sum('assignments_count'),
            'managed_students_count' => $studentsCountQuery->count(),
        ];

        $topics = Topic::query()->orderBy('name')->get(['id', 'name', 'slug', 'color']);

        $requestedTab = $tab ?: $request->string('tab')->toString();
        $validTabs = ['overview', 'live', 'exams', 'questions', 'grading', 'reports', 'results', 'diagnostics', 'pro'];
        $initialTab = in_array($requestedTab, $validTabs, true) ? $requestedTab : 'overview';

        $teacherBranding = TeacherBranding::query()->where('user_id', $user->id)->first();
        $webhooks = TeacherWebhook::query()
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->get()
            ->map(fn (TeacherWebhook $wh): array => [
                'id' => $wh->id,
                'name' => $wh->name,
                'url' => $wh->url,
                'events' => $wh->events ?? [],
                'is_active' => (bool) $wh->is_active,
                'last_triggered_at' => $wh->last_triggered_at?->toIso8601String(),
                'last_status_code' => $wh->last_status_code,
                'last_error' => $wh->last_error,
            ]);
        $apiTokens = TeacherApiToken::query()
            ->where('user_id', $user->id)
            ->orderByDesc('id')
            ->get()
            ->map(fn (TeacherApiToken $tk): array => [
                'id' => $tk->id,
                'name' => $tk->name,
                'token_prefix' => $tk->token_prefix,
                'abilities' => $tk->abilities ?? [],
                'is_active' => (bool) $tk->is_active,
                'last_used_at' => $tk->last_used_at?->toIso8601String(),
                'expires_at' => $tk->expires_at?->toIso8601String(),
                'created_at' => $tk->created_at?->toIso8601String(),
            ]);

        return Inertia::render('Studio/Index', [
            'initialTab' => $initialTab,
            'exams' => $exams->values(),
            'topics' => $topics,
            'teacherStats' => $teacherStats,
            'questionBank' => $questionBank->values(),
            'questionReports' => $questionReports->values(),
            'gradingQueue' => $gradingQueue->values(),
            'studentAttempts' => $studentAttempts->values(),
            'liveSessions' => $liveSessions->values(),
            'thetaDistribution' => $thetaDistribution,
            'groupComparison' => $this->buildGroupComparison($groupModels, $examIds)->values(),
            'groups' => $groupModels->map(fn (Group $g): array => [
                'id' => $g->id,
                'name' => $g->name,
                'code' => $g->code,
                'color' => $g->color,
                'students_count' => $g->students_count,
                'assignments_count' => $g->assignments_count,
            ])->values(),
            'proSuite' => [
                'branding' => $teacherBranding?->toFrontendPayload() ?? [
                    'academy_name' => '',
                    'academy_tagline' => '',
                    'brand_color' => '#4f46e5',
                    'logo_url' => null,
                    'certificate_signature_url' => null,
                    'certificate_signer_name' => '',
                    'certificate_signer_title' => '',
                    'report_footer_note' => '',
                    'show_platform_branding' => true,
                ],
                'webhooks' => $webhooks->values(),
                'supported_webhook_events' => TeacherWebhook::SUPPORTED_EVENTS,
                'api_tokens' => $apiTokens->values(),
                'supported_api_abilities' => TeacherApiToken::SUPPORTED_ABILITIES,
            ],
        ]);
    }

    public function createExam(Request $request): Response
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);

        $bankExams = Exam::query()->managedBy($user)->orderBy('title')->get(['id', 'title', 'topic_id', 'adaptive_mode']);
        $scopedExamIds = $bankExams->pluck('id')->all();

        $questionBank = Question::query()
            ->where(function ($q) use ($scopedExamIds, $user): void {
                if ($user->isAdmin()) {
                    return;
                }
                if (! empty($scopedExamIds)) {
                    $q->whereIn('exam_id', $scopedExamIds)->orWhere(fn ($sq) => $sq->approvedShared());
                } else {
                    $q->approvedShared();
                }
            })
            ->with(['exam:id,title', 'topic:id,name,color'])
            ->orderByDesc('id')
            ->get()
            ->map(fn (Question $q): array => [
                'id' => $q->id,
                'exam_id' => $q->exam_id,
                'exam' => $q->exam,
                'topic_id' => $q->topic_id,
                'topic' => $q->topic,
                'question_type' => $q->question_type ?? 'mcq',
                'stem' => $q->stem,
                'code_snippet' => $q->code_snippet,
                'image_url' => $q->imageUrl(),
                'audio_url' => $q->audioUrl(),
                'options' => $q->options,
                'answer_config' => $q->answer_config,
                'correct_option' => $q->correct_option,
                'explanation' => $q->explanation,
                'difficulty' => $q->difficulty,
                'difficulty_label' => $q->difficultyLabel(),
                'discrimination' => $q->discrimination,
                'guessing' => $q->guessing,
                'is_active' => $q->is_active,
            ]);

        $topics = Topic::query()->orderBy('name')->get(['id', 'name', 'slug', 'color']);

        return Inertia::render('Studio/ExamCreate', [
            'topics' => $topics,
            'questionBank' => $questionBank->values(),
            'bankExams' => $bankExams->values(),
            'sidebarCounts' => $this->buildSidebarCounts($user, $scopedExamIds),
        ]);
    }

    public function storeExam(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);

        $validated = $this->validateExam($request);
        $this->enforceExamProRules($user, $validated);

        $extra = $request->validate([
            'bank_question_ids' => ['nullable', 'array', 'max:200'],
            'bank_question_ids.*' => ['integer', 'exists:questions,id'],
            'new_questions' => ['nullable', 'array', 'max:100'],
            'new_questions.*.topic_id' => ['nullable', 'exists:topics,id'],
            'new_questions.*.question_type' => ['nullable', Rule::in(Question::SUPPORTED_TYPES)],
            'new_questions.*.stem' => ['required', 'string', 'max:3000'],
            'new_questions.*.code_snippet' => ['nullable', 'string', 'max:5000'],
            'new_questions.*.option_a' => ['nullable', 'string', 'max:500'],
            'new_questions.*.option_b' => ['nullable', 'string', 'max:500'],
            'new_questions.*.option_c' => ['nullable', 'string', 'max:500'],
            'new_questions.*.option_d' => ['nullable', 'string', 'max:500'],
            'new_questions.*.correct_option' => ['nullable', 'string', 'max:1000'],
            'new_questions.*.correct_options' => ['nullable', 'array', 'max:8'],
            'new_questions.*.correct_options.*' => ['string', 'max:10'],
            'new_questions.*.expected_number' => ['nullable', 'numeric'],
            'new_questions.*.numeric_tolerance' => ['nullable', 'numeric', 'min:0'],
            'new_questions.*.numeric_unit' => ['nullable', 'string', 'max:40'],
            'new_questions.*.accepted_answers' => ['nullable', 'string', 'max:2000'],
            'new_questions.*.case_sensitive' => ['nullable', 'boolean'],
            'new_questions.*.ordering_items' => ['nullable', 'array', 'max:8'],
            'new_questions.*.ordering_items.*' => ['nullable', 'string', 'max:400'],
            'new_questions.*.matching_pairs' => ['nullable', 'array', 'max:8'],
            'new_questions.*.matching_pairs.*.left' => ['nullable', 'string', 'max:400'],
            'new_questions.*.matching_pairs.*.right' => ['nullable', 'string', 'max:400'],
            'new_questions.*.essay_rubric' => ['nullable', 'string', 'max:3000'],
            'new_questions.*.essay_max_points' => ['nullable', 'numeric', 'min:1', 'max:100'],
            'new_questions.*.essay_pass_threshold' => ['nullable', 'integer', 'min:1', 'max:100'],
            'new_questions.*.essay_sample_answer' => ['nullable', 'string', 'max:3000'],
            'new_questions.*.explanation' => ['nullable', 'string', 'max:2000'],
            'new_questions.*.hint' => ['nullable', 'string', 'max:1000'],
            'new_questions.*.difficulty' => ['required', 'numeric', 'min:-3.0', 'max:3.0'],
            'new_questions.*.discrimination' => ['required', 'numeric', 'min:0.3', 'max:2.5'],
            'new_questions.*.guessing' => ['required', 'numeric', 'min:0.0', 'max:0.5'],
            'new_questions.*.is_active' => ['nullable', 'boolean'],
            'new_questions.*.is_shared' => ['nullable', 'boolean'],
        ]);

        $bankIds = collect($extra['bank_question_ids'] ?? [])->unique()->values();
        $bankQuestions = collect();

        if ($bankIds->isNotEmpty()) {
            $bankQuery = Question::query()->whereIn('id', $bankIds);
            if (! $user->isAdmin()) {
                $scopedExamIds = $this->scopedExamIdsFor($user);
                $bankQuery->where(function ($q) use ($scopedExamIds): void {
                    if (! empty($scopedExamIds)) {
                        $q->whereIn('exam_id', $scopedExamIds)->orWhere(fn ($sq) => $sq->approvedShared());
                    } else {
                        $q->approvedShared();
                    }
                });
            }
            $bankQuestions = $bankQuery->get();
        }

        $newQuestions = $extra['new_questions'] ?? [];

        $baseSlug = Str::slug($validated['title']);
        $slug = ($baseSlug !== '' ? $baseSlug : 'exam').'-'.Str::lower(Str::random(5));

        $exam = DB::transaction(function () use ($validated, $slug, $user, $bankQuestions, $newQuestions): Exam {
            $created = Exam::create($this->buildExamAttributes($validated, [
                'slug' => $slug,
                'creator_id' => $user->id,
            ]));

            foreach ($bankQuestions as $sourceQuestion) {
                $created->questions()->create([
                    'topic_id' => $sourceQuestion->topic_id ?? $created->topic_id,
                    'question_type' => $sourceQuestion->question_type ?? 'mcq',
                    'stem' => $sourceQuestion->stem,
                    'code_snippet' => $sourceQuestion->code_snippet,
                    'image_path' => $sourceQuestion->image_path,
                    'audio_path' => $sourceQuestion->audio_path,
                    'options' => $sourceQuestion->options,
                    'answer_config' => $sourceQuestion->answer_config,
                    'correct_option' => $sourceQuestion->correct_option,
                    'explanation' => $sourceQuestion->explanation,
                    'hint' => $sourceQuestion->hint,
                    'difficulty' => $sourceQuestion->difficulty,
                    'discrimination' => $sourceQuestion->discrimination,
                    'guessing' => $created->adaptive_mode === 'irt_2pl' ? 0.0 : $sourceQuestion->guessing,
                    'exposure_count' => 0,
                    'is_active' => $sourceQuestion->is_active,
                ]);
            }

            foreach ($newQuestions as $item) {
                $attributes = $this->buildQuestionPayloadFromInput($item, $created->topic_id);
                if ($created->adaptive_mode === 'irt_2pl') {
                    $attributes['guessing'] = 0.0;
                }
                $attributes['exposure_count'] = 0;
                $isShared = (bool) ($item['is_shared'] ?? false);
                $attributes['is_shared'] = $isShared;
                $attributes['shared_status'] = $isShared ? ($user->isAdmin() ? 'approved' : 'pending') : 'none';
                if ($isShared && $user->isAdmin()) {
                    $attributes['shared_reviewed_by'] = $user->id;
                    $attributes['shared_reviewed_at'] = now();
                }
                $created->questions()->create($attributes);
            }

            return $created;
        });

        $totalQuestions = $bankQuestions->count() + count($newQuestions);
        $message = $totalQuestions > 0
            ? "Adaptive exam created with {$totalQuestions} calibrated question(s)."
            : 'Adaptive exam created. Add calibrated questions below.';

        return redirect()->route('studio.exams.show', $exam)->with('success', $message);
    }

    public function duplicateExam(Request $request, Exam $exam): RedirectResponse
    {
        $this->authorizeExamOwner($request->user(), $exam);

        $copy = DB::transaction(function () use ($exam, $request): Exam {
            $newTitle = Str::limit($exam->title, 150, '').' (Copy)';
            $newExam = Exam::create([
                'topic_id' => $exam->topic_id,
                'creator_id' => $request->user()->id,
                'title' => $newTitle,
                'slug' => Str::slug($exam->title).'-'.Str::lower(Str::random(5)),
                'description' => $exam->description,
                'status' => 'draft',
                'visibility' => $exam->visibility ?? Exam::VISIBILITY_PUBLIC,
                'adaptive_mode' => $exam->adaptive_mode,
                'selection_strategy' => $exam->selection_strategy ?? Exam::SELECTION_DETERMINISTIC,
                'randomesque_k' => (int) ($exam->randomesque_k ?? 3),
                'content_blueprint' => $exam->content_blueprint,
                'min_questions' => $exam->min_questions,
                'max_questions' => $exam->max_questions,
                'target_se' => $exam->target_se,
                'initial_theta' => $exam->initial_theta,
                'passing_theta' => $exam->passing_theta,
                'time_limit_minutes' => $exam->time_limit_minutes,
                'show_feedback_immediately' => $exam->show_feedback_immediately,
                'practice_enabled' => (bool) $exam->practice_enabled,
                'shuffle_options' => $exam->shuffle_options,
                'proctoring_enabled' => $exam->proctoring_enabled,
                'require_fullscreen' => $exam->require_fullscreen,
                'max_violations' => $exam->max_violations,
                'require_webcam' => $exam->require_webcam,
                'webcam_interval_seconds' => $exam->webcam_interval_seconds,
                'access_pin' => $exam->access_pin,
                'requires_voucher' => $exam->requires_voucher,
                'access_price' => $exam->access_price,
                'access_currency' => $exam->access_currency,
                'hide_results_until_close' => $exam->hide_results_until_close,
                'auto_reminders_enabled' => $exam->auto_reminders_enabled,
            ]);

            $exam->questions()->get()->each(function (Question $question) use ($newExam): void {
                $newExam->questions()->create([
                    'topic_id' => $question->topic_id,
                    'question_type' => $question->question_type ?? 'mcq',
                    'stem' => $question->stem,
                    'code_snippet' => $question->code_snippet,
                    'image_path' => $question->image_path,
                    'audio_path' => $question->audio_path,
                    'options' => $question->options,
                    'answer_config' => $question->answer_config,
                    'correct_option' => $question->correct_option,
                    'explanation' => $question->explanation,
                    'hint' => $question->hint,
                    'difficulty' => $question->difficulty,
                    'discrimination' => $question->discrimination,
                    'guessing' => $question->guessing,
                    'exposure_count' => 0,
                    'is_active' => $question->is_active,
                ]);
            });

            return $newExam;
        });

        return redirect()->route('studio.exams.show', $copy)
            ->with('success', 'Exam duplicated as draft with all calibrated questions.');
    }

    public function showExam(Request $request, Exam $exam, AdaptiveEngineService $engine): Response
    {
        $user = $request->user();
        $this->authorizeExamOwner($user, $exam);

        $exam->load(['topic:id,name,color', 'creator:id,name,email', 'collaborators:id,name,email,role']);

        $questions = $exam->questions()
            ->with('topic:id,name,color')
            ->withCount('attemptAnswers')
            ->withCount(['attemptAnswers as correct_answers_count' => fn ($q) => $q->where('is_correct', true)])
            ->withCount(['reports as open_reports_count' => fn ($q) => $q->where('status', 'open')])
            ->orderBy('difficulty')
            ->get()
            ->map(function (Question $q): array {
                $total = (int) $q->attempt_answers_count;

                return [
                    'id' => $q->id,
                    'topic_id' => $q->topic_id,
                    'topic' => $q->topic,
                    'question_type' => $q->question_type ?? 'mcq',
                    'stem' => $q->stem,
                    'code_snippet' => $q->code_snippet,
                    'image_url' => $q->imageUrl(),
                    'audio_url' => $q->audioUrl(),
                    'options' => $q->options,
                    'answer_config' => $q->answer_config,
                    'correct_option' => $q->correct_option,
                    'correct_display' => $q->formatCorrectDisplay(),
                    'explanation' => $q->explanation,
                    'hint' => $q->hint,
                    'difficulty' => $q->difficulty,
                    'difficulty_label' => $q->difficultyLabel(),
                    'discrimination' => $q->discrimination,
                    'guessing' => $q->guessing,
                    'exposure_count' => $q->exposure_count,
                    'is_active' => $q->is_active,
                    'is_shared' => (bool) $q->is_shared,
                    'shared_status' => $q->shared_status ?? 'none',
                    'shared_rejection_reason' => $q->shared_rejection_reason,
                    'responses_count' => $total,
                    'open_reports_count' => (int) $q->open_reports_count,
                    'empirical_p' => $total > 0 ? round(($q->correct_answers_count / $total) * 100, 1) : null,
                ];
            });

        $allExamAttempts = ExamAttempt::query()
            ->with(['user:id,name,email,avatar_path,role', 'answers:id,attempt_id,response_time_seconds,item_difficulty,step_number,question_id', 'answers.question:id,stem'])
            ->withCount('proctorSnapshots')
            ->where('exam_id', $exam->id)
            ->where('is_practice', false)
            ->orderByDesc('id')
            ->get();

        $recentAttempts = $allExamAttempts
            ->take(50)
            ->map(function (ExamAttempt $a) use ($engine): array {
                $rapid = $engine->computeAttemptRapidGuessing($a);
                $risk = max((int) ($a->integrity_risk_score ?? 0), $engine->computeIntegrityRiskScore($a, $rapid['count']));

                return [
                    'id' => $a->id,
                    'candidate' => $a->user,
                    'status' => $a->status,
                    'current_theta' => $a->current_theta,
                    'current_se' => $a->current_se,
                    'final_score' => $a->final_score,
                    'passed' => $a->passed,
                    'proficiency_band' => $engine->proficiencyBand((float) $a->current_theta),
                    'questions_answered' => $a->questions_answered,
                    'correct_count' => $a->correct_count,
                    'termination_reason' => $a->termination_reason,
                    'violations_count' => (int) $a->violations_count,
                    'device_mismatch_count' => (int) ($a->device_mismatch_count ?? 0),
                    'integrity_risk_score' => $risk,
                    'rapid_guess_count' => $rapid['count'],
                    'snapshots_count' => (int) $a->proctor_snapshots_count,
                    'instructor_feedback' => $a->instructor_feedback,
                    'instructor_feedback_at' => $a->instructor_feedback_at?->toIso8601String(),
                    'completed_at' => $a->completed_at?->toIso8601String(),
                ];
            });

        $user = $request->user();
        $scopedExamsQuery = Exam::query()->managedBy($user);
        $studentsCountQuery = User::query()->where('role', 'student');
        if (! $user->isAdmin()) {
            $studentsCountQuery->where(function ($q) use ($user): void {
                $q->where('created_by_teacher_id', $user->id)
                    ->orWhereHas('groups', fn ($gq) => $gq->managedBy($user));
            });
        }
        $scopedExamIds = $scopedExamsQuery->pluck('id');

        $attemptsByUserId = $allExamAttempts->groupBy('user_id');
        $attemptingUserIds = $attemptsByUserId->keys()->all();

        $assignmentsByGroupId = $exam->assignments()
            ->get()
            ->keyBy('group_id');

        $groupsQuery = Group::query()
            ->managedBy($user)
            ->with([
                'teacher:id,name',
                'members:id,name,email,role,avatar_path',
            ])
            ->where(function ($q) use ($assignmentsByGroupId, $attemptingUserIds): void {
                $assignedIds = $assignmentsByGroupId->keys()->all();
                if (! empty($assignedIds)) {
                    $q->whereIn('id', $assignedIds);
                }
                if (! empty($attemptingUserIds)) {
                    $q->orWhereHas('members', fn ($mq) => $mq->whereIn('users.id', $attemptingUserIds));
                }
                if (empty($assignedIds) && empty($attemptingUserIds)) {
                    $q->whereRaw('1 = 0');
                }
            })
            ->orderBy('name');

        $relevantGroups = $groupsQuery->get();
        $coveredStudentIds = [];

        $mapStudentResult = function (User $student) use ($attemptsByUserId): array {
            /** @var Collection<int, ExamAttempt> $studentAttempts */
            $studentAttempts = $attemptsByUserId->get($student->id, collect());
            $latest = $studentAttempts->first();
            $completed = $studentAttempts->where('status', '!=', 'in_progress');

            return [
                'student_id' => $student->id,
                'name' => $student->name,
                'email' => $student->email,
                'avatar_url' => $student->avatarUrl(),
                'attempts_count' => $studentAttempts->count(),
                'latest_attempt_id' => $latest?->id,
                'status' => $latest?->status ?? 'not_started',
                'passed' => $latest?->passed,
                'final_score' => $latest?->final_score,
                'best_score' => $completed->isNotEmpty() ? round((float) $completed->max('final_score'), 1) : null,
                'current_theta' => $latest?->current_theta,
                'current_se' => $latest?->current_se,
                'questions_answered' => $latest?->questions_answered,
                'correct_count' => $latest?->correct_count,
                'completed_at' => $latest?->completed_at?->toIso8601String(),
            ];
        };

        $groupResults = $relevantGroups->map(function (Group $g) use ($assignmentsByGroupId, $mapStudentResult, &$coveredStudentIds): array {
            /** @var ExamAssignment|null $assignment */
            $assignment = $assignmentsByGroupId->get($g->id);
            $groupStudents = $g->members->where('role', 'student')->values();

            foreach ($groupStudents as $gs) {
                $coveredStudentIds[$gs->id] = true;
            }

            $studentResults = $groupStudents->map($mapStudentResult)->values();
            $completedStudents = $studentResults->filter(
                fn (array $sr): bool => ! in_array($sr['status'], ['not_started', 'in_progress'], true)
            );
            $completedScores = $completedStudents->pluck('final_score')->filter(fn ($v): bool => $v !== null);
            $completedThetas = $completedStudents->pluck('current_theta')->filter(fn ($v): bool => $v !== null);
            $completedCount = $completedStudents->count();
            $passedCount = $completedStudents->where('passed', true)->count();

            return [
                'id' => $g->id,
                'name' => $g->name,
                'code' => $g->code,
                'color' => $g->color,
                'teacher_name' => $g->teacher?->name,
                'is_ungrouped' => false,
                'is_assigned' => $assignment !== null,
                'assignment_id' => $assignment?->id,
                'due_at' => $assignment?->due_at?->toIso8601String(),
                'notes' => $assignment?->notes,
                'completed_students' => $completedCount,
                'passed_students' => $passedCount,
                'total_students' => $studentResults->count(),
                'pass_rate' => $completedCount > 0 ? round(($passedCount / $completedCount) * 100, 1) : null,
                'avg_score' => $completedScores->isNotEmpty() ? round((float) $completedScores->avg(), 1) : null,
                'avg_theta' => $completedThetas->isNotEmpty() ? round((float) $completedThetas->avg(), 2) : null,
                'student_results' => $studentResults,
            ];
        });

        $ungroupedStudents = $allExamAttempts
            ->pluck('user')
            ->filter(fn (?User $u): bool => $u !== null && ! isset($coveredStudentIds[$u->id]))
            ->unique('id')
            ->values();

        if ($ungroupedStudents->isNotEmpty()) {
            $ungroupedResults = $ungroupedStudents->map($mapStudentResult)->values();
            $completedUngrouped = $ungroupedResults->filter(
                fn (array $sr): bool => ! in_array($sr['status'], ['not_started', 'in_progress'], true)
            );
            $ungroupedScores = $completedUngrouped->pluck('final_score')->filter(fn ($v): bool => $v !== null);
            $ungroupedThetas = $completedUngrouped->pluck('current_theta')->filter(fn ($v): bool => $v !== null);
            $completedUngroupedCount = $completedUngrouped->count();
            $passedUngroupedCount = $completedUngrouped->where('passed', true)->count();

            $groupResults->push([
                'id' => 'ungrouped',
                'name' => null,
                'code' => null,
                'color' => '#64748b',
                'teacher_name' => null,
                'is_ungrouped' => true,
                'is_assigned' => false,
                'due_at' => null,
                'notes' => null,
                'completed_students' => $completedUngroupedCount,
                'passed_students' => $passedUngroupedCount,
                'total_students' => $ungroupedResults->count(),
                'pass_rate' => $completedUngroupedCount > 0 ? round(($passedUngroupedCount / $completedUngroupedCount) * 100, 1) : null,
                'avg_score' => $ungroupedScores->isNotEmpty() ? round((float) $ungroupedScores->avg(), 1) : null,
                'avg_theta' => $ungroupedThetas->isNotEmpty() ? round((float) $ungroupedThetas->avg(), 2) : null,
                'student_results' => $ungroupedResults,
            ]);
        }

        $completedExamAttempts = $allExamAttempts->where('status', '!=', 'in_progress');
        $passedExamAttempts = $completedExamAttempts->where('passed', true)->count();

        $examStats = [
            'questions_count' => $questions->count(),
            'active_questions_count' => $questions->where('is_active', true)->count(),
            'total_attempts' => $allExamAttempts->count(),
            'completed_attempts' => $completedExamAttempts->count(),
            'passed_attempts' => $passedExamAttempts,
            'pass_rate' => $completedExamAttempts->isNotEmpty()
                ? round(($passedExamAttempts / $completedExamAttempts->count()) * 100, 1)
                : null,
            'avg_score' => $completedExamAttempts->isNotEmpty()
                ? round((float) $completedExamAttempts->avg('final_score'), 1)
                : null,
            'avg_theta' => $completedExamAttempts->isNotEmpty()
                ? round((float) $completedExamAttempts->avg('current_theta'), 2)
                : null,
            'groups_count' => $groupResults->where('is_ungrouped', false)->count(),
        ];

        $otherScopedExamIds = $scopedExamIds->reject(fn ($id): bool => (int) $id === (int) $exam->id)->values();
        $bankQuestions = Question::query()
            ->where('exam_id', '!=', $exam->id)
            ->where(function ($q) use ($otherScopedExamIds, $user): void {
                if ($user->isAdmin()) {
                    return;
                }
                if ($otherScopedExamIds->isNotEmpty()) {
                    $q->whereIn('exam_id', $otherScopedExamIds)->orWhere(fn ($sq) => $sq->approvedShared());
                } else {
                    $q->approvedShared();
                }
            })
            ->with(['exam:id,title', 'topic:id,name,color'])
            ->orderByDesc('id')
            ->get()
            ->map(fn (Question $q): array => [
                'id' => $q->id,
                'exam_id' => $q->exam_id,
                'exam' => $q->exam,
                'topic_id' => $q->topic_id,
                'topic' => $q->topic,
                'question_type' => $q->question_type ?? 'mcq',
                'stem' => $q->stem,
                'code_snippet' => $q->code_snippet,
                'image_url' => $q->imageUrl(),
                'audio_url' => $q->audioUrl(),
                'answer_config' => $q->answer_config,
                'is_shared' => (bool) $q->is_shared,
                'shared_status' => $q->shared_status ?? 'none',
                'difficulty' => $q->difficulty,
                'difficulty_label' => $q->difficultyLabel(),
                'discrimination' => $q->discrimination,
                'guessing' => $q->guessing,
            ]);

        $collaboratorIds = $exam->collaborators->pluck('id')->all();
        $availableTeachers = User::query()
            ->whereIn('role', ['instructor', 'teacher', 'admin'])
            ->where('is_active', true)
            ->where('id', '!=', $exam->creator_id)
            ->when(! empty($collaboratorIds), fn ($q) => $q->whereNotIn('id', $collaboratorIds))
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'role']);

        $sidebarCounts = $this->buildSidebarCounts($user, $scopedExamIds->all());

        $tifProfile = $engine->computeTestInformationProfile($exam);

        $accommodations = $exam->accommodations()
            ->with(['student:id,name,email,avatar_path', 'grantedBy:id,name'])
            ->orderByDesc('id')
            ->get()
            ->map(fn (ExamStudentAccommodation $acc): array => [
                'id' => $acc->id,
                'exam_id' => $acc->exam_id,
                'user_id' => $acc->user_id,
                'student' => $acc->student ? [
                    'id' => $acc->student->id,
                    'name' => $acc->student->name,
                    'email' => $acc->student->email,
                    'avatar_url' => $acc->student->avatarUrl(),
                ] : null,
                'granted_by_name' => $acc->grantedBy?->name,
                'time_multiplier' => $acc->time_multiplier,
                'extra_minutes' => $acc->extra_minutes,
                'extra_attempts' => $acc->extra_attempts,
                'custom_closes_at' => $acc->custom_closes_at?->toIso8601String(),
                'effective_time_limit_minutes' => $acc->effectiveTimeLimitMinutes((int) $exam->time_limit_minutes),
                'notes' => $acc->notes,
            ]);

        $availableStudentsQuery = User::query()
            ->where('role', 'student')
            ->where('is_active', true)
            ->orderBy('name');

        if (! $user->isAdmin()) {
            $availableStudentsQuery->where(function ($q) use ($user, $scopedExamIds): void {
                $q->where('created_by_teacher_id', $user->id)
                    ->orWhereHas('groups', fn ($gq) => $gq->managedBy($user))
                    ->orWhereHas('attempts', fn ($aq) => $aq->whereIn('exam_id', $scopedExamIds));
            });
        }

        $availableStudents = $availableStudentsQuery->get(['id', 'name', 'email']);
        $exam->loadMissing('creator.branding');

        return Inertia::render('Studio/ExamDetail', [
            'teacherBranding' => $exam->creator?->branding?->toFrontendPayload() ?? $user->branding?->toFrontendPayload(),
            'exam' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'slug' => $exam->slug,
                'description' => $exam->description,
                'topic_id' => $exam->topic_id,
                'topic' => $exam->topic,
                'creator' => $exam->creator,
                'is_primary_owner' => $user->isAdmin() || $exam->creator_id === $user->id,
                'status' => $exam->status,
                'visibility' => $exam->visibility ?? Exam::VISIBILITY_PUBLIC,
                'adaptive_mode' => $exam->adaptive_mode,
                'selection_strategy' => $exam->selection_strategy ?? Exam::SELECTION_DETERMINISTIC,
                'randomesque_k' => (int) ($exam->randomesque_k ?? 3),
                'content_blueprint' => $exam->content_blueprint ?? [],
                'min_questions' => $exam->min_questions,
                'max_questions' => $exam->max_questions,
                'target_se' => $exam->target_se,
                'initial_theta' => $exam->initial_theta,
                'passing_theta' => $exam->passing_theta,
                'time_limit_minutes' => $exam->time_limit_minutes,
                'show_feedback_immediately' => $exam->show_feedback_immediately,
                'practice_enabled' => (bool) $exam->practice_enabled,
                'take_url' => route('exams.take', $exam),
                'starts_at' => $exam->starts_at?->toIso8601String(),
                'closes_at' => $exam->closes_at?->toIso8601String(),
                'max_attempts' => $exam->max_attempts,
                'shuffle_options' => (bool) $exam->shuffle_options,
                'proctoring_enabled' => (bool) $exam->proctoring_enabled,
                'require_fullscreen' => (bool) $exam->require_fullscreen,
                'max_violations' => $exam->max_violations,
                'require_webcam' => (bool) $exam->require_webcam,
                'webcam_interval_seconds' => (int) ($exam->webcam_interval_seconds ?? 60),
                'access_pin' => $exam->access_pin,
                'requires_voucher' => (bool) $exam->requires_voucher,
                'access_price' => $exam->access_price,
                'access_currency' => $exam->access_currency ?? 'USD',
                'hide_results_until_close' => (bool) $exam->hide_results_until_close,
                'auto_reminders_enabled' => (bool) ($exam->auto_reminders_enabled ?? true),
            ],
            'vouchers' => $exam->vouchers()
                ->with('redeemedBy:id,name,email')
                ->orderByDesc('id')
                ->limit(100)
                ->get()
                ->map(fn (ExamVoucher $v): array => [
                    'id' => $v->id,
                    'code' => $v->code,
                    'label' => $v->label,
                    'max_uses' => $v->max_uses,
                    'uses_count' => $v->uses_count,
                    'price' => $v->price,
                    'currency' => $v->currency,
                    'is_active' => (bool) $v->is_active,
                    'is_redeemable' => $v->isRedeemable(),
                    'expires_at' => $v->expires_at?->toIso8601String(),
                    'redeemed_at' => $v->redeemed_at?->toIso8601String(),
                    'redeemed_by' => $v->redeemedBy,
                ])
                ->values(),
            'collaborators' => $exam->collaborators->map(fn (User $c): array => [
                'id' => $c->id,
                'name' => $c->name,
                'email' => $c->email,
                'role' => $c->pivot?->role ?? 'editor',
            ])->values(),
            'availableTeachers' => $availableTeachers->values(),
            'accommodations' => $accommodations->values(),
            'availableStudents' => $availableStudents->values(),
            'tifProfile' => $tifProfile,
            'examStats' => $examStats,
            'groupResults' => $groupResults->values(),
            'questions' => $questions,
            'bankQuestions' => $bankQuestions->values(),
            'recentAttempts' => $recentAttempts->values(),
            'topics' => Topic::query()->orderBy('name')->get(['id', 'name', 'color']),
            'sidebarCounts' => $sidebarCounts,
        ]);
    }

    public function updateExam(Request $request, Exam $exam): RedirectResponse
    {
        $this->authorizeExamOwner($request->user(), $exam);

        $validated = $this->validateExam($request);
        $this->enforceExamProRules($request->user(), $validated);

        $exam->update($this->buildExamAttributes($validated));

        return back()->with('success', 'Exam configuration updated.');
    }

    public function updateExamStatus(Request $request, Exam $exam): RedirectResponse
    {
        $this->authorizeExamOwner($request->user(), $exam);

        $validated = $request->validate([
            'status' => ['required', Rule::in(['draft', 'published', 'archived'])],
        ]);

        $oldStatus = $exam->status;
        $exam->update(['status' => $validated['status']]);

        AuditLogger::record(
            $request->user(),
            'exam.status_changed',
            $exam,
            $exam->title,
            ['status_before' => $oldStatus, 'status_after' => $validated['status']],
            $request
        );

        return back()->with('success', 'Exam status updated.');
    }

    public function previewExam(Request $request, Exam $exam, AdaptiveEngineService $engine): Response
    {
        $this->authorizeExamOwner($request->user(), $exam);

        $exam->load('topic:id,name,color');
        $historyInput = $request->input('history', []);
        if (! is_array($historyInput)) {
            $historyInput = [];
        }

        $simulation = $engine->simulatePreview($exam, $historyInput);

        return Inertia::render('Studio/ExamPreview', [
            'exam' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'adaptive_mode' => $exam->adaptive_mode,
                'min_questions' => $exam->min_questions,
                'max_questions' => $exam->max_questions,
                'target_se' => $exam->target_se,
                'initial_theta' => $exam->initial_theta,
                'passing_theta' => $exam->passing_theta,
                'show_feedback_immediately' => $exam->show_feedback_immediately,
                'topic' => $exam->topic,
            ],
            'simulation' => $simulation,
            'submittedHistory' => array_values(array_filter(array_map(fn ($item): ?array => is_array($item) ? [
                'question_id' => (int) ($item['question_id'] ?? 0),
                'selected_option' => (string) ($item['selected_option'] ?? ''),
            ] : null, $historyInput))),
            'sidebarCounts' => $this->buildSidebarCounts($request->user(), $this->scopedExamIdsFor($request->user())),
        ]);
    }

    public function calibrateQuestion(Request $request, Exam $exam, Question $question): RedirectResponse
    {
        $this->authorizeExamOwner($request->user(), $exam);
        abort_unless($question->exam_id === $exam->id, 404);

        $validated = $request->validate([
            'difficulty' => ['required', 'numeric', 'min:-3.0', 'max:3.0'],
            'discrimination' => ['nullable', 'numeric', 'min:0.3', 'max:2.5'],
        ]);

        $question->update([
            'difficulty' => round((float) $validated['difficulty'], 2),
            'discrimination' => isset($validated['discrimination'])
                ? round((float) $validated['discrimination'], 2)
                : $question->discrimination,
        ]);

        return back()->with('success', "Calibrated item #{$question->id} difficulty to b = {$question->difficulty}.");
    }

    public function bulkCalibrateQuestions(Request $request, AdaptiveEngineService $engine): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);

        $scopedExamIds = $this->scopedExamIdsFor($user);
        if (empty($scopedExamIds)) {
            return back()->with('info', 'No managed exams found to calibrate.');
        }

        $questions = Question::query()
            ->whereIn('exam_id', $scopedExamIds)
            ->with('exam:id,adaptive_mode')
            ->withCount(['attemptAnswers' => fn ($q) => $q->where('grading_status', '!=', 'pending')])
            ->withCount(['attemptAnswers as correct_answers_count' => fn ($q) => $q->where('grading_status', '!=', 'pending')->where('is_correct', true)])
            ->get();

        $updatedIds = [];

        DB::transaction(function () use ($questions, $engine, &$updatedIds): void {
            foreach ($questions as $q) {
                $total = (int) $q->attempt_answers_count;
                if ($total < 5) {
                    continue;
                }

                $empiricalP = round(($q->correct_answers_count / $total) * 100, 1);
                $mode = $q->exam?->adaptive_mode ?? 'irt_3pl';
                $a = (float) $q->discrimination;
                $b = (float) $q->difficulty;
                $c = $mode === 'irt_2pl' ? 0.0 : (float) $q->guessing;
                $expectedP = round(($c + (1.0 - $c) / (1.0 + exp($a * $b))) * 100, 1);

                if (abs($empiricalP - $expectedP) < 30.0) {
                    continue;
                }

                $suggested = $engine->suggestDifficulty($q, $empiricalP, $mode);
                $q->update(['difficulty' => $suggested]);
                $updatedIds[] = $q->id;
            }
        });

        $count = count($updatedIds);
        if ($count === 0) {
            return back()->with('info', 'All items with sufficient empirical data are already well-calibrated.');
        }

        AuditLogger::record(
            $user,
            'questions.bulk_calibrated',
            null,
            "Bulk calibrated {$count} miscalibrated item(s)",
            ['question_ids' => $updatedIds],
            $request
        );

        return back()->with('success', "Auto-calibrated {$count} miscalibrated question(s) using empirical IRT difficulty estimates.");
    }

    public function aiSuggestEssayGrade(
        Request $request,
        AttemptAnswer $answer,
        AiQuestionGeneratorService $ai
    ): JsonResponse {
        $answer->loadMissing(['attempt.exam', 'question']);
        abort_unless($answer->attempt?->exam !== null && $answer->question !== null, 404);
        $this->authorizeExamOwner($request->user(), $answer->attempt->exam);

        if (! $answer->question->isManualGraded()) {
            return response()->json(['ok' => false, 'message' => 'This item is automatically graded.'], 422);
        }

        $language = in_array($request->input('language'), ['en', 'ar', 'auto'], true)
            ? (string) $request->input('language')
            : 'auto';

        try {
            $suggestion = $ai->suggestEssayGrade(
                $answer->question,
                (string) $answer->selected_option,
                $language,
                $request->user()
            );
        } catch (AiGovernanceException $e) {
            return response()->json([
                'ok' => false,
                'message' => $e->getMessage(),
                'reason' => $e->reason,
            ], $e->statusCode);
        }

        return response()->json([
            'ok' => true,
            ...$suggestion,
        ]);
    }

    public function gradeEssayAnswer(
        Request $request,
        AttemptAnswer $answer,
        AdaptiveEngineService $engine
    ): RedirectResponse {
        $answer->loadMissing(['attempt.exam', 'question']);
        abort_unless($answer->attempt?->exam !== null && $answer->question !== null, 404);
        $user = $request->user();
        $this->authorizeExamOwner($user, $answer->attempt->exam);

        abort_unless($answer->question->isManualGraded(), 422, 'Only manual essay items can be graded here.');

        $maxPoints = $answer->max_points !== null && (float) $answer->max_points > 0
            ? (float) $answer->max_points
            : $answer->question->essayMaxPoints();

        $validated = $request->validate([
            'awarded_points' => ['required', 'numeric', 'min:0', "max:{$maxPoints}"],
            'grader_feedback' => ['nullable', 'string', 'max:3000'],
        ]);

        $awarded = round((float) $validated['awarded_points'], 2);
        $thresholdPercent = $answer->question->essayPassThresholdPercent();
        $pct = ($awarded / max(1.0, $maxPoints)) * 100.0;
        $isCorrect = $pct >= $thresholdPercent;
        $feedback = trim((string) ($validated['grader_feedback'] ?? ''));

        $answer->update([
            'awarded_points' => $awarded,
            'max_points' => $maxPoints,
            'is_correct' => $isCorrect,
            'grading_status' => 'graded',
            'grader_feedback' => $feedback !== '' ? $feedback : null,
            'graded_by' => $user->id,
            'graded_at' => now(),
        ]);

        $updatedAttempt = $engine->recalculateAfterGrading($answer->attempt);
        $exam = $answer->attempt->exam;

        if ($updatedAttempt->user_id && $exam) {
            UserNotification::notifyUser(
                userId: $updatedAttempt->user_id,
                type: 'essay_graded',
                titleEn: "Essay Graded: {$exam->title}",
                titleAr: "تم تصحيح سؤالك المقالي: {$exam->title}",
                bodyEn: "You received {$awarded}/{$maxPoints} pts. Updated score: {$updatedAttempt->final_score}%.",
                bodyAr: "حصلت على {$awarded} من {$maxPoints} درجة. نتيجتك المحدّثة: {$updatedAttempt->final_score}%.",
                actionUrl: "/attempts/{$updatedAttempt->id}/results",
                metadata: [
                    'attempt_id' => $updatedAttempt->id,
                    'answer_id' => $answer->id,
                    'exam_id' => $exam->id,
                ],
            );
        }

        AuditLogger::record(
            $user,
            'attempt_answer.essay_graded',
            $answer,
            "{$exam->title} (Answer #{$answer->id})",
            ['awarded_points' => $awarded, 'max_points' => $maxPoints, 'is_correct' => $isCorrect],
            $request
        );

        return back()->with('success', "Saved essay grade ({$awarded}/{$maxPoints}) and updated candidate IRT ability.");
    }

    public function storeExamAccommodation(Request $request, Exam $exam): RedirectResponse
    {
        $user = $request->user();
        $this->authorizeExamOwner($user, $exam);

        $validated = $request->validate([
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'email' => ['nullable', 'email'],
            'time_multiplier' => ['required', 'numeric', 'min:1', 'max:4'],
            'extra_minutes' => ['required', 'integer', 'min:0', 'max:240'],
            'extra_attempts' => ['required', 'integer', 'min:0', 'max:20'],
            'custom_closes_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $student = null;
        if (! empty($validated['user_id'])) {
            $student = User::query()->where('role', 'student')->find($validated['user_id']);
        } elseif (! empty($validated['email'])) {
            $student = User::query()->where('role', 'student')->where('email', trim($validated['email']))->first();
        }

        if (! $student) {
            return back()->with('error', 'Select a valid student account for this accommodation.');
        }

        $notes = trim((string) ($validated['notes'] ?? ''));

        $accommodation = ExamStudentAccommodation::updateOrCreate(
            ['exam_id' => $exam->id, 'user_id' => $student->id],
            [
                'granted_by' => $user->id,
                'time_multiplier' => round((float) $validated['time_multiplier'], 2),
                'extra_minutes' => (int) $validated['extra_minutes'],
                'extra_attempts' => (int) $validated['extra_attempts'],
                'custom_closes_at' => $validated['custom_closes_at'] ?? null,
                'notes' => $notes !== '' ? $notes : null,
            ]
        );

        UserNotification::notifyUser(
            userId: $student->id,
            type: 'exam_accommodation',
            titleEn: "Special Accommodation Granted: {$exam->title}",
            titleAr: "تم منح تسهيل خاص لاختبار: {$exam->title}",
            bodyEn: "Time: {$accommodation->effectiveTimeLimitMinutes((int) $exam->time_limit_minutes)} min"
                .($accommodation->extra_attempts > 0 ? " • +{$accommodation->extra_attempts} extra attempt(s)" : '')
                .($accommodation->custom_closes_at ? ' • Extended deadline: '.$accommodation->custom_closes_at->format('M j, H:i') : ''),
            bodyAr: "المدة المتاحة: {$accommodation->effectiveTimeLimitMinutes((int) $exam->time_limit_minutes)} دقيقة"
                .($accommodation->extra_attempts > 0 ? " • +{$accommodation->extra_attempts} محاولة إضافية" : '')
                .($accommodation->custom_closes_at ? ' • موعد إغلاق ممتد: '.$accommodation->custom_closes_at->format('M j, H:i') : ''),
            actionUrl: "/exams/{$exam->id}/take",
            metadata: ['exam_id' => $exam->id, 'accommodation_id' => $accommodation->id],
        );

        AuditLogger::record(
            $user,
            'exam.accommodation_saved',
            $exam,
            "{$exam->title} -> {$student->email}",
            [
                'student_id' => $student->id,
                'time_multiplier' => $accommodation->time_multiplier,
                'extra_minutes' => $accommodation->extra_minutes,
                'extra_attempts' => $accommodation->extra_attempts,
            ],
            $request
        );

        return back()->with('success', "Saved special accommodation for {$student->name}.");
    }

    public function destroyExamAccommodation(Request $request, Exam $exam, ExamStudentAccommodation $accommodation): RedirectResponse
    {
        $user = $request->user();
        $this->authorizeExamOwner($user, $exam);
        abort_unless($accommodation->exam_id === $exam->id, 404);

        $studentId = $accommodation->user_id;
        $accommodation->delete();

        AuditLogger::record(
            $user,
            'exam.accommodation_removed',
            $exam,
            "{$exam->title} (Student #{$studentId})",
            ['student_id' => $studentId],
            $request
        );

        return back()->with('success', 'Student accommodation removed.');
    }

    public function printableExam(Request $request, Exam $exam): Response
    {
        $this->authorizeExamOwner($request->user(), $exam);
        $exam->load(['topic:id,name,color', 'creator:id,name', 'creator.branding']);

        $questions = $exam->questions()
            ->with('topic:id,name,color')
            ->where('is_active', true)
            ->orderBy('difficulty')
            ->orderBy('id')
            ->get()
            ->map(fn (Question $q, int $index): array => [
                'number' => $index + 1,
                'id' => $q->id,
                'question_type' => $q->question_type ?? 'mcq',
                'stem' => $q->stem,
                'code_snippet' => $q->code_snippet,
                'image_url' => $q->imageUrl(),
                'options' => $q->options ?? [],
                'answer_config' => $q->answer_config,
                'correct_option' => $q->correct_option,
                'correct_display' => $q->formatCorrectDisplay(),
                'explanation' => $q->explanation,
                'difficulty' => $q->difficulty,
                'difficulty_label' => $q->difficultyLabel(),
                'discrimination' => $q->discrimination,
                'topic' => $q->topic,
            ]);

        return Inertia::render('Studio/ExamPrintable', [
            'exam' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'description' => $exam->description,
                'adaptive_mode' => $exam->adaptive_mode,
                'selection_strategy' => $exam->selection_strategy ?? Exam::SELECTION_DETERMINISTIC,
                'min_questions' => $exam->min_questions,
                'max_questions' => $exam->max_questions,
                'time_limit_minutes' => $exam->time_limit_minutes,
                'topic' => $exam->topic,
                'creator_name' => $exam->creator?->name,
            ],
            'teacherBranding' => $exam->creator?->branding?->toFrontendPayload(),
            'questions' => $questions->values(),
            'generatedAt' => now()->toIso8601String(),
        ]);
    }

    public function exportExamJson(Request $request, Exam $exam): HttpResponse
    {
        $this->authorizeExamOwner($request->user(), $exam);
        $exam->load(['topic:id,name,slug', 'questions.topic:id,name,slug']);

        $payload = [
            'schema_version' => '1.0',
            'exported_at' => now()->toIso8601String(),
            'exam' => [
                'title' => $exam->title,
                'description' => $exam->description,
                'topic' => $exam->topic?->name,
                'status' => $exam->status,
                'visibility' => $exam->visibility ?? Exam::VISIBILITY_PUBLIC,
                'adaptive_mode' => $exam->adaptive_mode,
                'selection_strategy' => $exam->selection_strategy ?? Exam::SELECTION_DETERMINISTIC,
                'randomesque_k' => (int) ($exam->randomesque_k ?? 3),
                'content_blueprint' => $exam->content_blueprint ?? [],
                'min_questions' => $exam->min_questions,
                'max_questions' => $exam->max_questions,
                'target_se' => $exam->target_se,
                'initial_theta' => $exam->initial_theta,
                'passing_theta' => $exam->passing_theta,
                'time_limit_minutes' => $exam->time_limit_minutes,
                'show_feedback_immediately' => (bool) $exam->show_feedback_immediately,
                'practice_enabled' => (bool) $exam->practice_enabled,
                'shuffle_options' => (bool) $exam->shuffle_options,
                'proctoring_enabled' => (bool) $exam->proctoring_enabled,
                'require_fullscreen' => (bool) $exam->require_fullscreen,
                'max_violations' => $exam->max_violations,
                'hide_results_until_close' => (bool) $exam->hide_results_until_close,
            ],
            'questions' => $exam->questions->map(fn (Question $q): array => [
                'question_type' => $q->question_type ?? 'mcq',
                'topic' => $q->topic?->name,
                'stem' => $q->stem,
                'code_snippet' => $q->code_snippet,
                'options' => $q->options,
                'answer_config' => $q->answer_config,
                'correct_option' => $q->correct_option,
                'explanation' => $q->explanation,
                'hint' => $q->hint,
                'difficulty' => $q->difficulty,
                'discrimination' => $q->discrimination,
                'guessing' => $q->guessing,
                'is_active' => (bool) $q->is_active,
                'is_shared' => (bool) $q->is_shared,
            ])->values()->all(),
        ];

        $filename = Str::slug($exam->title ?: 'exam').'-backup-'.now()->format('Y-m-d').'.json';

        return response(
            json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}',
            200,
            [
                'Content-Type' => 'application/json; charset=UTF-8',
                'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            ]
        );
    }

    public function extendAttempt(Request $request, ExamAttempt $attempt): RedirectResponse
    {
        $attempt->loadMissing('exam');
        abort_unless($attempt->exam !== null, 404);
        $this->authorizeExamOwner($request->user(), $attempt->exam);

        if (! $attempt->isInProgress()) {
            return back()->with('error', 'Only active in-progress sessions can be extended.');
        }

        $validated = $request->validate([
            'minutes' => ['required', 'integer', 'min:1', 'max:120'],
        ]);

        $baseTime = $attempt->expires_at && $attempt->expires_at->isFuture()
            ? $attempt->expires_at
            : now();

        $attempt->update([
            'expires_at' => $baseTime->copy()->addMinutes((int) $validated['minutes']),
        ]);

        AuditLogger::record(
            $request->user(),
            'attempt.extended',
            $attempt,
            "{$attempt->exam->title} (Session #{$attempt->id})",
            ['minutes' => (int) $validated['minutes']],
            $request
        );

        return back()->with('success', "Extended session #{$attempt->id} by {$validated['minutes']} minutes.");
    }

    public function terminateAttempt(Request $request, ExamAttempt $attempt, AdaptiveEngineService $engine): RedirectResponse
    {
        $attempt->loadMissing('exam');
        abort_unless($attempt->exam !== null, 404);
        $this->authorizeExamOwner($request->user(), $attempt->exam);

        if ($attempt->isInProgress()) {
            $engine->finalizeAttempt($attempt, 'instructor_terminated');

            AuditLogger::record(
                $request->user(),
                'attempt.terminated',
                $attempt,
                "{$attempt->exam->title} (Session #{$attempt->id})",
                ['student_id' => $attempt->user_id],
                $request
            );

            return back()->with('success', "Finalized live exam session #{$attempt->id}.");
        }

        return back()->with('info', 'This attempt is already completed.');
    }

    public function unlockAttemptSession(Request $request, ExamAttempt $attempt): RedirectResponse
    {
        $attempt->loadMissing('exam');
        abort_unless($attempt->exam !== null, 404);
        $this->authorizeExamOwner($request->user(), $attempt->exam);

        if (! $attempt->isInProgress()) {
            return back()->with('error', 'Only active in-progress sessions can be unlocked.');
        }

        $attempt->update(['active_session_token' => null]);

        AuditLogger::record(
            $request->user(),
            'attempt.session_unlocked',
            $attempt,
            "{$attempt->exam->title} (Session #{$attempt->id})",
            ['student_id' => $attempt->user_id],
            $request
        );

        return back()->with('success', "Cleared active device lock for session #{$attempt->id}. The candidate can now resume.");
    }

    public function resolveQuestionReport(Request $request, QuestionReport $report): RedirectResponse
    {
        $report->loadMissing('exam');
        abort_unless($report->exam !== null, 404);
        $this->authorizeExamOwner($request->user(), $report->exam);

        $validated = $request->validate([
            'status' => ['required', Rule::in(['open', 'resolved', 'dismissed'])],
            'resolution_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $status = $validated['status'];
        $note = trim((string) ($validated['resolution_note'] ?? ''));

        $report->update([
            'status' => $status,
            'resolution_note' => $note !== '' ? $note : null,
            'resolved_by' => $status === 'open' ? null : $request->user()->id,
            'resolved_at' => $status === 'open' ? null : now(),
        ]);

        return back()->with('success', 'Question report status updated.');
    }

    public function destroyExam(Request $request, Exam $exam): RedirectResponse
    {
        $this->authorizeExamPrimaryOwner($request->user(), $exam);

        $title = $exam->title;
        $examId = $exam->id;
        $exam->delete();

        AuditLogger::record(
            $request->user(),
            'exam.deleted',
            null,
            $title,
            ['exam_id' => $examId],
            $request
        );

        return redirect()->route('teacher.index')->with('success', 'Exam deleted.');
    }

    public function storeQuestion(Request $request, Exam $exam): RedirectResponse
    {
        $this->authorizeExamOwner($request->user(), $exam);

        $validated = $this->validateQuestion($request);

        $exam->questions()->create($validated);

        return back()->with('success', 'Calibrated question added to bank.');
    }

    public function importQuestions(Request $request, Exam $exam, QuestionImportParserService $parser): RedirectResponse
    {
        $this->authorizeExamOwner($request->user(), $exam);

        $rawContent = (string) $request->input('raw_content', '');
        if ($request->hasFile('import_file')) {
            $rawContent = (string) @file_get_contents($request->file('import_file')->getRealPath());
        }

        if (trim($rawContent) !== '' && ! $request->has('items')) {
            $format = (string) $request->input('format', 'auto');
            if (in_array($format, ['moodle_xml', 'qti_xml'], true)) {
                abort_unless(
                    app(PlanEntitlementService::class)->canUseFeature($request->user(), 'bulk_import_export_printable'),
                    403,
                    'Moodle XML and QTI XML imports require a Pro subscription.'
                );
            }

            $parsedItems = $parser->parse($format, $rawContent, $exam->adaptive_mode ?? 'irt_3pl');
            if ($parsedItems === []) {
                throw ValidationException::withMessages([
                    'raw_content' => 'Could not parse any valid questions from the provided import payload.',
                ]);
            }

            $request->merge(['items' => array_slice($parsedItems, 0, 100)]);
        }

        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.topic_id' => ['nullable', 'exists:topics,id'],
            'items.*.question_type' => ['nullable', Rule::in(Question::SUPPORTED_TYPES)],
            'items.*.stem' => ['required', 'string', 'max:3000'],
            'items.*.code_snippet' => ['nullable', 'string', 'max:5000'],
            'items.*.option_a' => ['nullable', 'string', 'max:500'],
            'items.*.option_b' => ['nullable', 'string', 'max:500'],
            'items.*.option_c' => ['nullable', 'string', 'max:500'],
            'items.*.option_d' => ['nullable', 'string', 'max:500'],
            'items.*.correct_option' => ['nullable', 'string', 'max:1000'],
            'items.*.correct_options' => ['nullable', 'array', 'max:8'],
            'items.*.correct_options.*' => ['string', 'max:10'],
            'items.*.expected_number' => ['nullable', 'numeric'],
            'items.*.numeric_tolerance' => ['nullable', 'numeric', 'min:0'],
            'items.*.numeric_unit' => ['nullable', 'string', 'max:40'],
            'items.*.accepted_answers' => ['nullable', 'string', 'max:2000'],
            'items.*.case_sensitive' => ['nullable', 'boolean'],
            'items.*.ordering_items' => ['nullable', 'array', 'max:8'],
            'items.*.ordering_items.*' => ['nullable', 'string', 'max:400'],
            'items.*.matching_pairs' => ['nullable', 'array', 'max:8'],
            'items.*.matching_pairs.*.left' => ['nullable', 'string', 'max:400'],
            'items.*.matching_pairs.*.right' => ['nullable', 'string', 'max:400'],
            'items.*.essay_rubric' => ['nullable', 'string', 'max:3000'],
            'items.*.essay_max_points' => ['nullable', 'numeric', 'min:1', 'max:100'],
            'items.*.essay_pass_threshold' => ['nullable', 'integer', 'min:1', 'max:100'],
            'items.*.essay_sample_answer' => ['nullable', 'string', 'max:3000'],
            'items.*.explanation' => ['nullable', 'string', 'max:2000'],
            'items.*.hint' => ['nullable', 'string', 'max:1000'],
            'items.*.difficulty' => ['required', 'numeric', 'min:-3.0', 'max:3.0'],
            'items.*.discrimination' => ['required', 'numeric', 'min:0.3', 'max:2.5'],
            'items.*.guessing' => ['nullable', 'numeric', 'min:0.0', 'max:0.5'],
            'items.*.is_active' => ['nullable', 'boolean'],
            'items.*.is_shared' => ['nullable', 'boolean'],
        ]);

        $defaultGuessing = $exam->adaptive_mode === 'irt_2pl' ? 0.0 : 0.25;

        DB::transaction(function () use ($exam, $validated, $defaultGuessing): void {
            foreach ($validated['items'] as $item) {
                $payload = $this->buildQuestionPayloadFromInput([
                    ...$item,
                    'guessing' => $exam->adaptive_mode === 'irt_2pl' ? 0.0 : ($item['guessing'] ?? $defaultGuessing),
                ], $exam->topic_id);

                $exam->questions()->create($payload);
            }
        });

        $count = count($validated['items']);

        return back()->with('success', "{$count} calibrated questions imported into {$exam->title}.");
    }

    public function updateQuestion(Request $request, Exam $exam, Question $question): RedirectResponse
    {
        $this->authorizeExamOwner($request->user(), $exam);
        abort_unless($question->exam_id === $exam->id, 404);

        $validated = $this->validateQuestion($request, $question);

        $question->update($validated);

        return back()->with('success', 'Question updated.');
    }

    public function attachBankQuestions(Request $request, Exam $exam): RedirectResponse
    {
        $user = $request->user();
        $this->authorizeExamOwner($user, $exam);

        $validated = $request->validate([
            'bank_question_ids' => ['required', 'array', 'min:1', 'max:200'],
            'bank_question_ids.*' => ['integer', 'exists:questions,id'],
        ]);

        $bankQuery = Question::query()->whereIn('id', collect($validated['bank_question_ids'])->unique()->all());
        if (! $user->isAdmin()) {
            $scopedExamIds = $this->scopedExamIdsFor($user);
            $bankQuery->where(function ($q) use ($scopedExamIds): void {
                if (! empty($scopedExamIds)) {
                    $q->whereIn('exam_id', $scopedExamIds)->orWhere(fn ($sq) => $sq->approvedShared());
                } else {
                    $q->approvedShared();
                }
            });
        }

        $sourceQuestions = $bankQuery->get();
        abort_unless($sourceQuestions->isNotEmpty(), 403);

        $attached = 0;
        DB::transaction(function () use ($exam, $sourceQuestions, &$attached): void {
            foreach ($sourceQuestions as $sourceQuestion) {
                $exam->questions()->create([
                    'topic_id' => $sourceQuestion->topic_id ?? $exam->topic_id,
                    'question_type' => $sourceQuestion->question_type ?? 'mcq',
                    'stem' => $sourceQuestion->stem,
                    'code_snippet' => $sourceQuestion->code_snippet,
                    'image_path' => $sourceQuestion->image_path,
                    'audio_path' => $sourceQuestion->audio_path,
                    'options' => $sourceQuestion->options,
                    'answer_config' => $sourceQuestion->answer_config,
                    'correct_option' => $sourceQuestion->correct_option,
                    'explanation' => $sourceQuestion->explanation,
                    'hint' => $sourceQuestion->hint,
                    'difficulty' => $sourceQuestion->difficulty,
                    'discrimination' => $sourceQuestion->discrimination,
                    'guessing' => $exam->adaptive_mode === 'irt_2pl' ? 0.0 : $sourceQuestion->guessing,
                    'exposure_count' => 0,
                    'is_active' => $sourceQuestion->is_active,
                ]);
                $attached++;
            }
        });

        return back()->with('success', "{$attached} calibrated question(s) imported from your Question Bank.");
    }

    public function saveAttemptFeedback(Request $request, ExamAttempt $attempt): RedirectResponse
    {
        $attempt->loadMissing('exam');
        abort_unless($attempt->exam !== null, 404);
        $this->authorizeExamOwner($request->user(), $attempt->exam);

        $validated = $request->validate([
            'instructor_feedback' => ['nullable', 'string', 'max:2000'],
        ]);

        $feedback = trim((string) ($validated['instructor_feedback'] ?? ''));

        $attempt->update([
            'instructor_feedback' => $feedback !== '' ? $feedback : null,
            'instructor_feedback_at' => $feedback !== '' ? now() : null,
        ]);

        if ($feedback !== '' && $attempt->user_id) {
            UserNotification::notifyUser(
                userId: $attempt->user_id,
                type: 'instructor_feedback',
                titleEn: "Instructor Feedback on \"{$attempt->exam->title}\"",
                titleAr: "ملاحظات جديدة من المعلم حول «{$attempt->exam->title}»",
                bodyEn: Str::limit($feedback, 180),
                bodyAr: Str::limit($feedback, 180),
                actionUrl: "/attempts/{$attempt->id}/results",
                metadata: [
                    'attempt_id' => $attempt->id,
                    'exam_id' => $attempt->exam_id,
                ],
            );
        }

        return back()->with('success', $feedback !== '' ? 'Instructor feedback saved.' : 'Instructor feedback cleared.');
    }

    public function destroyQuestion(Request $request, Exam $exam, Question $question): RedirectResponse
    {
        $this->authorizeExamOwner($request->user(), $exam);
        abort_unless($question->exam_id === $exam->id, 404);

        $question->delete();

        return back()->with('success', 'Question removed.');
    }

    public function exportAttempts(Request $request, AdaptiveEngineService $engine): StreamedResponse
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);

        $examIdsQuery = Exam::query()->managedBy($user);

        if ($request->filled('exam_id')) {
            $exam = Exam::query()->findOrFail($request->integer('exam_id'));
            $this->authorizeExamOwner($user, $exam);
            $examIds = [$exam->id];
        } else {
            $examIds = $examIdsQuery->pluck('id')->all();
        }

        $attempts = ExamAttempt::query()
            ->whereIn('exam_id', $examIds)
            ->with(['user:id,name,email', 'exam:id,title'])
            ->orderByDesc('id')
            ->get();

        return CsvExporter::download(
            'student-results-'.now()->format('Y-m-d').'.csv',
            [
                'Attempt ID',
                'Candidate Name',
                'Candidate Email',
                'Exam Title',
                'Status',
                'Scaled Score',
                'Ability Theta',
                'Standard Error',
                'Proficiency Band',
                'Passed',
                'Correct Answers',
                'Questions Answered',
                'Termination Reason',
                'Completed At',
            ],
            function (callable $writeRow) use ($attempts, $engine): void {
                foreach ($attempts as $a) {
                    $writeRow([
                        $a->id,
                        (string) ($a->user?->name ?? ''),
                        (string) ($a->user?->email ?? ''),
                        (string) ($a->exam?->title ?? ''),
                        $a->status,
                        $a->final_score ?? '',
                        $a->current_theta,
                        $a->current_se,
                        $engine->proficiencyBand((float) $a->current_theta),
                        $a->passed === null ? '' : ($a->passed ? 'Yes' : 'No'),
                        $a->correct_count,
                        $a->questions_answered,
                        (string) ($a->termination_reason ?? ''),
                        $a->completed_at?->toIso8601String() ?? '',
                    ]);
                }
            }
        );
    }

    public function students(Request $request): Response
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);

        $studentsQuery = User::query()
            ->where('role', 'student')
            ->with('groups:id,name,color')
            ->withCount(['attempts as completed_attempts_count' => fn ($q) => $q->where('status', '!=', 'in_progress')->where('is_practice', false)])
            ->withAvg(['attempts as avg_score' => fn ($q) => $q->where('status', '!=', 'in_progress')->where('is_practice', false)], 'final_score')
            ->orderByDesc('id');

        if (! $user->isAdmin()) {
            $studentsQuery->where(function ($q) use ($user): void {
                $q->where('created_by_teacher_id', $user->id)
                    ->orWhereHas('groups', fn ($gq) => $gq->managedBy($user));
            });
        }

        $students = $studentsQuery->get()->map(fn (User $s): array => [
            'id' => $s->id,
            'name' => $s->name,
            'email' => $s->email,
            'headline' => $s->headline,
            'avatar_url' => $s->avatarUrl(),
            'is_active' => $s->is_active,
            'must_change_password' => $s->must_change_password,
            'created_by_me' => $s->created_by_teacher_id === $user->id,
            'completed_attempts_count' => (int) $s->completed_attempts_count,
            'avg_score' => $s->avg_score !== null ? round((float) $s->avg_score, 1) : null,
            'groups' => $s->groups->map(fn (Group $g): array => [
                'id' => $g->id,
                'name' => $g->name,
                'color' => $g->color,
            ])->values(),
            'created_at' => $s->created_at?->toIso8601String(),
        ]);

        $scopedExamIds = Exam::query()->managedBy($user)->pluck('id');

        $sidebarCounts = $this->buildSidebarCounts($user, $scopedExamIds->all());

        $groups = Group::query()
            ->managedBy($user)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'color']);

        return Inertia::render('Studio/Students', [
            'students' => $students->values(),
            'groups' => $groups->values(),
            'sidebarCounts' => $sidebarCounts,
        ]);
    }

    public function showStudent(Request $request, User $student, AdaptiveEngineService $engine): Response
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);
        abort_unless($student->role === 'student', 404);

        $scopedExamIds = $this->scopedExamIdsFor($user);

        $canView = $user->isAdmin()
            || $student->created_by_teacher_id === $user->id
            || $student->groups()->where(fn ($gq) => $gq->managedBy($user))->exists()
            || (! empty($scopedExamIds) && $student->attempts()->whereIn('exam_id', $scopedExamIds)->exists());

        abort_unless($canView, 403);

        $studentGroupsQuery = $student->groups()
            ->with('teacher:id,name')
            ->orderBy('name');

        if (! $user->isAdmin()) {
            $studentGroupsQuery->where(fn ($gq) => $gq->managedBy($user));
        }

        $studentGroups = $studentGroupsQuery->get()->map(fn (Group $g): array => [
            'id' => $g->id,
            'name' => $g->name,
            'code' => $g->code,
            'color' => $g->color,
            'teacher' => $g->teacher,
            'joined_at' => $g->pivot?->joined_at,
        ]);

        $enrolledGroupIds = $studentGroups->pluck('id')->all();

        $availableGroups = Group::query()
            ->managedBy($user)
            ->whereNotIn('id', $enrolledGroupIds)
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'color']);

        $attemptsQuery = $student->attempts()
            ->with(['exam:id,title,topic_id,adaptive_mode,passing_theta', 'exam.topic:id,name,color'])
            ->orderByDesc('id');

        if (! $user->isAdmin()) {
            $attemptsQuery->whereIn('exam_id', $scopedExamIds);
        }

        $attemptModels = $attemptsQuery->get();

        $attempts = $attemptModels->map(fn (ExamAttempt $a): array => [
            'id' => $a->id,
            'exam_id' => $a->exam_id,
            'exam' => $a->exam,
            'status' => $a->status,
            'current_theta' => $a->current_theta,
            'current_se' => $a->current_se,
            'final_score' => $a->final_score,
            'passed' => $a->passed,
            'proficiency_band' => $engine->proficiencyBand((float) $a->current_theta),
            'questions_answered' => $a->questions_answered,
            'correct_count' => $a->correct_count,
            'termination_reason' => $a->termination_reason,
            'instructor_feedback' => $a->instructor_feedback,
            'instructor_feedback_at' => $a->instructor_feedback_at?->toIso8601String(),
            'started_at' => $a->started_at?->toIso8601String(),
            'completed_at' => $a->completed_at?->toIso8601String(),
        ]);

        $completedAttempts = $attemptModels->where('status', '!=', 'in_progress')->where('is_practice', false);
        $topicMastery = $this->buildTopicMastery($completedAttempts->pluck('id')->all());
        $passedAttempts = $completedAttempts->where('passed', true)->count();

        $assignmentsQuery = ExamAssignment::query()
            ->whereIn('group_id', $enrolledGroupIds)
            ->with(['exam:id,title,topic_id,status', 'exam.topic:id,name,color', 'group:id,name,code,color'])
            ->orderBy('due_at');

        $assignedExams = $assignmentsQuery->get()->map(function (ExamAssignment $assignment) use ($attemptModels): array {
            $examAttempts = $attemptModels->where('exam_id', $assignment->exam_id);
            $completed = $examAttempts->where('status', '!=', 'in_progress');
            $inProgress = $examAttempts->where('status', 'in_progress')->first();

            return [
                'id' => $assignment->id,
                'exam_id' => $assignment->exam_id,
                'exam' => $assignment->exam,
                'group' => $assignment->group,
                'due_at' => $assignment->due_at?->toIso8601String(),
                'notes' => $assignment->notes,
                'completed_count' => $completed->count(),
                'best_score' => $completed->isNotEmpty() ? round((float) $completed->max('final_score'), 1) : null,
                'passed' => $completed->contains('passed', true),
                'in_progress_attempt_id' => $inProgress?->id,
            ];
        });

        $stats = [
            'total_attempts' => $attemptModels->count(),
            'completed_attempts' => $completedAttempts->count(),
            'passed_attempts' => $passedAttempts,
            'pass_rate' => $completedAttempts->isNotEmpty()
                ? round(($passedAttempts / $completedAttempts->count()) * 100, 1)
                : null,
            'avg_score' => $completedAttempts->isNotEmpty()
                ? round((float) $completedAttempts->avg('final_score'), 1)
                : null,
            'avg_theta' => $completedAttempts->isNotEmpty()
                ? round((float) $completedAttempts->avg('current_theta'), 2)
                : null,
            'groups_count' => $studentGroups->count(),
            'assigned_exams_count' => $assignedExams->count(),
        ];

        $studentAccommodations = $student->examAccommodations()
            ->when(! $user->isAdmin(), fn ($q) => $q->whereIn('exam_id', $scopedExamIds))
            ->with(['exam:id,title,time_limit_minutes,max_attempts,closes_at', 'grantedBy:id,name'])
            ->orderByDesc('id')
            ->get()
            ->map(fn (ExamStudentAccommodation $acc): array => [
                'id' => $acc->id,
                'exam_id' => $acc->exam_id,
                'exam_title' => $acc->exam?->title,
                'user_id' => $acc->user_id,
                'granted_by_name' => $acc->grantedBy?->name,
                'time_multiplier' => $acc->time_multiplier,
                'extra_minutes' => $acc->extra_minutes,
                'extra_attempts' => $acc->extra_attempts,
                'custom_closes_at' => $acc->custom_closes_at?->toIso8601String(),
                'effective_time_limit_minutes' => $acc->exam ? $acc->effectiveTimeLimitMinutes((int) $acc->exam->time_limit_minutes) : null,
                'notes' => $acc->notes,
            ]);

        $managedExams = Exam::query()
            ->managedBy($user)
            ->orderByDesc('id')
            ->get(['id', 'title', 'time_limit_minutes', 'max_attempts', 'closes_at']);

        return Inertia::render('Studio/StudentDetail', [
            'student' => [
                'id' => $student->id,
                'name' => $student->name,
                'email' => $student->email,
                'headline' => $student->headline ?? '',
                'avatar_url' => $student->avatarUrl(),
                'is_active' => $student->is_active,
                'must_change_password' => $student->must_change_password,
                'created_by_me' => $student->created_by_teacher_id === $user->id,
                'created_at' => $student->created_at?->toIso8601String(),
            ],
            'stats' => $stats,
            'groups' => $studentGroups->values(),
            'availableGroups' => $availableGroups->values(),
            'assignedExams' => $assignedExams->values(),
            'attempts' => $attempts->values(),
            'topicMastery' => $topicMastery->values(),
            'accommodations' => $studentAccommodations->values(),
            'managedExams' => $managedExams->values(),
            'sidebarCounts' => $this->buildSidebarCounts($user, $scopedExamIds),
        ]);
    }

    public function storeStudent(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'max:100'],
            'headline' => ['nullable', 'string', 'max:140'],
            'group_id' => ['nullable', 'integer', 'exists:groups,id'],
            'send_email' => ['boolean'],
        ]);

        $group = null;
        if (! empty($validated['group_id'])) {
            $group = Group::query()->findOrFail($validated['group_id']);
            $this->authorizeGroupOwner($user, $group);
        }

        $student = DB::transaction(function () use ($validated, $user, $group): User {
            $created = User::create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'password' => $validated['password'],
                'role' => 'student',
                'headline' => ! empty($validated['headline']) ? $validated['headline'] : 'Student',
                'is_active' => true,
                'must_change_password' => true,
                'created_by_teacher_id' => $user->id,
            ]);

            if ($group) {
                $group->members()->syncWithoutDetaching([
                    $created->id => ['joined_at' => now()],
                ]);
            }

            return $created;
        });

        $shouldSendEmail = $request->has('send_email') ? $request->boolean('send_email') : true;

        if ($shouldSendEmail) {
            $changePasswordUrl = URL::temporarySignedRoute(
                'first-login.password.show',
                now()->addDays(7),
                ['user' => $student->id]
            );

            Mail::to($student->email)->send(new StudentAccountCreatedMail(
                student: $student,
                temporaryPassword: $validated['password'],
                changePasswordUrl: $changePasswordUrl,
                teacherName: $user->name,
                groupName: $group?->name,
            ));

            return back()->with('success', "Student account created and credentials email sent to {$student->email}.");
        }

        return back()->with('success', "Student account created for {$student->name}.");
    }

    public function importStudents(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);

        $validated = $request->validate([
            'students' => ['required', 'array', 'min:1', 'max:200'],
            'students.*.name' => ['required', 'string', 'max:120'],
            'students.*.email' => ['required', 'email', 'max:190'],
            'students.*.headline' => ['nullable', 'string', 'max:140'],
            'group_id' => ['nullable', 'integer', 'exists:groups,id'],
            'send_email' => ['boolean'],
        ]);

        $group = null;
        if (! empty($validated['group_id'])) {
            $group = Group::query()->findOrFail($validated['group_id']);
            $this->authorizeGroupOwner($user, $group);
        }

        $shouldSendEmail = $request->has('send_email') ? $request->boolean('send_email') : true;
        $createdEmails = [];
        $enrolledExistingCount = 0;

        DB::transaction(function () use ($validated, $user, $group, &$createdEmails, &$enrolledExistingCount): void {
            $seenEmails = [];

            foreach ($validated['students'] as $row) {
                $email = Str::lower(trim($row['email']));
                if (isset($seenEmails[$email])) {
                    continue;
                }
                $seenEmails[$email] = true;

                $existing = User::query()->where('email', $email)->first();

                if ($existing) {
                    if ($group && $existing->role === 'student') {
                        $group->members()->syncWithoutDetaching([
                            $existing->id => ['joined_at' => now()],
                        ]);
                        $enrolledExistingCount++;
                    }

                    continue;
                }

                $temporaryPassword = Str::random(10);

                $created = User::create([
                    'name' => trim($row['name']),
                    'email' => $email,
                    'password' => $temporaryPassword,
                    'role' => 'student',
                    'headline' => ! empty($row['headline']) ? trim($row['headline']) : 'Student',
                    'is_active' => true,
                    'must_change_password' => true,
                    'created_by_teacher_id' => $user->id,
                ]);

                if ($group) {
                    $group->members()->syncWithoutDetaching([
                        $created->id => ['joined_at' => now()],
                    ]);
                }

                $createdEmails[] = [
                    'student' => $created,
                    'temporary_password' => $temporaryPassword,
                ];
            }
        });

        if ($shouldSendEmail) {
            foreach ($createdEmails as $entry) {
                $createdStudent = $entry['student'];
                $changePasswordUrl = URL::temporarySignedRoute(
                    'first-login.password.show',
                    now()->addDays(7),
                    ['user' => $createdStudent->id]
                );

                Mail::to($createdStudent->email)->send(new StudentAccountCreatedMail(
                    student: $createdStudent,
                    temporaryPassword: $entry['temporary_password'],
                    changePasswordUrl: $changePasswordUrl,
                    teacherName: $user->name,
                    groupName: $group?->name,
                ));
            }
        }

        $createdCount = count($createdEmails);

        if ($createdCount === 0 && $enrolledExistingCount === 0) {
            return back()->with('info', 'No new student accounts were created (all emails already exist).');
        }

        $summary = "Imported {$createdCount} new student(s)";
        if ($enrolledExistingCount > 0) {
            $summary .= " and enrolled {$enrolledExistingCount} existing student(s)";
        }

        return back()->with('success', $summary.'.');
    }

    public function resendStudentInvite(Request $request, User $student): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);
        abort_unless($student->role === 'student', 404);

        $canManage = $user->isAdmin()
            || $student->created_by_teacher_id === $user->id
            || $student->groups()->where(fn ($gq) => $gq->managedBy($user))->exists();
        abort_unless($canManage, 403);

        $temporaryPassword = Str::random(10);

        $student->update([
            'password' => $temporaryPassword,
            'must_change_password' => true,
        ]);

        $changePasswordUrl = URL::temporarySignedRoute(
            'first-login.password.show',
            now()->addDays(7),
            ['user' => $student->id]
        );

        Mail::to($student->email)->send(new StudentAccountCreatedMail(
            student: $student,
            temporaryPassword: $temporaryPassword,
            changePasswordUrl: $changePasswordUrl,
            teacherName: $user->name,
        ));

        return back()->with('success', "New temporary password and login link sent to {$student->email}.");
    }

    public function groups(Request $request): Response
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);

        $scopedExamIds = $this->scopedExamIdsFor($user);

        $groupModels = Group::query()
            ->managedBy($user)
            ->with([
                'teacher:id,name,email',
                'collaborators:id,name,email,role',
                'members:id,name,email,role,headline,avatar_path,is_active,must_change_password',
                'assignments.exam:id,title,status,topic_id,passing_theta',
                'assignments.exam.topic:id,name,color',
            ])
            ->withCount(['members', 'students', 'assignments'])
            ->orderByDesc('id')
            ->get();

        $groups = $this->formatGroupCollection($groupModels, $scopedExamIds, $user);
        $teachers = User::query()
            ->whereIn('role', ['instructor', 'teacher', 'admin'])
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'role']);

        return Inertia::render('Studio/Groups', [
            'groups' => $groups->values(),
            'teachers' => $teachers,
            'sidebarCounts' => $this->buildSidebarCounts($user, $scopedExamIds, $groups->count()),
        ]);
    }

    public function showGroup(Request $request, Group $group, AdaptiveEngineService $engine): Response
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);
        $this->authorizeGroupOwner($user, $group);

        $teacherExams = Exam::query()->managedBy($user)->orderByDesc('id')->get(['id', 'title', 'status', 'topic_id']);
        $scopedExamIds = $teacherExams->pluck('id')->all();

        $group->load([
            'teacher:id,name,email',
            'teacher.branding',
            'collaborators:id,name,email,role',
            'members:id,name,email,role,headline,avatar_path,is_active,must_change_password',
            'assignments.exam:id,title,status,topic_id,passing_theta',
            'assignments.exam.topic:id,name,color',
        ])->loadCount(['members', 'students', 'assignments']);

        $formattedGroup = $this->formatGroupCollection(collect([$group]), $scopedExamIds, $user)->first();

        $groupStudentMembers = $group->members->where('role', 'student')->values();
        $assignedExamIds = $group->assignments->pluck('exam_id')->unique()->values();

        $attemptsByExamAndStudent = collect();
        if ($groupStudentMembers->isNotEmpty() && $assignedExamIds->isNotEmpty()) {
            $attemptsByExamAndStudent = ExamAttempt::query()
                ->whereIn('user_id', $groupStudentMembers->pluck('id'))
                ->whereIn('exam_id', $assignedExamIds)
                ->orderByDesc('id')
                ->get()
                ->groupBy(fn (ExamAttempt $a): string => "{$a->exam_id}:{$a->user_id}");
        }

        if ($formattedGroup !== null) {
            $formattedGroup['assignments'] = collect($formattedGroup['assignments'])->map(
                function (array $assignment) use ($groupStudentMembers, $attemptsByExamAndStudent): array {
                    $examId = $assignment['exam_id'];

                    $assignment['student_results'] = $groupStudentMembers->map(function (User $student) use ($examId, $attemptsByExamAndStudent): array {
                        /** @var Collection<int, ExamAttempt> $studentAttempts */
                        $studentAttempts = $attemptsByExamAndStudent->get("{$examId}:{$student->id}", collect());
                        $latest = $studentAttempts->first();
                        $completed = $studentAttempts->where('status', '!=', 'in_progress');

                        return [
                            'student_id' => $student->id,
                            'name' => $student->name,
                            'email' => $student->email,
                            'avatar_url' => $student->avatarUrl(),
                            'attempts_count' => $studentAttempts->count(),
                            'latest_attempt_id' => $latest?->id,
                            'status' => $latest?->status ?? 'not_started',
                            'passed' => $latest?->passed,
                            'final_score' => $latest?->final_score,
                            'best_score' => $completed->isNotEmpty() ? round((float) $completed->max('final_score'), 1) : null,
                            'current_theta' => $latest?->current_theta,
                            'current_se' => $latest?->current_se,
                            'questions_answered' => $latest?->questions_answered,
                            'correct_count' => $latest?->correct_count,
                            'completed_at' => $latest?->completed_at?->toIso8601String(),
                        ];
                    })->values();

                    return $assignment;
                }
            )->values();
        }

        $students = User::query()
            ->where('role', 'student')
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'headline']);

        $teachers = User::query()
            ->whereIn('role', ['instructor', 'teacher', 'admin'])
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'role']);

        $groupCompletedAttemptIds = [];
        if ($groupStudentMembers->isNotEmpty() && ! empty($scopedExamIds)) {
            $groupCompletedAttemptIds = ExamAttempt::query()
                ->whereIn('user_id', $groupStudentMembers->pluck('id'))
                ->whereIn('exam_id', $scopedExamIds)
                ->where('is_practice', false)
                ->where('status', '!=', 'in_progress')
                ->pluck('id')
                ->all();
        }
        $topicMastery = $this->buildTopicMastery($groupCompletedAttemptIds);
        $cohortReport = $engine->computeGroupCohortReport($group, $scopedExamIds);

        return Inertia::render('Studio/GroupDetail', [
            'group' => $formattedGroup,
            'exams' => $teacherExams->values(),
            'students' => $students,
            'teachers' => $teachers,
            'topicMastery' => $topicMastery->values(),
            'cohortReport' => $cohortReport,
            'teacherBranding' => $group->teacher?->branding?->toFrontendPayload() ?? $user->branding?->toFrontendPayload(),
            'sidebarCounts' => $this->buildSidebarCounts($user, $scopedExamIds),
        ]);
    }

    public function storeGroup(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'code' => ['nullable', 'string', 'max:24', 'unique:groups,code'],
            'description' => ['nullable', 'string', 'max:1000'],
            'color' => ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'teacher_id' => ['nullable', 'integer', 'exists:users,id'],
            'is_active' => ['boolean'],
        ]);

        $code = ! empty($validated['code'])
            ? Str::upper(Str::slug($validated['code']))
            : 'GRP-'.Str::upper(Str::random(5));

        while (Group::query()->where('code', $code)->exists()) {
            $code = 'GRP-'.Str::upper(Str::random(5));
        }

        $teacherId = $user->isAdmin()
            ? (! empty($validated['teacher_id']) ? (int) $validated['teacher_id'] : $user->id)
            : $user->id;

        Group::create([
            'name' => $validated['name'],
            'code' => $code,
            'description' => $validated['description'] ?? null,
            'color' => $validated['color'],
            'teacher_id' => $teacherId,
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        return back()->with('success', 'Group created.');
    }

    public function updateGroup(Request $request, Group $group): RedirectResponse
    {
        $user = $request->user();
        $this->authorizeGroupOwner($user, $group);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'code' => ['nullable', 'string', 'max:24', Rule::unique('groups', 'code')->ignore($group->id)],
            'description' => ['nullable', 'string', 'max:1000'],
            'color' => ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'teacher_id' => ['nullable', 'integer', 'exists:users,id'],
            'is_active' => ['boolean'],
        ]);

        $code = ! empty($validated['code'])
            ? Str::upper(Str::slug($validated['code']))
            : $group->code;

        $teacherId = $user->isAdmin()
            ? (! empty($validated['teacher_id']) ? (int) $validated['teacher_id'] : $group->teacher_id)
            : $group->teacher_id;

        $group->update([
            'name' => $validated['name'],
            'code' => $code,
            'description' => $validated['description'] ?? null,
            'color' => $validated['color'],
            'teacher_id' => $teacherId,
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ]);

        return back()->with('success', 'Group updated.');
    }

    public function destroyGroup(Request $request, Group $group): RedirectResponse
    {
        $this->authorizeGroupPrimaryOwner($request->user(), $group);

        $group->delete();

        return redirect()->route('teacher.groups.index')->with('success', 'Group deleted.');
    }

    public function addGroupMember(Request $request, Group $group): RedirectResponse
    {
        $this->authorizeGroupOwner($request->user(), $group);

        $validated = $request->validate([
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'email' => ['nullable', 'email'],
        ]);

        $member = null;
        if (! empty($validated['user_id'])) {
            $member = User::query()->find($validated['user_id']);
        } elseif (! empty($validated['email'])) {
            $member = User::query()->where('email', $validated['email'])->first();
        }

        if (! $member) {
            return back()->with('error', 'No user found matching that selection.');
        }

        $group->members()->syncWithoutDetaching([
            $member->id => ['joined_at' => now()],
        ]);

        return back()->with('success', "{$member->name} added to {$group->name}.");
    }

    public function removeGroupMember(Request $request, Group $group, User $user): RedirectResponse
    {
        $this->authorizeGroupOwner($request->user(), $group);

        $group->members()->detach($user->id);

        return back()->with('success', "{$user->name} removed from {$group->name}.");
    }

    public function storeGroupAssignment(Request $request, Group $group): RedirectResponse
    {
        $this->authorizeGroupOwner($request->user(), $group);

        $validated = $request->validate([
            'exam_id' => ['required', 'integer', 'exists:exams,id'],
            'due_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $exam = Exam::query()->findOrFail($validated['exam_id']);
        $this->authorizeExamOwner($request->user(), $exam);

        $assignment = ExamAssignment::updateOrCreate(
            ['group_id' => $group->id, 'exam_id' => $exam->id],
            [
                'assigned_by' => $request->user()->id,
                'due_at' => $validated['due_at'] ?? null,
                'notes' => $validated['notes'] ?? null,
            ]
        );

        if ($assignment->wasRecentlyCreated) {
            $students = $group->students()
                ->where('users.is_active', true)
                ->get();

            if ($students->isNotEmpty()) {
                $examUrl = route('exams.take', $exam);
                $dueAtLabel = $assignment->due_at?->format('M j, Y');
                $teacherName = $request->user()->name;

                foreach ($students as $student) {
                    Mail::to($student->email)->send(new GroupExamAssignedMail(
                        student: $student,
                        exam: $exam,
                        group: $group,
                        examUrl: $examUrl,
                        teacherName: $teacherName,
                        dueAtLabel: $dueAtLabel,
                        notes: $assignment->notes,
                    ));

                    UserNotification::notifyUser(
                        userId: $student->id,
                        type: 'exam_assigned',
                        titleEn: "New Exam Assigned: {$exam->title}",
                        titleAr: "تكليف باختبار جديد: {$exam->title}",
                        bodyEn: "{$teacherName} assigned this exam to {$group->name}".($dueAtLabel ? " (due {$dueAtLabel})." : '.'),
                        bodyAr: "قام {$teacherName} بتكليف مجموعة {$group->name} بهذا الاختبار".($dueAtLabel ? " (الموعد: {$dueAtLabel})." : '.'),
                        actionUrl: "/exams/{$exam->id}/take",
                        metadata: [
                            'exam_id' => $exam->id,
                            'group_id' => $group->id,
                            'assignment_id' => $assignment->id,
                        ],
                    );
                }

                return back()->with('success', "Assigned \"{$exam->title}\" to {$group->name} and emailed {$students->count()} student(s).");
            }
        }

        return back()->with('success', "Assigned \"{$exam->title}\" to {$group->name}.");
    }

    public function remindGroupExamPending(Request $request, Group $group, ExamAssignment $assignment): RedirectResponse
    {
        $this->authorizeGroupOwner($request->user(), $group);
        abort_unless($assignment->group_id === $group->id, 404);

        $assignment->loadMissing('exam');
        $exam = $assignment->exam;
        abort_unless($exam !== null, 404);

        $pendingStudents = $group->students()
            ->where('users.is_active', true)
            ->whereDoesntHave('attempts', fn ($q) => $q->where('exam_id', $exam->id))
            ->get();

        if ($pendingStudents->isEmpty()) {
            return back()->with('info', 'All active students in this group have already started or completed this exam.');
        }

        $examUrl = route('exams.take', $exam);
        $dueAtLabel = $assignment->due_at?->format('M j, Y');
        $teacherName = $request->user()->name;

        foreach ($pendingStudents as $student) {
            Mail::to($student->email)->send(new GroupExamReminderMail(
                student: $student,
                exam: $exam,
                group: $group,
                examUrl: $examUrl,
                teacherName: $teacherName,
                dueAtLabel: $dueAtLabel,
                notes: $assignment->notes,
            ));

            UserNotification::notifyUser(
                userId: $student->id,
                type: 'deadline_reminder',
                titleEn: "Reminder: Pending Exam \"{$exam->title}\"",
                titleAr: "تذكير: اختبار معلّق «{$exam->title}»",
                bodyEn: "Reminder from {$teacherName} ({$group->name})".($dueAtLabel ? " — due {$dueAtLabel}." : '.'),
                bodyAr: "تذكير من {$teacherName} ({$group->name})".($dueAtLabel ? " — آخر موعد {$dueAtLabel}." : '.'),
                actionUrl: "/exams/{$exam->id}/take",
                metadata: [
                    'exam_id' => $exam->id,
                    'group_id' => $group->id,
                    'assignment_id' => $assignment->id,
                ],
            );
        }

        return back()->with('success', "Sent exam reminder to {$pendingStudents->count()} pending student(s) in {$group->name}.");
    }

    public function destroyGroupAssignment(Request $request, Group $group, ExamAssignment $assignment): RedirectResponse
    {
        $this->authorizeGroupOwner($request->user(), $group);
        abort_unless($assignment->group_id === $group->id, 404);

        $assignment->delete();

        return back()->with('success', 'Exam assignment removed.');
    }

    public function addExamCollaborator(Request $request, Exam $exam): RedirectResponse
    {
        $this->authorizeExamPrimaryOwner($request->user(), $exam);

        $validated = $request->validate([
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'email' => ['nullable', 'email'],
        ]);

        $collaborator = $this->resolveInstructorTarget($validated['user_id'] ?? null, $validated['email'] ?? null);
        if (! $collaborator || $collaborator->id === $exam->creator_id) {
            return back()->with('error', 'Select another active teacher/instructor to collaborate on this exam.');
        }

        $exam->collaborators()->syncWithoutDetaching([
            $collaborator->id => [
                'added_by' => $request->user()->id,
                'role' => 'editor',
            ],
        ]);

        UserNotification::notifyUser(
            userId: $collaborator->id,
            type: 'co_teacher_added',
            titleEn: "Added as Co-Teacher on \"{$exam->title}\"",
            titleAr: "تمت إضافتك كمعلم مشارك في «{$exam->title}»",
            bodyEn: "{$request->user()->name} invited you to collaborate on this adaptive exam.",
            bodyAr: "دعاك {$request->user()->name} للتعاون وإدارة هذا الاختبار التكيفي.",
            actionUrl: "/studio/exams/{$exam->id}",
            metadata: ['exam_id' => $exam->id],
        );

        AuditLogger::record(
            $request->user(),
            'exam.co_teacher_added',
            $exam,
            "{$exam->title} -> {$collaborator->email}",
            ['collaborator_id' => $collaborator->id],
            $request
        );

        return back()->with('success', "{$collaborator->name} added as a co-teacher.");
    }

    public function removeExamCollaborator(Request $request, Exam $exam, User $user): RedirectResponse
    {
        $this->authorizeExamPrimaryOwner($request->user(), $exam);

        $exam->collaborators()->detach($user->id);

        AuditLogger::record(
            $request->user(),
            'exam.co_teacher_removed',
            $exam,
            "{$exam->title} -> {$user->email}",
            ['collaborator_id' => $user->id],
            $request
        );

        return back()->with('success', "{$user->name} removed from co-teachers.");
    }

    public function addGroupCollaborator(Request $request, Group $group): RedirectResponse
    {
        $this->authorizeGroupPrimaryOwner($request->user(), $group);

        $validated = $request->validate([
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'email' => ['nullable', 'email'],
        ]);

        $collaborator = $this->resolveInstructorTarget($validated['user_id'] ?? null, $validated['email'] ?? null);
        if (! $collaborator || $collaborator->id === $group->teacher_id) {
            return back()->with('error', 'Select another active teacher/instructor to co-manage this group.');
        }

        $group->collaborators()->syncWithoutDetaching([
            $collaborator->id => [
                'added_by' => $request->user()->id,
                'role' => 'co_teacher',
            ],
        ]);

        UserNotification::notifyUser(
            userId: $collaborator->id,
            type: 'co_teacher_added',
            titleEn: "Added as Co-Teacher in Group \"{$group->name}\"",
            titleAr: "تمت إضافتك كمعلم مشارك في مجموعة «{$group->name}»",
            bodyEn: "{$request->user()->name} added you as a co-teacher to manage this group.",
            bodyAr: "أضافك {$request->user()->name} كمعلم مشارك لإدارة هذه المجموعة.",
            actionUrl: "/teacher/groups/{$group->id}",
            metadata: ['group_id' => $group->id],
        );

        AuditLogger::record(
            $request->user(),
            'group.co_teacher_added',
            $group,
            "{$group->name} -> {$collaborator->email}",
            ['collaborator_id' => $collaborator->id],
            $request
        );

        return back()->with('success', "{$collaborator->name} added as a group co-teacher.");
    }

    public function removeGroupCollaborator(Request $request, Group $group, User $user): RedirectResponse
    {
        $this->authorizeGroupPrimaryOwner($request->user(), $group);

        $group->collaborators()->detach($user->id);

        AuditLogger::record(
            $request->user(),
            'group.co_teacher_removed',
            $group,
            "{$group->name} -> {$user->email}",
            ['collaborator_id' => $user->id],
            $request
        );

        return back()->with('success', "{$user->name} removed from group co-teachers.");
    }

    public function toggleQuestionShared(Request $request, Question $question): RedirectResponse
    {
        $question->loadMissing('exam');
        abort_unless($question->exam !== null, 404);
        $actor = $request->user();
        $this->authorizeExamOwner($actor, $question->exam);

        $enabling = ! $question->is_shared;
        if ($enabling) {
            $isAdmin = $actor->isAdmin();
            $question->update([
                'is_shared' => true,
                'shared_status' => $isAdmin ? 'approved' : 'pending',
                'shared_reviewed_by' => $isAdmin ? $actor->id : null,
                'shared_reviewed_at' => $isAdmin ? now() : null,
                'shared_rejection_reason' => null,
            ]);

            return back()->with(
                'success',
                $isAdmin
                    ? 'Question shared and published to the institution question bank.'
                    : 'Question submitted to the Shared Question Bank for administrator review.'
            );
        }

        $question->update([
            'is_shared' => false,
            'shared_status' => 'none',
            'shared_reviewed_by' => null,
            'shared_reviewed_at' => null,
            'shared_rejection_reason' => null,
        ]);

        return back()->with('success', 'Question removed from the shared institution bank.');
    }

    public function aiGenerateDrafts(Request $request, AiQuestionGeneratorService $generator): JsonResponse
    {
        $user = $request->user();
        abort_unless($user?->isInstructor(), 403);

        $validated = $request->validate([
            'title' => ['nullable', 'string', 'max:250'],
            'description' => ['nullable', 'string', 'max:5000'],
            'topic_id' => ['nullable', 'integer', 'exists:topics,id'],
            'topic' => ['nullable', 'string', 'max:250'],
            'adaptive_mode' => ['nullable', Rule::in(['irt_3pl', 'irt_2pl'])],
            'source_text' => ['nullable', 'string', 'max:25000'],
            'source_file' => ['nullable', 'file', 'mimes:txt,md,csv,json,pdf,docx', 'max:5120'],
            'question_type' => ['nullable', Rule::in([...Question::SUPPORTED_TYPES, 'mixed'])],
            'question_types' => ['nullable', 'array', 'min:1'],
            'question_types.*' => ['string', Rule::in(Question::SUPPORTED_TYPES)],
            'count' => ['nullable', 'integer', 'min:1', 'max:20'],
            'difficulty_profile' => ['nullable', Rule::in(['adaptive_mix', 'easy', 'medium', 'hard'])],
            'language' => ['nullable', Rule::in(['auto', 'en', 'ar'])],
        ]);

        $sourceText = $this->extractAiSourceText($request, (string) ($validated['source_text'] ?? ''));
        $topicName = ! empty($validated['topic_id'])
            ? (string) (Topic::query()->whereKey($validated['topic_id'])->value('name') ?? '')
            : '';

        $examTitle = trim((string) ($validated['title'] ?? ''));
        $examDescription = trim((string) ($validated['description'] ?? ''));
        $topicPrompt = trim((string) ($validated['topic'] ?? ''));

        if ($examTitle === '' && $examDescription === '' && $topicPrompt === '' && $topicName === '' && $sourceText === '') {
            throw ValidationException::withMessages([
                'title' => 'Please enter an exam title, description, topic, or lesson notes before generating questions.',
            ]);
        }

        try {
            $result = $generator->generate(
                exam: null,
                topicPrompt: $topicPrompt,
                sourceText: $sourceText,
                questionType: (string) ($validated['question_type'] ?? 'mixed'),
                count: (int) ($validated['count'] ?? 5),
                difficultyProfile: (string) ($validated['difficulty_profile'] ?? 'adaptive_mix'),
                language: (string) ($validated['language'] ?? 'auto'),
                examTitle: $examTitle,
                examDescription: $examDescription,
                adaptiveMode: (string) ($validated['adaptive_mode'] ?? 'irt_3pl'),
                questionTypes: $validated['question_types'] ?? [],
                topicName: $topicName,
                actor: $user,
            );
        } catch (AiGovernanceException $e) {
            return response()->json([
                'ok' => false,
                'message' => $e->getMessage(),
                'reason' => $e->reason,
            ], $e->statusCode);
        }

        return response()->json([
            'ok' => true,
            'provider' => $result['provider'],
            'drafts' => $result['drafts'],
        ]);
    }

    public function aiGenerateQuestions(Request $request, Exam $exam, AiQuestionGeneratorService $generator): JsonResponse
    {
        $this->authorizeExamOwner($request->user(), $exam);

        $validated = $request->validate([
            'topic' => ['required', 'string', 'max:250'],
            'source_text' => ['nullable', 'string', 'max:25000'],
            'source_file' => ['nullable', 'file', 'mimes:txt,md,csv,json,pdf,docx', 'max:5120'],
            'question_type' => ['nullable', Rule::in([...Question::SUPPORTED_TYPES, 'mixed'])],
            'question_types' => ['nullable', 'array', 'min:1'],
            'question_types.*' => ['string', Rule::in(Question::SUPPORTED_TYPES)],
            'count' => ['nullable', 'integer', 'min:1', 'max:20'],
            'difficulty_profile' => ['nullable', Rule::in(['adaptive_mix', 'easy', 'medium', 'hard'])],
            'language' => ['nullable', Rule::in(['auto', 'en', 'ar'])],
        ]);

        $sourceText = $this->extractAiSourceText($request, (string) ($validated['source_text'] ?? ''));

        try {
            $result = $generator->generate(
                exam: $exam,
                topicPrompt: $validated['topic'],
                sourceText: $sourceText,
                questionType: (string) ($validated['question_type'] ?? 'mcq'),
                count: (int) ($validated['count'] ?? 5),
                difficultyProfile: (string) ($validated['difficulty_profile'] ?? 'adaptive_mix'),
                language: (string) ($validated['language'] ?? 'auto'),
                questionTypes: $validated['question_types'] ?? [],
                actor: $request->user(),
            );
        } catch (AiGovernanceException $e) {
            return response()->json([
                'ok' => false,
                'message' => $e->getMessage(),
                'reason' => $e->reason,
            ], $e->statusCode);
        }

        return response()->json([
            'ok' => true,
            'provider' => $result['provider'],
            'drafts' => $result['drafts'],
        ]);
    }

    public function aiApproveQuestions(Request $request, Exam $exam): RedirectResponse
    {
        $this->authorizeExamOwner($request->user(), $exam);

        $validated = $request->validate([
            'questions' => ['required', 'array', 'min:1', 'max:20'],
            'questions.*.question_type' => ['required', Rule::in(Question::SUPPORTED_TYPES)],
            'questions.*.stem' => ['required', 'string', 'max:3000'],
            'questions.*.option_a' => ['nullable', 'string', 'max:500'],
            'questions.*.option_b' => ['nullable', 'string', 'max:500'],
            'questions.*.option_c' => ['nullable', 'string', 'max:500'],
            'questions.*.option_d' => ['nullable', 'string', 'max:500'],
            'questions.*.correct_option' => ['nullable', 'string', 'max:1000'],
            'questions.*.correct_options' => ['nullable', 'array'],
            'questions.*.expected_number' => ['nullable', 'numeric'],
            'questions.*.numeric_tolerance' => ['nullable', 'numeric', 'min:0'],
            'questions.*.numeric_unit' => ['nullable', 'string', 'max:40'],
            'questions.*.accepted_answers' => ['nullable', 'string', 'max:2000'],
            'questions.*.case_sensitive' => ['nullable', 'boolean'],
            'questions.*.ordering_items' => ['nullable', 'array', 'max:8'],
            'questions.*.ordering_items.*' => ['nullable', 'string', 'max:400'],
            'questions.*.matching_pairs' => ['nullable', 'array', 'max:8'],
            'questions.*.matching_pairs.*.left' => ['nullable', 'string', 'max:400'],
            'questions.*.matching_pairs.*.right' => ['nullable', 'string', 'max:400'],
            'questions.*.essay_rubric' => ['nullable', 'string', 'max:3000'],
            'questions.*.essay_max_points' => ['nullable', 'numeric', 'min:1', 'max:100'],
            'questions.*.essay_pass_threshold' => ['nullable', 'integer', 'min:1', 'max:100'],
            'questions.*.essay_sample_answer' => ['nullable', 'string', 'max:3000'],
            'questions.*.explanation' => ['nullable', 'string', 'max:2000'],
            'questions.*.difficulty' => ['required', 'numeric', 'min:-3.0', 'max:3.0'],
            'questions.*.discrimination' => ['required', 'numeric', 'min:0.3', 'max:2.5'],
            'questions.*.guessing' => ['required', 'numeric', 'min:0.0', 'max:0.5'],
            'questions.*.is_shared' => ['nullable', 'boolean'],
        ]);

        $createdCount = 0;
        $actor = $request->user();
        DB::transaction(function () use ($exam, $validated, $actor, &$createdCount): void {
            foreach ($validated['questions'] as $rawItem) {
                $attributes = $this->buildQuestionPayloadFromInput([
                    ...$rawItem,
                    'topic_id' => $exam->topic_id,
                    'is_active' => true,
                ], $exam->topic_id);
                $isShared = (bool) ($rawItem['is_shared'] ?? false);
                $attributes['is_shared'] = $isShared;
                $attributes['shared_status'] = $isShared ? ($actor->isAdmin() ? 'approved' : 'pending') : 'none';
                if ($isShared && $actor->isAdmin()) {
                    $attributes['shared_reviewed_by'] = $actor->id;
                    $attributes['shared_reviewed_at'] = now();
                }

                $exam->questions()->create($attributes);
                $createdCount++;
            }
        });

        AuditLogger::record(
            $request->user(),
            'exam.ai_questions_approved',
            $exam,
            "{$exam->title} (+{$createdCount})",
            ['count' => $createdCount],
            $request
        );

        return back()->with('success', "Approved and added {$createdCount} AI-generated question(s) to the exam.");
    }

    private function extractAiSourceText(Request $request, string $baseText = ''): string
    {
        $sourceText = trim($baseText);
        if ($request->hasFile('source_file')) {
            $extractor = app(DocumentTextExtractor::class);
            $uploadedContent = $extractor->extractFromUploadedFile($request->file('source_file'));
            if ($uploadedContent !== '') {
                $sourceText = trim($sourceText."\n\n".$uploadedContent);
            }
        }

        return $sourceText;
    }

    private function resolveInstructorTarget(?int $userId, ?string $email): ?User
    {
        $query = User::query()
            ->whereIn('role', ['instructor', 'teacher', 'admin'])
            ->where('is_active', true);

        if ($userId) {
            return $query->find($userId);
        }

        if ($email && trim($email) !== '') {
            return $query->where('email', trim($email))->first();
        }

        return null;
    }

    private function authorizeGroupOwner(?User $user, Group $group): void
    {
        abort_unless($group->isManagedBy($user), 403);
    }

    private function authorizeGroupPrimaryOwner(?User $user, Group $group): void
    {
        abort_unless(
            $user !== null && ($user->isAdmin() || ($user->isInstructor() && $group->teacher_id === $user->id)),
            403
        );
    }

    /**
     * @return array<int, int>
     */
    private function scopedExamIdsFor(User $user): array
    {
        return Exam::query()->managedBy($user)->pluck('id')->all();
    }

    /**
     * @param  array<int, int>  $scopedExamIds
     * @return array<string, int>
     */
    private function buildSidebarCounts(User $user, array $scopedExamIds, ?int $groupsCount = null): array
    {
        $studentsCountQuery = User::query()->where('role', 'student');
        if (! $user->isAdmin()) {
            $studentsCountQuery->where(function ($q) use ($user): void {
                $q->where('created_by_teacher_id', $user->id)
                    ->orWhereHas('groups', fn ($gq) => $gq->managedBy($user));
            });
        }

        if ($groupsCount === null) {
            $groupsCount = Group::query()->managedBy($user)->count();
        }

        return [
            'exams' => count($scopedExamIds),
            'questions' => Question::query()->whereIn('exam_id', $scopedExamIds)->count(),
            'attempts' => ExamAttempt::query()->whereIn('exam_id', $scopedExamIds)->count(),
            'live' => ExamAttempt::query()->whereIn('exam_id', $scopedExamIds)->where('status', 'in_progress')->count(),
            'open_reports' => QuestionReport::query()->whereIn('exam_id', $scopedExamIds)->where('status', 'open')->count(),
            'pending_grading' => ! empty($scopedExamIds)
                ? AttemptAnswer::query()
                    ->where('grading_status', 'pending')
                    ->whereHas('attempt', fn ($aq) => $aq->whereIn('exam_id', $scopedExamIds))
                    ->count()
                : 0,
            'students' => $studentsCountQuery->count(),
            'groups' => $groupsCount,
        ];
    }

    /**
     * @param  Collection<int, Group>  $groupModels
     * @param  array<int, int>  $scopedExamIds
     * @return Collection<int, array<string, mixed>>
     */
    private function formatGroupCollection(Collection $groupModels, array $scopedExamIds, ?User $viewer = null): Collection
    {
        $allMemberIds = $groupModels
            ->flatMap(fn (Group $g) => $g->members->pluck('id'))
            ->unique()
            ->values();

        $allAssignedExamIds = $groupModels
            ->flatMap(fn (Group $g) => $g->assignments->pluck('exam_id'))
            ->unique()
            ->values();

        $completedByExamAndStudent = [];
        if ($allMemberIds->isNotEmpty() && $allAssignedExamIds->isNotEmpty()) {
            ExamAttempt::query()
                ->whereIn('user_id', $allMemberIds)
                ->whereIn('exam_id', $allAssignedExamIds)
                ->where('is_practice', false)
                ->where('status', '!=', 'in_progress')
                ->get(['exam_id', 'user_id'])
                ->each(function (ExamAttempt $att) use (&$completedByExamAndStudent): void {
                    $completedByExamAndStudent[$att->exam_id][$att->user_id] = true;
                });
        }

        $memberAttemptSummary = [];
        if ($allMemberIds->isNotEmpty() && ! empty($scopedExamIds)) {
            ExamAttempt::query()
                ->whereIn('user_id', $allMemberIds)
                ->whereIn('exam_id', $scopedExamIds)
                ->where('is_practice', false)
                ->where('status', '!=', 'in_progress')
                ->selectRaw('user_id, COUNT(*) as attempts_count, AVG(final_score) as avg_score')
                ->groupBy('user_id')
                ->get()
                ->each(function ($row) use (&$memberAttemptSummary): void {
                    $memberAttemptSummary[$row->user_id] = [
                        'attempts_count' => (int) $row->attempts_count,
                        'avg_score' => $row->avg_score !== null ? round((float) $row->avg_score, 1) : null,
                    ];
                });
        }

        return $groupModels->map(function (Group $g) use ($completedByExamAndStudent, $memberAttemptSummary, $viewer): array {
            $studentIds = $g->members->where('role', 'student')->pluck('id');

            return [
                'id' => $g->id,
                'name' => $g->name,
                'code' => $g->code,
                'description' => $g->description,
                'color' => $g->color,
                'teacher_id' => $g->teacher_id,
                'teacher' => $g->teacher,
                'is_primary_owner' => $viewer ? ($viewer->isAdmin() || $g->teacher_id === $viewer->id) : false,
                'collaborators' => ($g->relationLoaded('collaborators') ? $g->collaborators : collect())
                    ->map(fn (User $c): array => [
                        'id' => $c->id,
                        'name' => $c->name,
                        'email' => $c->email,
                        'role' => $c->pivot?->role ?? 'co_teacher',
                    ])
                    ->values(),
                'is_active' => $g->is_active,
                'members_count' => $g->members_count,
                'students_count' => $g->students_count,
                'assignments_count' => $g->assignments_count,
                'members' => $g->members->map(function (User $m) use ($memberAttemptSummary): array {
                    $summary = $memberAttemptSummary[$m->id] ?? ['attempts_count' => 0, 'avg_score' => null];

                    return [
                        'id' => $m->id,
                        'name' => $m->name,
                        'email' => $m->email,
                        'role' => $m->role,
                        'headline' => $m->headline,
                        'avatar_url' => $m->avatarUrl(),
                        'is_active' => $m->is_active,
                        'must_change_password' => $m->must_change_password,
                        'joined_at' => $m->pivot?->joined_at,
                        'attempts_count' => $summary['attempts_count'],
                        'avg_score' => $summary['avg_score'],
                    ];
                })->values(),
                'assignments' => $g->assignments->map(function (ExamAssignment $assignment) use ($studentIds, $completedByExamAndStudent): array {
                    $completedStudents = $studentIds->filter(
                        fn ($studentId) => isset($completedByExamAndStudent[$assignment->exam_id][$studentId])
                    )->count();

                    return [
                        'id' => $assignment->id,
                        'exam_id' => $assignment->exam_id,
                        'exam' => $assignment->exam,
                        'due_at' => $assignment->due_at?->toIso8601String(),
                        'notes' => $assignment->notes,
                        'completed_students' => $completedStudents,
                        'total_students' => $studentIds->count(),
                    ];
                })->values(),
            ];
        });
    }

    private function authorizeExamOwner(?User $user, Exam $exam): void
    {
        abort_unless($exam->isManagedBy($user), 403);
    }

    private function authorizeExamPrimaryOwner(?User $user, Exam $exam): void
    {
        abort_unless(
            $user !== null && ($user->isAdmin() || ($user->isInstructor() && $exam->creator_id === $user->id)),
            403
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function validateExam(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'topic_id' => ['nullable', 'exists:topics,id'],
            'description' => ['required', 'string', 'max:2000'],
            'status' => ['required', Rule::in(['draft', 'published', 'archived'])],
            'visibility' => ['nullable', Rule::in(Exam::VISIBILITIES)],
            'adaptive_mode' => ['required', Rule::in(['irt_3pl', 'irt_2pl'])],
            'selection_strategy' => ['nullable', Rule::in(Exam::SELECTION_STRATEGIES)],
            'randomesque_k' => ['nullable', 'integer', 'min:2', 'max:10'],
            'content_blueprint' => ['nullable', 'array', 'max:30'],
            'content_blueprint.*.topic_id' => ['required', 'integer', 'exists:topics,id'],
            'content_blueprint.*.weight_percent' => ['required', 'numeric', 'min:0', 'max:100'],
            'content_blueprint.*.min_items' => ['nullable', 'integer', 'min:0', 'max:80'],
            'content_blueprint.*.max_items' => ['nullable', 'integer', 'min:0', 'max:80'],
            'min_questions' => ['required', 'integer', 'min:1', 'max:50'],
            'max_questions' => ['required', 'integer', 'gte:min_questions', 'max:80'],
            'target_se' => ['required', 'numeric', 'min:0.15', 'max:0.85'],
            'initial_theta' => ['required', 'numeric', 'min:-2.5', 'max:2.5'],
            'passing_theta' => ['required', 'numeric', 'min:-2.5', 'max:2.5'],
            'time_limit_minutes' => ['required', 'integer', 'min:1', 'max:240'],
            'show_feedback_immediately' => ['boolean'],
            'practice_enabled' => ['boolean'],
            'starts_at' => ['nullable', 'date'],
            'closes_at' => $request->filled('starts_at') ? ['nullable', 'date', 'after:starts_at'] : ['nullable', 'date'],
            'max_attempts' => ['nullable', 'integer', 'min:1', 'max:50'],
            'shuffle_options' => ['boolean'],
            'proctoring_enabled' => ['boolean'],
            'require_fullscreen' => ['boolean'],
            'max_violations' => ['nullable', 'integer', 'min:1', 'max:25'],
            'require_webcam' => ['boolean'],
            'webcam_interval_seconds' => ['nullable', 'integer', 'min:15', 'max:300'],
            'access_pin' => ['nullable', 'string', 'max:32'],
            'requires_voucher' => ['boolean'],
            'access_price' => ['nullable', 'numeric', 'min:0', 'max:99999.99'],
            'access_currency' => ['nullable', 'string', 'max:10'],
            'hide_results_until_close' => ['boolean'],
            'auto_reminders_enabled' => ['boolean'],
        ]);
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function enforceExamProRules(User $user, array $validated): void
    {
        $entitlements = app(PlanEntitlementService::class);

        if (! empty($validated['require_webcam']) && ! $entitlements->canUseFeature($user, 'proctoring_lockdown')) {
            throw ValidationException::withMessages([
                'require_webcam' => 'Webcam snapshot proctoring requires a Pro subscription.',
            ]);
        }

        if (! empty($validated['requires_voucher']) && ! $entitlements->canUseFeature($user, 'paid_exam_vouchers')) {
            throw ValidationException::withMessages([
                'requires_voucher' => 'Paid exam vouchers require a Pro subscription.',
            ]);
        }
    }

    /**
     * @param  array<string, mixed>  $validated
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function buildExamAttributes(array $validated, array $overrides = []): array
    {
        $pin = isset($validated['access_pin']) ? trim((string) $validated['access_pin']) : '';

        $blueprint = null;
        if (! empty($validated['content_blueprint']) && is_array($validated['content_blueprint'])) {
            $cleaned = [];
            foreach ($validated['content_blueprint'] as $row) {
                $tid = (int) ($row['topic_id'] ?? 0);
                if ($tid <= 0) {
                    continue;
                }
                $minItems = isset($row['min_items']) && $row['min_items'] !== '' && $row['min_items'] !== null
                    ? max(0, (int) $row['min_items'])
                    : null;
                $maxItems = isset($row['max_items']) && $row['max_items'] !== '' && $row['max_items'] !== null
                    ? max(0, (int) $row['max_items'])
                    : null;
                if ($minItems !== null && $maxItems !== null && $maxItems < $minItems) {
                    $maxItems = $minItems;
                }
                $cleaned[$tid] = [
                    'topic_id' => $tid,
                    'weight_percent' => round(max(0.0, min(100.0, (float) ($row['weight_percent'] ?? 0))), 1),
                    'min_items' => $minItems,
                    'max_items' => $maxItems,
                ];
            }
            $blueprint = ! empty($cleaned) ? array_values($cleaned) : null;
        }

        return [
            ...$validated,
            'visibility' => $validated['visibility'] ?? Exam::VISIBILITY_PUBLIC,
            'selection_strategy' => $validated['selection_strategy'] ?? Exam::SELECTION_DETERMINISTIC,
            'randomesque_k' => max(2, min(10, (int) ($validated['randomesque_k'] ?? 3))),
            'content_blueprint' => $blueprint,
            'show_feedback_immediately' => (bool) ($validated['show_feedback_immediately'] ?? false),
            'practice_enabled' => (bool) ($validated['practice_enabled'] ?? false),
            'shuffle_options' => (bool) ($validated['shuffle_options'] ?? false),
            'proctoring_enabled' => (bool) ($validated['proctoring_enabled'] ?? false),
            'require_fullscreen' => (bool) ($validated['require_fullscreen'] ?? false),
            'max_violations' => ! empty($validated['max_violations']) ? (int) $validated['max_violations'] : null,
            'require_webcam' => (bool) ($validated['require_webcam'] ?? false),
            'webcam_interval_seconds' => max(15, min(300, (int) ($validated['webcam_interval_seconds'] ?? 60))),
            'access_pin' => $pin !== '' ? $pin : null,
            'requires_voucher' => (bool) ($validated['requires_voucher'] ?? false),
            'access_price' => isset($validated['access_price']) && $validated['access_price'] !== '' ? round((float) $validated['access_price'], 2) : null,
            'access_currency' => ! empty($validated['access_currency']) ? strtoupper(trim((string) $validated['access_currency'])) : 'USD',
            'hide_results_until_close' => (bool) ($validated['hide_results_until_close'] ?? false),
            'auto_reminders_enabled' => array_key_exists('auto_reminders_enabled', $validated) ? (bool) $validated['auto_reminders_enabled'] : true,
            ...$overrides,
        ];
    }

    /**
     * Aggregate topic-level accuracy and difficulty across completed attempt IDs.
     *
     * @param  array<int, int>  $attemptIds
     * @return Collection<int, array<string, mixed>>
     */
    private function buildTopicMastery(array $attemptIds): Collection
    {
        if (empty($attemptIds)) {
            return collect();
        }

        return AttemptAnswer::query()
            ->whereIn('attempt_id', $attemptIds)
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
     * Compare cohort performance across teacher groups on scoped exams.
     *
     * @param  Collection<int, Group>  $groupModels
     * @param  array<int, int>  $examIds
     * @return Collection<int, array<string, mixed>>
     */
    private function buildGroupComparison(Collection $groupModels, array $examIds): Collection
    {
        if ($groupModels->isEmpty()) {
            return collect();
        }

        $groupModels->loadMissing('members:id,role');

        $allStudentIds = $groupModels
            ->flatMap(fn (Group $g) => $g->members->where('role', 'student')->pluck('id'))
            ->unique()
            ->values()
            ->all();

        $attemptsByUserId = collect();
        if (! empty($allStudentIds) && ! empty($examIds)) {
            $attemptsByUserId = ExamAttempt::query()
                ->whereIn('user_id', $allStudentIds)
                ->whereIn('exam_id', $examIds)
                ->where('is_practice', false)
                ->where('status', '!=', 'in_progress')
                ->get(['id', 'user_id', 'final_score', 'current_theta', 'passed'])
                ->groupBy('user_id');
        }

        return $groupModels->map(function (Group $g) use ($attemptsByUserId): array {
            $studentIds = $g->members->where('role', 'student')->pluck('id');
            $groupAttempts = $studentIds->flatMap(
                fn ($id) => $attemptsByUserId->get($id, collect())
            );
            $totalAttempts = $groupAttempts->count();
            $passedAttempts = $groupAttempts->where('passed', true)->count();

            return [
                'id' => $g->id,
                'name' => $g->name,
                'code' => $g->code,
                'color' => $g->color,
                'students_count' => $studentIds->count(),
                'attempts_count' => $totalAttempts,
                'passed_count' => $passedAttempts,
                'pass_rate' => $totalAttempts > 0 ? round(($passedAttempts / $totalAttempts) * 100, 1) : null,
                'avg_score' => $totalAttempts > 0 ? round((float) $groupAttempts->avg('final_score'), 1) : null,
                'avg_theta' => $totalAttempts > 0 ? round((float) $groupAttempts->avg('current_theta'), 2) : null,
            ];
        })->values();
    }

    /**
     * @return array<string, mixed>
     */
    private function validateQuestion(Request $request, ?Question $existing = null): array
    {
        $questionType = $request->input('question_type', 'mcq');
        $isChoice = in_array($questionType, ['mcq', 'true_false', 'multi_select'], true);

        $rules = [
            'topic_id' => ['nullable', 'exists:topics,id'],
            'question_type' => ['nullable', Rule::in(Question::SUPPORTED_TYPES)],
            'stem' => ['required', 'string', 'max:3000'],
            'code_snippet' => ['nullable', 'string', 'max:5000'],
            'image' => ['nullable', 'image', 'max:2048'],
            'remove_image' => ['nullable', 'boolean'],
            'audio' => ['nullable', 'file', 'mimes:mp3,wav,ogg,m4a,webm', 'max:5120'],
            'remove_audio' => ['nullable', 'boolean'],
            'option_a' => $isChoice ? ['required', 'string', 'max:500'] : ['nullable', 'string', 'max:500'],
            'option_b' => $isChoice ? ['required', 'string', 'max:500'] : ['nullable', 'string', 'max:500'],
            'option_c' => ($isChoice && $questionType !== 'true_false') ? ['required', 'string', 'max:500'] : ['nullable', 'string', 'max:500'],
            'option_d' => ($isChoice && $questionType !== 'true_false') ? ['required', 'string', 'max:500'] : ['nullable', 'string', 'max:500'],
            'correct_option' => ['nullable', 'string', 'max:1000'],
            'correct_options' => ['nullable', 'array', 'max:4'],
            'correct_options.*' => ['string', Rule::in(['a', 'b', 'c', 'd'])],
            'expected_number' => $questionType === 'numeric' ? ['required', 'numeric'] : ['nullable', 'numeric'],
            'numeric_tolerance' => ['nullable', 'numeric', 'min:0'],
            'numeric_unit' => ['nullable', 'string', 'max:40'],
            'accepted_answers' => $questionType === 'short_answer' ? ['required', 'string', 'max:2000'] : ['nullable', 'string', 'max:2000'],
            'case_sensitive' => ['nullable', 'boolean'],
            'ordering_items' => $questionType === 'ordering' ? ['required', 'array', 'min:2', 'max:8'] : ['nullable', 'array', 'max:8'],
            'ordering_items.*' => ['nullable', 'string', 'max:400'],
            'matching_pairs' => $questionType === 'matching' ? ['required', 'array', 'min:2', 'max:8'] : ['nullable', 'array', 'max:8'],
            'matching_pairs.*.left' => ['nullable', 'string', 'max:400'],
            'matching_pairs.*.right' => ['nullable', 'string', 'max:400'],
            'essay_rubric' => ['nullable', 'string', 'max:3000'],
            'essay_max_points' => ['nullable', 'numeric', 'min:1', 'max:100'],
            'essay_pass_threshold' => ['nullable', 'integer', 'min:1', 'max:100'],
            'essay_sample_answer' => ['nullable', 'string', 'max:3000'],
            'explanation' => ['nullable', 'string', 'max:2000'],
            'hint' => ['nullable', 'string', 'max:1000'],
            'difficulty' => ['required', 'numeric', 'min:-3.0', 'max:3.0'],
            'discrimination' => ['required', 'numeric', 'min:0.3', 'max:2.5'],
            'guessing' => ['required', 'numeric', 'min:0.0', 'max:0.5'],
            'is_active' => ['boolean'],
        ];

        $validated = $request->validate($rules);

        $imagePath = $existing?->image_path;
        if ($request->hasFile('image')) {
            MediaStorage::deletePublicFileIfUnreferenced(
                $imagePath,
                fn (string $p): bool => Question::withTrashed()->where('image_path', $p)->where('id', '!=', $existing?->id ?? 0)->doesntExist()
            );
            $imagePath = $request->file('image')->store('question-images', 'public');
        } elseif ($request->boolean('remove_image') && $imagePath) {
            MediaStorage::deletePublicFileIfUnreferenced(
                $imagePath,
                fn (string $p): bool => Question::withTrashed()->where('image_path', $p)->where('id', '!=', $existing?->id ?? 0)->doesntExist()
            );
            $imagePath = null;
        }

        $audioPath = $existing?->audio_path;
        if ($request->hasFile('audio')) {
            MediaStorage::deletePublicFileIfUnreferenced(
                $audioPath,
                fn (string $p): bool => Question::withTrashed()->where('audio_path', $p)->where('id', '!=', $existing?->id ?? 0)->doesntExist()
            );
            $audioPath = $request->file('audio')->store('question-audio', 'public');
        } elseif ($request->boolean('remove_audio') && $audioPath) {
            MediaStorage::deletePublicFileIfUnreferenced(
                $audioPath,
                fn (string $p): bool => Question::withTrashed()->where('audio_path', $p)->where('id', '!=', $existing?->id ?? 0)->doesntExist()
            );
            $audioPath = null;
        }

        return [
            ...$this->buildQuestionPayloadFromInput($validated),
            'image_path' => $imagePath,
            'audio_path' => $audioPath,
        ];
    }

    /**
     * Normalize any of the 7 supported question types into database-ready attributes.
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    private function buildQuestionPayloadFromInput(array $input, ?int $defaultTopicId = null): array
    {
        $resolvedType = (string) ($input['question_type'] ?? 'mcq');
        if (! in_array($resolvedType, Question::SUPPORTED_TYPES, true)) {
            $resolvedType = 'mcq';
        }

        $options = [];
        $answerConfig = null;
        $correctOption = '';

        if ($resolvedType === 'numeric') {
            $expected = Question::normalizeNumericString((string) ($input['expected_number'] ?? $input['correct_option'] ?? ''));
            if ($expected === '' || ! is_numeric($expected)) {
                throw ValidationException::withMessages([
                    'expected_number' => 'Please enter a valid expected numeric answer.',
                ]);
            }
            $tolerance = max(0.0, (float) ($input['numeric_tolerance'] ?? 0.0));
            $unit = trim((string) ($input['numeric_unit'] ?? ''));
            $answerConfig = [
                'expected_number' => (float) $expected,
                'tolerance' => $tolerance,
                'unit' => $unit !== '' ? $unit : null,
            ];
            $correctOption = (string) $expected;
        } elseif ($resolvedType === 'short_answer') {
            $rawAccepted = (string) ($input['accepted_answers'] ?? $input['correct_option'] ?? '');
            $accepted = collect(preg_split('/\r?\n|\|/', $rawAccepted) ?: [])
                ->map(fn (string $v): string => preg_replace('/\s+/u', ' ', trim($v)) ?? '')
                ->filter(fn (string $v): bool => $v !== '')
                ->unique()
                ->values()
                ->all();

            if ($accepted === []) {
                throw ValidationException::withMessages([
                    'accepted_answers' => 'Provide at least one accepted short answer.',
                ]);
            }

            $answerConfig = [
                'accepted_answers' => $accepted,
                'case_sensitive' => (bool) ($input['case_sensitive'] ?? false),
            ];
            $correctOption = $accepted[0];
        } elseif ($resolvedType === 'ordering') {
            $items = collect($input['ordering_items'] ?? [])
                ->map(fn ($v): string => trim((string) $v))
                ->filter(fn (string $v): bool => $v !== '')
                ->values();

            if ($items->count() < 2) {
                throw ValidationException::withMessages([
                    'ordering_items' => 'Ordering questions require at least 2 items.',
                ]);
            }

            $options = $items->map(fn (string $text, int $idx): array => [
                'id' => (string) ($idx + 1),
                'text' => $text,
            ])->all();
            $correctOption = collect($options)->pluck('id')->implode(',');
        } elseif ($resolvedType === 'matching') {
            $rawPairs = collect($input['matching_pairs'] ?? [])
                ->map(fn ($pair): array => [
                    'left' => trim((string) ($pair['left'] ?? '')),
                    'right' => trim((string) ($pair['right'] ?? '')),
                ])
                ->filter(fn (array $pair): bool => $pair['left'] !== '' && $pair['right'] !== '')
                ->values();

            if ($rawPairs->count() < 2) {
                throw ValidationException::withMessages([
                    'matching_pairs' => 'Matching questions require at least 2 complete left/right pairs.',
                ]);
            }

            $pairs = $rawPairs->map(fn (array $pair, int $idx): array => [
                'id' => (string) ($idx + 1),
                'left' => $pair['left'],
                'right_id' => 'r'.($idx + 1),
                'right' => $pair['right'],
            ])->all();

            $options = collect($pairs)->map(fn (array $pair): array => [
                'id' => $pair['id'],
                'text' => $pair['left'],
            ])->all();

            $answerConfig = ['pairs' => $pairs];
            $correctOption = collect($pairs)
                ->map(fn (array $pair): string => "{$pair['id']}:{$pair['right_id']}")
                ->implode(',');
        } elseif ($resolvedType === 'essay') {
            $rubric = trim((string) ($input['essay_rubric'] ?? ''));
            $maxPoints = isset($input['essay_max_points']) && is_numeric($input['essay_max_points'])
                ? round(max(1.0, min(100.0, (float) $input['essay_max_points'])), 2)
                : 10.0;
            $passThreshold = isset($input['essay_pass_threshold']) && is_numeric($input['essay_pass_threshold'])
                ? max(1, min(100, (int) $input['essay_pass_threshold']))
                : 60;
            $sampleAnswer = trim((string) ($input['essay_sample_answer'] ?? ''));

            $answerConfig = [
                'rubric' => $rubric !== '' ? $rubric : null,
                'max_points' => $maxPoints,
                'pass_threshold_percent' => $passThreshold,
                'sample_answer' => $sampleAnswer !== '' ? $sampleAnswer : null,
            ];
            $correctOption = 'manual_rubric';
        } else {
            $allowedKeys = $resolvedType === 'true_false' ? ['a', 'b'] : ['a', 'b', 'c', 'd'];
            $rawCorrect = ($resolvedType === 'multi_select' && ! empty($input['correct_options']))
                ? $input['correct_options']
                : ($input['correct_option'] ?? '');
            $normalizedCorrect = Question::normalizeSelection($rawCorrect);
            $pickedKeys = array_filter(explode(',', $normalizedCorrect));

            if ($pickedKeys === [] || array_diff($pickedKeys, $allowedKeys) !== []) {
                throw ValidationException::withMessages([
                    'correct_option' => 'Please select valid correct option(s).',
                ]);
            }

            if ($resolvedType !== 'multi_select' && count($pickedKeys) !== 1) {
                throw ValidationException::withMessages([
                    'correct_option' => 'Single-choice questions require exactly one correct option.',
                ]);
            }

            $options = $resolvedType === 'true_false'
                ? [
                    ['id' => 'a', 'text' => (string) ($input['option_a'] ?? 'True')],
                    ['id' => 'b', 'text' => (string) ($input['option_b'] ?? 'False')],
                ]
                : [
                    ['id' => 'a', 'text' => (string) ($input['option_a'] ?? '')],
                    ['id' => 'b', 'text' => (string) ($input['option_b'] ?? '')],
                    ['id' => 'c', 'text' => (string) ($input['option_c'] ?? '')],
                    ['id' => 'd', 'text' => (string) ($input['option_d'] ?? '')],
                ];
            $correctOption = $normalizedCorrect;
        }

        return [
            'topic_id' => $input['topic_id'] ?? $defaultTopicId,
            'question_type' => $resolvedType,
            'stem' => $input['stem'],
            'code_snippet' => ($input['code_snippet'] ?? '') !== '' ? $input['code_snippet'] : null,
            'options' => $options,
            'answer_config' => $answerConfig,
            'correct_option' => $correctOption,
            'explanation' => $input['explanation'] ?? null,
            'hint' => ($input['hint'] ?? '') !== '' ? trim((string) $input['hint']) : null,
            'difficulty' => $input['difficulty'],
            'discrimination' => $input['discrimination'],
            'guessing' => $input['guessing'],
            'is_active' => (bool) ($input['is_active'] ?? true),
        ];
    }
}
