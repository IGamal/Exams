<?php

namespace App\Http\Controllers;

use App\Models\AiUsageLog;
use App\Models\AttemptViolation;
use App\Models\AuditLog;
use App\Models\Certificate;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Group;
use App\Models\LoginHistory;
use App\Models\Question;
use App\Models\QuestionReport;
use App\Models\SiteSetting;
use App\Models\Topic;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\AdaptiveEngineService;
use App\Services\AiQuestionGeneratorService;
use App\Services\AuditLogger;
use App\Support\CsvExporter;
use App\Support\MediaStorage;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AdminController extends Controller
{
    public function index(Request $request, AdaptiveEngineService $engine, ?string $tab = null): Response
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $sessionCounts = collect();
        if (config('session.driver') === 'database') {
            $sessionTable = (string) config('session.table', 'sessions');
            if (Schema::hasTable($sessionTable)) {
                $sessionCounts = DB::table($sessionTable)
                    ->whereNotNull('user_id')
                    ->selectRaw('user_id, count(*) as total')
                    ->groupBy('user_id')
                    ->pluck('total', 'user_id');
            }
        }

        $users = User::query()
            ->with(['groups:id,name,color', 'subscriptionTier:id,name_en,name_ar,slug,is_pro,badge_color'])
            ->withCount(['createdExams', 'attempts', 'advisedGroups'])
            ->orderByDesc('id')
            ->get()
            ->map(fn (User $u): array => $this->mapUserRow($u, $sessionCounts));

        $usersPaginator = $this->buildFilteredUsersQuery($request)
            ->paginate(12, ['*'], 'users_page')
            ->withQueryString();
        $usersPage = $this->formatPaginator(
            $usersPaginator,
            $usersPaginator->getCollection()->map(fn (User $u): array => $this->mapUserRow($u, $sessionCounts))->all()
        );

        $pendingTeachers = User::query()
            ->with(['groups:id,name,color', 'subscriptionTier:id,name_en,name_ar,slug,is_pro,badge_color'])
            ->withCount(['createdExams', 'attempts', 'advisedGroups'])
            ->where('teacher_approval_status', 'pending')
            ->orderByDesc('id')
            ->get()
            ->map(fn (User $u): array => $this->mapUserRow($u, $sessionCounts))
            ->values();

        $topics = Topic::query()
            ->withCount(['exams', 'questions'])
            ->orderBy('name')
            ->get()
            ->map(fn (Topic $t) => [
                'id' => $t->id,
                'name' => $t->name,
                'slug' => $t->slug,
                'description' => $t->description,
                'color' => $t->color,
                'exams_count' => $t->exams_count,
                'questions_count' => $t->questions_count,
            ]);

        $exams = $this->baseExamQuery()
            ->orderByDesc('id')
            ->get()
            ->map(fn (Exam $exam): array => $this->mapExamRow($exam));

        $examsPaginator = $this->buildFilteredExamsQuery($request)
            ->paginate(12, ['*'], 'exams_page')
            ->withQueryString();
        $examsPage = $this->formatPaginator(
            $examsPaginator,
            $examsPaginator->getCollection()->map(fn (Exam $exam): array => $this->mapExamRow($exam))->all()
        );

        $recentAttempts = ExamAttempt::query()
            ->with(['user:id,name,email', 'exam:id,title,topic_id', 'exam.topic:id,name,color'])
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (ExamAttempt $a): array => $this->mapAttemptRow($a, $engine));

        $attemptsPaginator = $this->buildFilteredAttemptsQuery($request)
            ->paginate(15, ['*'], 'attempts_page')
            ->withQueryString();
        $attemptsPage = $this->formatPaginator(
            $attemptsPaginator,
            $attemptsPaginator->getCollection()->map(fn (ExamAttempt $a): array => $this->mapAttemptRow($a, $engine))->all()
        );

        $completedCount = ExamAttempt::query()->where('status', '!=', 'in_progress')->where('is_practice', false)->count();
        $passedCount = ExamAttempt::query()->where('passed', true)->where('is_practice', false)->count();
        $avgTheta = ExamAttempt::query()->where('status', '!=', 'in_progress')->where('is_practice', false)->avg('current_theta');

        $groups = Group::query()
            ->with('teacher:id,name,email')
            ->withCount([
                'members as active_members_count' => fn ($q) => $q->where('users.is_active', true),
                'members as members_count',
                'assignments as assignments_count',
            ])
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'color', 'teacher_id', 'is_active'])
            ->map(fn (Group $g): array => [
                'id' => $g->id,
                'name' => $g->name,
                'code' => $g->code,
                'color' => $g->color,
                'teacher_id' => $g->teacher_id,
                'is_active' => (bool) $g->is_active,
                'teacher' => $g->teacher,
                'active_members_count' => (int) $g->active_members_count,
                'members_count' => (int) $g->members_count,
                'assignments_count' => (int) $g->assignments_count,
            ]);

        $certificates = Certificate::query()
            ->with([
                'user:id,name,email',
                'exam:id,title,topic_id',
                'exam.topic:id,name,color',
            ])
            ->orderByDesc('id')
            ->get()
            ->map(fn (Certificate $cert): array => [
                'id' => $cert->id,
                'certificate_code' => $cert->certificate_code,
                'attempt_id' => $cert->attempt_id,
                'user_id' => $cert->user_id,
                'exam_id' => $cert->exam_id,
                'recipient_name' => $cert->recipient_name,
                'exam_title' => $cert->exam_title,
                'final_score' => (float) $cert->final_score,
                'theta' => (float) $cert->theta,
                'proficiency_band' => $cert->proficiency_band,
                'issued_at' => $cert->issued_at?->toIso8601String(),
                'revoked_at' => $cert->revoked_at?->toIso8601String(),
                'is_valid' => ! $cert->isRevoked(),
                'verification_url' => route('certificates.show', $cert->certificate_code),
                'user' => $cert->user,
                'topic' => $cert->exam?->topic,
            ]);

        $questionReports = QuestionReport::query()
            ->with([
                'question:id,exam_id,stem,question_type',
                'exam:id,title,creator_id',
                'exam.creator:id,name',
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

        $liveSessions = ExamAttempt::query()
            ->where('status', 'in_progress')
            ->with([
                'user:id,name,email,avatar_path',
                'exam:id,title,creator_id,max_questions,time_limit_minutes,proctoring_enabled,max_violations',
                'exam.creator:id,name',
                'violations' => fn ($q) => $q->limit(5),
            ])
            ->orderByDesc('last_violation_at')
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

        $recentViolations = AttemptViolation::query()
            ->with([
                'attempt:id,exam_id,user_id,status,violations_count,termination_reason',
                'attempt.user:id,name,email',
                'attempt.exam:id,title,proctoring_enabled,max_violations',
            ])
            ->orderByDesc('occurred_at')
            ->limit(100)
            ->get()
            ->map(fn (AttemptViolation $v): array => [
                'id' => $v->id,
                'attempt_id' => $v->attempt_id,
                'type' => $v->type,
                'details' => $v->details,
                'occurred_at' => $v->occurred_at?->toIso8601String(),
                'attempt' => $v->attempt ? [
                    'id' => $v->attempt->id,
                    'status' => $v->attempt->status,
                    'violations_count' => (int) $v->attempt->violations_count,
                    'termination_reason' => $v->attempt->termination_reason,
                    'candidate' => $v->attempt->user,
                    'exam' => $v->attempt->exam,
                ] : null,
            ]);

        $recentBroadcasts = AuditLog::query()
            ->with('actor:id,name,email')
            ->where('action', 'notification.broadcast')
            ->orderByDesc('id')
            ->limit(15)
            ->get()
            ->map(fn (AuditLog $log): array => [
                'id' => $log->id,
                'title_en' => $log->target_label,
                'title_ar' => $log->metadata['title_ar'] ?? $log->target_label,
                'audience' => $log->metadata['audience'] ?? 'all',
                'audience_label' => $log->metadata['audience_label'] ?? null,
                'recipients_count' => (int) ($log->metadata['recipients_count'] ?? 0),
                'action_url' => $log->metadata['action_url'] ?? null,
                'actor' => $log->actor?->name,
                'created_at' => $log->created_at?->toIso8601String(),
            ]);

        $openReportsCount = $questionReports->where('status', 'open')->count();
        $revokedCertificatesCount = $certificates->where('is_valid', false)->count();

        $kpis = [
            'total_users' => $users->count(),
            'admins_count' => $users->where('role', 'admin')->count(),
            'teachers_count' => $users->whereIn('role', ['instructor', 'teacher'])->count(),
            'students_count' => $users->where('role', 'student')->count(),
            'suspended_users_count' => $users->where('is_active', false)->count(),
            'unverified_users_count' => $users->where('email_verified', false)->count(),
            'pending_teachers_count' => $users->where('teacher_approval_status', 'pending')->count(),
            'groups_count' => $groups->count(),
            'topics_count' => $topics->count(),
            'total_exams' => $exams->count(),
            'published_exams' => $exams->where('status', 'published')->count(),
            'draft_exams' => $exams->where('status', 'draft')->count(),
            'archived_exams' => $exams->where('status', 'archived')->count(),
            'total_questions' => Question::query()->count(),
            'active_questions' => Question::query()->where('is_active', true)->count(),
            'total_attempts' => ExamAttempt::query()->count(),
            'completed_attempts' => $completedCount,
            'in_progress_attempts' => $liveSessions->count(),
            'pass_rate' => $completedCount > 0 ? round(($passedCount / $completedCount) * 100, 1) : 0.0,
            'avg_theta' => $avgTheta !== null ? round((float) $avgTheta, 2) : 0.0,
            'certificates_count' => $certificates->count(),
            'revoked_certificates_count' => $revokedCertificatesCount,
            'open_reports_count' => $openReportsCount,
            'total_reports_count' => $questionReports->count(),
            'recent_violations_count' => $recentViolations->count(),
        ];

        $settings = SiteSetting::current();

        $auditLogs = AuditLog::query()
            ->with('actor:id,name,email,role')
            ->orderByDesc('id')
            ->limit(120)
            ->get()
            ->map(fn (AuditLog $log): array => $this->mapAuditLogRow($log));

        $auditLogsPaginator = $this->buildFilteredAuditLogsQuery($request)
            ->paginate(20, ['*'], 'audit_page')
            ->withQueryString();
        $auditLogsPage = $this->formatPaginator(
            $auditLogsPaginator,
            $auditLogsPaginator->getCollection()->map(fn (AuditLog $log): array => $this->mapAuditLogRow($log))->all()
        );

        $requestedTab = $tab ?: $request->string('tab')->toString();
        $validTabs = [
            'overview',
            'users',
            'groups',
            'notifications',
            'topics',
            'exams',
            'attempts',
            'certificates',
            'moderation',
            'ai_governance',
            'subscriptions',
            'trash',
            'audit',
            'system',
            'settings',
        ];
        $initialTab = in_array($requestedTab, $validTabs, true) ? $requestedTab : 'overview';

        $sharedBankQueue = Question::query()
            ->where('is_shared', true)
            ->with(['exam:id,title,creator_id', 'exam.creator:id,name,email', 'topic:id,name,color', 'sharedReviewer:id,name'])
            ->orderByRaw("CASE shared_status WHEN 'pending' THEN 0 WHEN 'rejected' THEN 1 ELSE 2 END")
            ->orderByDesc('id')
            ->limit(60)
            ->get()
            ->map(fn (Question $q): array => [
                'id' => $q->id,
                'stem' => $q->stem,
                'question_type' => $q->question_type ?? 'mcq',
                'difficulty' => $q->difficulty,
                'shared_status' => $q->shared_status ?? 'none',
                'shared_rejection_reason' => $q->shared_rejection_reason,
                'shared_reviewed_at' => $q->shared_reviewed_at?->toIso8601String(),
                'reviewer_name' => $q->sharedReviewer?->name,
                'exam_title' => $q->exam?->title,
                'author_name' => $q->exam?->creator?->name,
                'author_email' => $q->exam?->creator?->email,
                'topic' => $q->topic,
                'created_at' => $q->created_at?->toIso8601String(),
            ]);

        $trashItems = [
            'users' => User::onlyTrashed()->latest('deleted_at')->limit(50)->get(['id', 'name', 'email', 'role', 'deleted_at'])
                ->map(fn (User $u): array => [
                    'id' => $u->id,
                    'title' => $u->name,
                    'subtitle' => "{$u->email} · {$u->role}",
                    'deleted_at' => $u->deleted_at?->toIso8601String(),
                ])->values(),
            'exams' => Exam::onlyTrashed()->with('creator:id,name')->latest('deleted_at')->limit(50)->get()
                ->map(fn (Exam $e): array => [
                    'id' => $e->id,
                    'title' => $e->title,
                    'subtitle' => ($e->creator?->name ? "{$e->creator->name} · " : '').$e->status,
                    'deleted_at' => $e->deleted_at?->toIso8601String(),
                ])->values(),
            'questions' => Question::onlyTrashed()->with('topic:id,name')->latest('deleted_at')->limit(50)->get()
                ->map(fn (Question $q): array => [
                    'id' => $q->id,
                    'title' => Str::limit(strip_tags((string) $q->stem), 100),
                    'subtitle' => ($q->question_type ?? 'mcq').($q->topic?->name ? " · {$q->topic->name}" : ''),
                    'deleted_at' => $q->deleted_at?->toIso8601String(),
                ])->values(),
            'groups' => Group::onlyTrashed()->with('teacher:id,name')->latest('deleted_at')->limit(50)->get()
                ->map(fn (Group $g): array => [
                    'id' => $g->id,
                    'title' => $g->name,
                    'subtitle' => "{$g->code}".($g->teacher?->name ? " · {$g->teacher->name}" : ''),
                    'deleted_at' => $g->deleted_at?->toIso8601String(),
                ])->values(),
        ];
        $trashCount = User::onlyTrashed()->count()
            + Exam::onlyTrashed()->count()
            + Question::onlyTrashed()->count()
            + Group::onlyTrashed()->count();

        $loginHistories = LoginHistory::query()
            ->with('user:id,name,role')
            ->orderByDesc('logged_in_at')
            ->limit(30)
            ->get()
            ->map(fn (LoginHistory $log): array => [
                'id' => $log->id,
                'user_id' => $log->user_id,
                'user_name' => $log->user?->name,
                'user_role' => $log->user?->role,
                'email' => $log->email,
                'ip_address' => $log->ip_address,
                'user_agent' => $log->user_agent,
                'status' => $log->status,
                'logged_in_at' => $log->logged_in_at?->toIso8601String(),
            ]);

        return Inertia::render('Admin/Index', [
            'initialTab' => $initialTab,
            'kpis' => [
                ...$kpis,
                'audit_logs' => AuditLog::query()->count(),
                'trash_count' => $trashCount,
                'pending_shared_count' => $sharedBankQueue->where('shared_status', 'pending')->count(),
            ],
            'users' => $users->values(),
            'usersPage' => $usersPage,
            'pendingTeachers' => $pendingTeachers,
            'groups' => $groups->values(),
            'topics' => $topics->values(),
            'exams' => $exams->values(),
            'examsPage' => $examsPage,
            'recentAttempts' => $recentAttempts,
            'attemptsPage' => $attemptsPage,
            'certificates' => $certificates->values(),
            'questionReports' => $questionReports->values(),
            'sharedBankQueue' => $sharedBankQueue->values(),
            'trashItems' => $trashItems,
            'loginHistories' => $loginHistories->values(),
            'aiGovernance' => $this->buildAiGovernance($settings),
            'subscriptions' => AdminSubscriptionController::buildAdminPayload(),
            'liveSessions' => $liveSessions->values(),
            'recentViolations' => $recentViolations->values(),
            'recentBroadcasts' => $recentBroadcasts->values(),
            'auditLogs' => $auditLogs->values(),
            'auditLogsPage' => $auditLogsPage,
            'analytics' => $this->buildOverviewAnalytics($engine),
            'systemHealth' => $this->buildSystemHealth(),
            'filters' => [
                'user_q' => $request->string('user_q')->toString(),
                'user_role' => $request->string('user_role', 'all')->toString() ?: 'all',
                'user_from' => $request->string('user_from')->toString(),
                'user_to' => $request->string('user_to')->toString(),
                'user_sort' => $request->string('user_sort', 'id')->toString() ?: 'id',
                'user_dir' => strtolower($request->string('user_dir', 'desc')->toString()) === 'asc' ? 'asc' : 'desc',
                'exam_q' => $request->string('exam_q')->toString(),
                'exam_status' => $request->string('exam_status', 'all')->toString() ?: 'all',
                'exam_topic_id' => $request->string('exam_topic_id')->toString(),
                'attempt_q' => $request->string('attempt_q')->toString(),
                'attempt_status' => $request->string('attempt_status', 'all')->toString() ?: 'all',
                'attempt_exam_id' => $request->string('attempt_exam_id')->toString(),
                'attempt_passed' => $request->string('attempt_passed', 'all')->toString() ?: 'all',
                'attempt_from' => $request->string('attempt_from')->toString(),
                'attempt_to' => $request->string('attempt_to')->toString(),
                'audit_q' => $request->string('audit_q')->toString(),
                'audit_cat' => $request->string('audit_cat', 'all')->toString() ?: 'all',
                'audit_from' => $request->string('audit_from')->toString(),
                'audit_to' => $request->string('audit_to')->toString(),
            ],
            'settings' => [
                'site_name_en' => $settings->site_name_en,
                'site_name_ar' => $settings->site_name_ar,
                'tagline_en' => $settings->tagline_en,
                'tagline_ar' => $settings->tagline_ar,
                'announcement_en' => $settings->announcement_en ?? '',
                'announcement_ar' => $settings->announcement_ar ?? '',
                'default_locale' => $settings->default_locale,
                'default_theme' => $settings->default_theme,
                'allow_registration' => $settings->allow_registration,
                'allow_teacher_registration' => $settings->allow_teacher_registration,
                'require_teacher_approval' => (bool) $settings->require_teacher_approval,
                'default_proctoring_enabled' => (bool) $settings->default_proctoring_enabled,
                'default_require_fullscreen' => (bool) $settings->default_require_fullscreen,
                'default_max_violations' => $settings->default_max_violations ?? 3,
                'default_time_limit_minutes' => (int) ($settings->default_time_limit_minutes ?? 15),
                'default_adaptive_mode' => $settings->default_adaptive_mode ?? 'irt_3pl',
                'maintenance_mode' => $settings->maintenance_mode,
                'support_email' => $settings->support_email ?? '',
                'ai_enabled' => (bool) ($settings->ai_enabled ?? true),
                'ai_model' => $settings->ai_model ?? 'gemini-2.5-flash',
                'ai_daily_quota' => (int) ($settings->ai_daily_quota ?? 30),
                'ai_monthly_quota' => (int) ($settings->ai_monthly_quota ?? 300),
                'logo_url' => $settings->logoUrl(),
                'favicon_url' => $settings->faviconUrl(),
                'certificate_signature_url' => $settings->certificateSignatureUrl(),
                'certificate_signer_name' => $settings->certificate_signer_name ?? 'Academic Examination Board',
                'certificate_signer_title' => $settings->certificate_signer_title ?? 'Director of Assessment',
                'privacy_en' => $settings->privacy_en ?: SiteSetting::defaultPrivacyEn(),
                'privacy_ar' => $settings->privacy_ar ?: SiteSetting::defaultPrivacyAr(),
                'terms_en' => $settings->terms_en ?: SiteSetting::defaultTermsEn(),
                'terms_ar' => $settings->terms_ar ?: SiteSetting::defaultTermsAr(),
                'faq_json' => is_array($settings->faq_json) && count($settings->faq_json) > 0
                    ? $settings->faq_json
                    : SiteSetting::defaultFaqs(),
            ],
        ]);
    }

    public function storeUser(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'role' => ['required', Rule::in(['admin', 'instructor', 'teacher', 'student'])],
            'subscription_tier_id' => ['nullable', 'integer', 'exists:subscription_tiers,id'],
            'subscription_expires_at' => ['nullable', 'date'],
            'admin_subrole' => ['nullable', Rule::in(User::ADMIN_SUBROLES)],
            'headline' => ['nullable', 'string', 'max:140'],
            'is_active' => ['boolean'],
            'email_verified' => ['boolean'],
            'group_id' => ['nullable', 'integer', 'exists:groups,id'],
            'group_ids' => ['nullable', 'array'],
            'group_ids.*' => ['integer', 'exists:groups,id'],
        ]);

        $normalizedRole = $validated['role'] === 'teacher' ? 'instructor' : $validated['role'];
        $emailVerified = (bool) ($validated['email_verified'] ?? true);

        $createdUser = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => $validated['password'],
            'role' => $normalizedRole,
            'subscription_tier_id' => ! empty($validated['subscription_tier_id']) ? (int) $validated['subscription_tier_id'] : null,
            'subscription_expires_at' => $validated['subscription_expires_at'] ?? null,
            'admin_subrole' => $normalizedRole === 'admin'
                ? ($validated['admin_subrole'] ?: 'super_admin')
                : null,
            'teacher_approval_status' => 'approved',
            'teacher_approved_at' => $normalizedRole === 'instructor' ? now() : null,
            'headline' => ! empty($validated['headline']) ? $validated['headline'] : null,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'email_verified_at' => $emailVerified ? now() : null,
        ]);

        $groupIds = collect($validated['group_ids'] ?? [])
            ->when(! empty($validated['group_id']), fn ($c) => $c->push((int) $validated['group_id']))
            ->unique()
            ->values();

        if ($groupIds->isNotEmpty()) {
            $syncPayload = $groupIds->mapWithKeys(fn (int $id) => [$id => ['joined_at' => now()]])->all();
            $createdUser->groups()->syncWithoutDetaching($syncPayload);
        }

        AuditLogger::record(
            $request->user(),
            'user.created',
            $createdUser,
            "{$createdUser->name} ({$createdUser->email})",
            ['role' => $normalizedRole],
            $request
        );

        return back()->with('success', 'User account created.');
    }

    public function updateUser(Request $request, User $user): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['nullable', 'string', 'min:8'],
            'role' => ['required', Rule::in(['admin', 'instructor', 'teacher', 'student'])],
            'subscription_tier_id' => ['nullable', 'integer', 'exists:subscription_tiers,id'],
            'subscription_expires_at' => ['nullable', 'date'],
            'admin_subrole' => ['nullable', Rule::in(User::ADMIN_SUBROLES)],
            'headline' => ['nullable', 'string', 'max:140'],
            'is_active' => ['boolean'],
            'group_id' => ['nullable', 'integer', 'exists:groups,id'],
            'group_ids' => ['nullable', 'array'],
            'group_ids.*' => ['integer', 'exists:groups,id'],
        ]);

        $normalizedRole = $validated['role'] === 'teacher' ? 'instructor' : $validated['role'];
        $isActive = (bool) ($validated['is_active'] ?? true);

        if ($user->id === $request->user()->id && ($normalizedRole !== 'admin' || ! $isActive)) {
            return back()->with('error', 'You cannot remove your own admin role or suspend your own account.');
        }

        $oldRole = $user->role;
        $oldActive = (bool) $user->is_active;

        $payload = [
            'name' => $validated['name'],
            'email' => $validated['email'],
            'role' => $normalizedRole,
            'subscription_tier_id' => ! empty($validated['subscription_tier_id']) ? (int) $validated['subscription_tier_id'] : null,
            'subscription_expires_at' => $validated['subscription_expires_at'] ?? null,
            'admin_subrole' => $normalizedRole === 'admin'
                ? ($validated['admin_subrole'] ?: ($user->admin_subrole ?: 'super_admin'))
                : null,
            'headline' => ! empty($validated['headline']) ? $validated['headline'] : null,
            'is_active' => $isActive,
        ];

        if ($request->has('subscription_tier_id')) {
            $payload['subscription_tier_id'] = ! empty($validated['subscription_tier_id'])
                ? (int) $validated['subscription_tier_id']
                : null;
        }
        if ($request->has('subscription_expires_at')) {
            $payload['subscription_expires_at'] = $validated['subscription_expires_at'] ?: null;
        }

        if (! empty($validated['password'])) {
            $payload['password'] = $validated['password'];
        }

        if ($normalizedRole === 'instructor' || $normalizedRole === 'admin') {
            $payload['teacher_approval_status'] = 'approved';
            $payload['teacher_approved_at'] = $user->teacher_approved_at ?? now();
            $payload['teacher_rejection_reason'] = null;
        }

        $user->update($payload);

        if ($oldActive && ! $isActive) {
            $user->terminateAllSessions();
        }

        if ($request->has('group_ids')) {
            $syncPayload = collect($validated['group_ids'] ?? [])
                ->mapWithKeys(fn (int $id) => [$id => ['joined_at' => now()]])
                ->all();
            $user->groups()->sync($syncPayload);
        } elseif ($request->has('group_id')) {
            if (! empty($validated['group_id'])) {
                $user->groups()->syncWithoutDetaching([(int) $validated['group_id'] => ['joined_at' => now()]]);
            }
        }

        $action = match (true) {
            $oldRole !== $normalizedRole => 'user.role_changed',
            $oldActive !== $isActive => 'user.status_changed',
            default => 'user.updated',
        };

        AuditLogger::record(
            $request->user(),
            $action,
            $user,
            "{$user->name} ({$user->email})",
            [
                'role_before' => $oldRole,
                'role_after' => $normalizedRole,
                'active_before' => $oldActive,
                'active_after' => $isActive,
            ],
            $request
        );

        return back()->with('success', 'User updated.');
    }

    public function destroyUser(Request $request, User $user): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        if ($user->id === $request->user()->id) {
            return back()->with('error', 'You cannot delete your own active admin account.');
        }

        $label = "{$user->name} ({$user->email})";
        $deletedId = $user->id;
        $deletedRole = $user->role;

        $user->delete();

        AuditLogger::record(
            $request->user(),
            'user.deleted',
            null,
            $label,
            ['user_id' => $deletedId, 'role' => $deletedRole],
            $request
        );

        return back()->with('success', 'User deleted.');
    }

    public function storeTopic(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'slug' => ['nullable', 'string', 'max:140', 'unique:topics,slug'],
            'description' => ['nullable', 'string', 'max:1000'],
            'color' => ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
        ]);

        $slug = ! empty($validated['slug'])
            ? Str::slug($validated['slug'])
            : Str::slug($validated['name']);

        if (Topic::query()->where('slug', $slug)->exists()) {
            $slug .= '-'.Str::lower(Str::random(4));
        }

        Topic::create([
            'name' => $validated['name'],
            'slug' => $slug,
            'description' => $validated['description'] ?? null,
            'color' => $validated['color'],
        ]);

        return back()->with('success', 'Topic domain created.');
    }

    public function updateTopic(Request $request, Topic $topic): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'slug' => ['nullable', 'string', 'max:140', Rule::unique('topics', 'slug')->ignore($topic->id)],
            'description' => ['nullable', 'string', 'max:1000'],
            'color' => ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
        ]);

        $slug = ! empty($validated['slug'])
            ? Str::slug($validated['slug'])
            : $topic->slug;

        $topic->update([
            'name' => $validated['name'],
            'slug' => $slug,
            'description' => $validated['description'] ?? null,
            'color' => $validated['color'],
        ]);

        return back()->with('success', 'Topic domain updated.');
    }

    public function destroyTopic(Request $request, Topic $topic): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $label = $topic->name;
        $topicId = $topic->id;
        $topic->delete();

        AuditLogger::record(
            $request->user(),
            'topic.deleted',
            null,
            $label,
            ['topic_id' => $topicId],
            $request
        );

        return back()->with('success', 'Topic domain deleted.');
    }

    public function updateExamStatus(Request $request, Exam $exam): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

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

    public function destroyExam(Request $request, Exam $exam): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $label = $exam->title;
        $examId = $exam->id;
        $exam->delete();

        AuditLogger::record(
            $request->user(),
            'exam.deleted',
            null,
            $label,
            ['exam_id' => $examId],
            $request
        );

        return back()->with('success', 'Exam removed from platform.');
    }

    public function updateSettings(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'site_name_en' => ['required', 'string', 'max:120'],
            'site_name_ar' => ['required', 'string', 'max:120'],
            'tagline_en' => ['required', 'string', 'max:255'],
            'tagline_ar' => ['required', 'string', 'max:255'],
            'announcement_en' => ['nullable', 'string', 'max:255'],
            'announcement_ar' => ['nullable', 'string', 'max:255'],
            'default_locale' => ['required', Rule::in(['en', 'ar'])],
            'default_theme' => ['required', Rule::in(['light', 'dark'])],
            'allow_registration' => ['boolean'],
            'allow_teacher_registration' => ['boolean'],
            'require_teacher_approval' => ['boolean'],
            'default_proctoring_enabled' => ['boolean'],
            'default_require_fullscreen' => ['boolean'],
            'default_max_violations' => ['nullable', 'integer', 'min:1', 'max:25'],
            'default_time_limit_minutes' => ['nullable', 'integer', 'min:1', 'max:300'],
            'default_adaptive_mode' => ['nullable', Rule::in(['irt_3pl', 'irt_2pl'])],
            'maintenance_mode' => ['boolean'],
            'support_email' => ['nullable', 'email', 'max:190'],
            'ai_enabled' => ['nullable', 'boolean'],
            'ai_model' => ['nullable', Rule::in(SiteSetting::AVAILABLE_AI_MODELS)],
            'ai_daily_quota' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'ai_monthly_quota' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'logo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp,svg', 'max:2048'],
            'favicon' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp,ico,svg', 'max:1024'],
            'certificate_signature' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp,svg', 'max:2048'],
            'remove_logo' => ['nullable', 'boolean'],
            'remove_favicon' => ['nullable', 'boolean'],
            'remove_certificate_signature' => ['nullable', 'boolean'],
            'certificate_signer_name' => ['nullable', 'string', 'max:120'],
            'certificate_signer_title' => ['nullable', 'string', 'max:120'],
            'privacy_en' => ['nullable', 'string', 'max:20000'],
            'privacy_ar' => ['nullable', 'string', 'max:20000'],
            'terms_en' => ['nullable', 'string', 'max:20000'],
            'terms_ar' => ['nullable', 'string', 'max:20000'],
            'faq_json' => ['nullable', 'array', 'max:30'],
            'faq_json.*.q_en' => ['required_with:faq_json', 'string', 'max:300'],
            'faq_json.*.a_en' => ['required_with:faq_json', 'string', 'max:2000'],
            'faq_json.*.q_ar' => ['required_with:faq_json', 'string', 'max:300'],
            'faq_json.*.a_ar' => ['required_with:faq_json', 'string', 'max:2000'],
        ]);

        $settings = SiteSetting::current();

        $logoPath = $settings->logo_path;
        if ($request->boolean('remove_logo') && $logoPath) {
            MediaStorage::deletePublicFile($logoPath);
            $logoPath = null;
        }
        if ($request->hasFile('logo')) {
            MediaStorage::deletePublicFile($logoPath);
            $logoPath = $request->file('logo')->store('branding', 'public');
        }

        $faviconPath = $settings->favicon_path;
        if ($request->boolean('remove_favicon') && $faviconPath) {
            MediaStorage::deletePublicFile($faviconPath);
            $faviconPath = null;
        }
        if ($request->hasFile('favicon')) {
            MediaStorage::deletePublicFile($faviconPath);
            $faviconPath = $request->file('favicon')->store('branding', 'public');
        }

        $signaturePath = $settings->certificate_signature_path;
        if ($request->boolean('remove_certificate_signature') && $signaturePath) {
            MediaStorage::deletePublicFile($signaturePath);
            $signaturePath = null;
        }
        if ($request->hasFile('certificate_signature')) {
            MediaStorage::deletePublicFile($signaturePath);
            $signaturePath = $request->file('certificate_signature')->store('branding', 'public');
        }

        $settings->update([
            'site_name_en' => $validated['site_name_en'],
            'site_name_ar' => $validated['site_name_ar'],
            'tagline_en' => $validated['tagline_en'],
            'tagline_ar' => $validated['tagline_ar'],
            'announcement_en' => array_key_exists('announcement_en', $validated)
                ? ($validated['announcement_en'] ?: null)
                : $settings->announcement_en,
            'announcement_ar' => array_key_exists('announcement_ar', $validated)
                ? ($validated['announcement_ar'] ?: null)
                : $settings->announcement_ar,
            'default_locale' => $validated['default_locale'],
            'default_theme' => $validated['default_theme'],
            'allow_registration' => (bool) ($validated['allow_registration'] ?? true),
            'allow_teacher_registration' => (bool) ($validated['allow_teacher_registration'] ?? true),
            'require_teacher_approval' => (bool) ($validated['require_teacher_approval'] ?? $settings->require_teacher_approval),
            'default_proctoring_enabled' => (bool) ($validated['default_proctoring_enabled'] ?? $settings->default_proctoring_enabled),
            'default_require_fullscreen' => (bool) ($validated['default_require_fullscreen'] ?? $settings->default_require_fullscreen),
            'default_max_violations' => array_key_exists('default_max_violations', $validated)
                ? ($validated['default_max_violations'] !== null ? (int) $validated['default_max_violations'] : null)
                : $settings->default_max_violations,
            'default_time_limit_minutes' => ! empty($validated['default_time_limit_minutes'])
                ? (int) $validated['default_time_limit_minutes']
                : (int) ($settings->default_time_limit_minutes ?? 15),
            'default_adaptive_mode' => $validated['default_adaptive_mode'] ?? ($settings->default_adaptive_mode ?? 'irt_3pl'),
            'maintenance_mode' => (bool) ($validated['maintenance_mode'] ?? false),
            'support_email' => array_key_exists('support_email', $validated)
                ? ($validated['support_email'] ?: null)
                : $settings->support_email,
            'ai_enabled' => array_key_exists('ai_enabled', $validated)
                ? (bool) $validated['ai_enabled']
                : (bool) ($settings->ai_enabled ?? true),
            'ai_model' => $validated['ai_model'] ?? ($settings->ai_model ?? 'gemini-2.5-flash'),
            'ai_daily_quota' => array_key_exists('ai_daily_quota', $validated) && $validated['ai_daily_quota'] !== null
                ? (int) $validated['ai_daily_quota']
                : (int) ($settings->ai_daily_quota ?? 30),
            'ai_monthly_quota' => array_key_exists('ai_monthly_quota', $validated) && $validated['ai_monthly_quota'] !== null
                ? (int) $validated['ai_monthly_quota']
                : (int) ($settings->ai_monthly_quota ?? 300),
            'logo_path' => $logoPath,
            'favicon_path' => $faviconPath,
            'certificate_signature_path' => $signaturePath,
            'certificate_signer_name' => array_key_exists('certificate_signer_name', $validated)
                ? ($validated['certificate_signer_name'] ?: null)
                : $settings->certificate_signer_name,
            'certificate_signer_title' => array_key_exists('certificate_signer_title', $validated)
                ? ($validated['certificate_signer_title'] ?: null)
                : $settings->certificate_signer_title,
            'privacy_en' => array_key_exists('privacy_en', $validated) ? $validated['privacy_en'] : $settings->privacy_en,
            'privacy_ar' => array_key_exists('privacy_ar', $validated) ? $validated['privacy_ar'] : $settings->privacy_ar,
            'terms_en' => array_key_exists('terms_en', $validated) ? $validated['terms_en'] : $settings->terms_en,
            'terms_ar' => array_key_exists('terms_ar', $validated) ? $validated['terms_ar'] : $settings->terms_ar,
            'faq_json' => array_key_exists('faq_json', $validated) ? array_values($validated['faq_json'] ?? []) : $settings->faq_json,
        ]);

        AuditLogger::record(
            $request->user(),
            'settings.updated',
            $settings,
            $settings->site_name_en,
            [
                'maintenance_mode' => $settings->maintenance_mode,
                'allow_registration' => $settings->allow_registration,
                'allow_teacher_registration' => $settings->allow_teacher_registration,
                'require_teacher_approval' => $settings->require_teacher_approval,
                'default_proctoring_enabled' => $settings->default_proctoring_enabled,
                'default_max_violations' => $settings->default_max_violations,
                'default_locale' => $settings->default_locale,
            ],
            $request
        );

        return back()->with('success', 'Website settings saved.');
    }

    /**
     * Revoke an issued certificate so public verification flags it as invalid.
     */
    public function revokeCertificate(Request $request, Certificate $certificate): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:300'],
        ]);

        if ($certificate->isRevoked()) {
            return back()->with('info', "Certificate {$certificate->certificate_code} is already revoked.");
        }

        $reason = trim((string) ($validated['reason'] ?? ''));

        $certificate->update([
            'revoked_at' => now(),
        ]);

        AuditLogger::record(
            $request->user(),
            'certificate.revoked',
            $certificate,
            "{$certificate->certificate_code} ({$certificate->recipient_name})",
            array_filter([
                'exam_id' => $certificate->exam_id,
                'user_id' => $certificate->user_id,
                'reason' => $reason !== '' ? $reason : null,
            ], fn (mixed $v): bool => $v !== null),
            $request
        );

        UserNotification::notifyUser(
            userId: $certificate->user_id,
            type: 'certificate_revoked',
            titleEn: "Certificate Revoked: {$certificate->certificate_code}",
            titleAr: "تم إلغاء الشهادة: {$certificate->certificate_code}",
            bodyEn: $reason !== ''
                ? "An administrator revoked your certificate for \"{$certificate->exam_title}\": {$reason}"
                : "An administrator revoked your certificate for \"{$certificate->exam_title}\".",
            bodyAr: $reason !== ''
                ? "قام مسؤول المنصة بإلغاء شهادتك لاختبار «{$certificate->exam_title}»: {$reason}"
                : "قام مسؤول المنصة بإلغاء شهادتك لاختبار «{$certificate->exam_title}».",
            actionUrl: "/certificates/{$certificate->certificate_code}",
            metadata: ['certificate_code' => $certificate->certificate_code]
        );

        return back()->with('success', "Certificate {$certificate->certificate_code} has been revoked.");
    }

    /**
     * Restore a previously revoked certificate.
     */
    public function restoreCertificate(Request $request, Certificate $certificate): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        if (! $certificate->isRevoked()) {
            return back()->with('info', "Certificate {$certificate->certificate_code} is already valid.");
        }

        $certificate->update([
            'revoked_at' => null,
        ]);

        AuditLogger::record(
            $request->user(),
            'certificate.restored',
            $certificate,
            "{$certificate->certificate_code} ({$certificate->recipient_name})",
            [
                'exam_id' => $certificate->exam_id,
                'user_id' => $certificate->user_id,
            ],
            $request
        );

        UserNotification::notifyUser(
            userId: $certificate->user_id,
            type: 'certificate_restored',
            titleEn: "Certificate Restored: {$certificate->certificate_code}",
            titleAr: "تمت استعادة الشهادة: {$certificate->certificate_code}",
            bodyEn: "Your certificate for \"{$certificate->exam_title}\" is valid again.",
            bodyAr: "تمت استعادة صلاحية شهادتك لاختبار «{$certificate->exam_title}».",
            actionUrl: "/certificates/{$certificate->certificate_code}",
            metadata: ['certificate_code' => $certificate->certificate_code]
        );

        return back()->with('success', "Certificate {$certificate->certificate_code} has been restored.");
    }

    /**
     * Broadcast a bilingual in-app notification to a targeted audience.
     */
    public function broadcastNotification(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'audience' => ['required', Rule::in(['all', 'students', 'instructors', 'group', 'user'])],
            'group_id' => ['nullable', 'required_if:audience,group', 'integer', 'exists:groups,id'],
            'target_user_id' => ['nullable', 'required_if:audience,user', 'integer', 'exists:users,id'],
            'title_en' => ['required', 'string', 'max:180'],
            'title_ar' => ['required', 'string', 'max:180'],
            'body_en' => ['required', 'string', 'max:400'],
            'body_ar' => ['required', 'string', 'max:400'],
            'action_url' => ['nullable', 'string', 'max:255'],
        ]);

        $rawActionUrl = trim((string) ($validated['action_url'] ?? ''));
        if ($rawActionUrl !== '') {
            $isRelative = str_starts_with($rawActionUrl, '/') && ! str_starts_with($rawActionUrl, '//');
            $isHttp = (bool) preg_match('/^https?:\/\//i', $rawActionUrl);

            if (! $isRelative && ! $isHttp) {
                throw ValidationException::withMessages([
                    'action_url' => 'Action URL must start with / or http(s)://.',
                ]);
            }
        }

        $target = $this->resolveBroadcastRecipients($validated);
        $recipientIds = $target['ids'];

        if ($recipientIds->isEmpty()) {
            return back()->with('error', 'No active recipients matched the selected audience.');
        }

        $now = now();
        $actionUrl = $rawActionUrl !== '' ? $rawActionUrl : null;
        $metadataJson = json_encode([
            'audience' => $validated['audience'],
            'audience_label' => $target['label'],
            'sent_by' => $request->user()->id,
        ]);

        $rows = $recipientIds->map(fn (int $userId): array => [
            'user_id' => $userId,
            'type' => 'admin_broadcast',
            'title_en' => trim($validated['title_en']),
            'title_ar' => trim($validated['title_ar']),
            'body_en' => trim($validated['body_en']),
            'body_ar' => trim($validated['body_ar']),
            'action_url' => $actionUrl,
            'metadata' => $metadataJson,
            'read_at' => null,
            'created_at' => $now,
            'updated_at' => $now,
        ])->all();

        foreach (array_chunk($rows, 250) as $chunk) {
            UserNotification::query()->insert($chunk);
        }

        AuditLogger::record(
            $request->user(),
            'notification.broadcast',
            null,
            trim($validated['title_en']),
            array_filter([
                'audience' => $validated['audience'],
                'audience_label' => $target['label'],
                'recipients_count' => $recipientIds->count(),
                'title_ar' => trim($validated['title_ar']),
                'action_url' => $actionUrl,
            ], fn (mixed $v): bool => $v !== null),
            $request
        );

        return back()->with('success', "Broadcast notification sent to {$recipientIds->count()} recipient(s).");
    }

    /**
     * Resolve or dismiss any question report across the platform.
     */
    public function resolveQuestionReport(Request $request, QuestionReport $report): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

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

        $report->loadMissing('exam:id,title');

        AuditLogger::record(
            $request->user(),
            'report.updated',
            $report,
            $report->exam ? "{$report->exam->title} (Report #{$report->id})" : "Report #{$report->id}",
            array_filter([
                'status' => $status,
                'reason' => $report->reason,
                'question_id' => $report->question_id,
            ], fn (mixed $v): bool => $v !== null),
            $request
        );

        return back()->with('success', 'Question report status updated.');
    }

    /**
     * Extend time on an active exam attempt from the Admin Moderation Console.
     */
    public function extendAttempt(Request $request, ExamAttempt $attempt): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        if (! $attempt->isInProgress()) {
            return back()->with('error', 'Only active in-progress sessions can be extended.');
        }

        $validated = $request->validate([
            'minutes' => ['required', 'integer', 'min:1', 'max:120'],
        ]);

        $attempt->loadMissing('exam:id,title');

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
            "{$attempt->exam?->title} (Session #{$attempt->id})",
            ['minutes' => (int) $validated['minutes']],
            $request
        );

        return back()->with('success', "Extended session #{$attempt->id} by {$validated['minutes']} minutes.");
    }

    /**
     * Force-finalize an active exam attempt from the Admin Moderation Console.
     */
    public function terminateAttempt(Request $request, ExamAttempt $attempt, AdaptiveEngineService $engine): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        if (! $attempt->isInProgress()) {
            return back()->with('info', 'This attempt is already completed.');
        }

        $attempt->loadMissing('exam');
        $engine->finalizeAttempt($attempt, 'admin_terminated');

        AuditLogger::record(
            $request->user(),
            'attempt.terminated',
            $attempt,
            "{$attempt->exam?->title} (Session #{$attempt->id})",
            ['student_id' => $attempt->user_id, 'by_admin' => true],
            $request
        );

        return back()->with('success', "Finalized live exam session #{$attempt->id}.");
    }

    /**
     * Clear the active browser lock for an in-progress attempt so a candidate can resume.
     */
    public function unlockAttemptSession(Request $request, ExamAttempt $attempt): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        if (! $attempt->isInProgress()) {
            return back()->with('error', 'Only active in-progress sessions can be unlocked.');
        }

        $attempt->loadMissing('exam:id,title');
        $attempt->update(['active_session_token' => null]);

        AuditLogger::record(
            $request->user(),
            'attempt.session_unlocked',
            $attempt,
            "{$attempt->exam?->title} (Session #{$attempt->id})",
            ['student_id' => $attempt->user_id, 'by_admin' => true],
            $request
        );

        return back()->with('success', "Cleared active device lock for session #{$attempt->id}.");
    }

    /**
     * Manually mark a user's email address as verified.
     */
    public function verifyUserEmail(Request $request, User $user): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        if ($user->hasVerifiedEmail()) {
            return back()->with('info', "{$user->email} is already verified.");
        }

        $user->markEmailAsVerified();

        AuditLogger::record(
            $request->user(),
            'user.email_verified',
            $user,
            "{$user->name} ({$user->email})",
            [],
            $request
        );

        return back()->with('success', "Verified email address for {$user->name}.");
    }

    /**
     * Resend an email verification link to an unverified user.
     */
    public function resendUserVerification(Request $request, User $user): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        if ($user->hasVerifiedEmail()) {
            return back()->with('info', "{$user->email} is already verified.");
        }

        $user->sendEmailVerificationNotification();

        AuditLogger::record(
            $request->user(),
            'user.verification_resent',
            $user,
            "{$user->name} ({$user->email})",
            [],
            $request
        );

        return back()->with('success', "Verification link sent to {$user->email}.");
    }

    /**
     * Terminate all active sessions and invalidate remember tokens for a user.
     */
    public function forceLogoutUser(Request $request, User $user): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        if ($user->id === $request->user()->id) {
            return back()->with('error', 'You cannot force-logout your own active session.');
        }

        $user->terminateAllSessions();

        AuditLogger::record(
            $request->user(),
            'user.forced_logout',
            $user,
            "{$user->name} ({$user->email})",
            [],
            $request
        );

        return back()->with('success', "Terminated all active sessions for {$user->name}.");
    }

    /**
     * Apply a bulk administrative operation to multiple selected users.
     */
    public function bulkUsers(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'action' => ['required', Rule::in(['activate', 'suspend', 'verify_email', 'force_logout', 'assign_group'])],
            'user_ids' => ['required', 'array', 'min:1'],
            'user_ids.*' => ['integer', 'exists:users,id'],
            'group_id' => ['nullable', 'required_if:action,assign_group', 'integer', 'exists:groups,id'],
        ]);

        $action = $validated['action'];
        $currentAdminId = $request->user()->id;

        $targetQuery = User::query()->whereIn('id', $validated['user_ids']);
        if (in_array($action, ['suspend', 'force_logout'], true)) {
            $targetQuery->where('id', '!=', $currentAdminId);
        }

        $targetUsers = $targetQuery->get();
        if ($targetUsers->isEmpty()) {
            return back()->with('error', 'No eligible users selected for this action.');
        }

        $group = $action === 'assign_group'
            ? Group::query()->findOrFail((int) $validated['group_id'])
            : null;

        $affectedIds = $targetUsers->pluck('id')->all();

        match ($action) {
            'activate' => User::query()->whereIn('id', $affectedIds)->update(['is_active' => true]),
            'suspend' => $targetUsers->each(function (User $u): void {
                $u->update(['is_active' => false]);
                $u->terminateAllSessions();
            }),
            'verify_email' => User::query()
                ->whereIn('id', $affectedIds)
                ->whereNull('email_verified_at')
                ->update(['email_verified_at' => now()]),
            'force_logout' => $targetUsers->each(fn (User $u) => $u->terminateAllSessions()),
            'assign_group' => $group?->members()->syncWithoutDetaching(
                collect($affectedIds)->mapWithKeys(fn (int $id) => [$id => ['joined_at' => now()]])->all()
            ),
        };

        AuditLogger::record(
            $request->user(),
            'user.bulk_action',
            null,
            "{$action} ({$targetUsers->count()} users)",
            array_filter([
                'bulk_action' => $action,
                'count' => $targetUsers->count(),
                'group_id' => $group?->id,
                'group_name' => $group?->name,
            ], fn (mixed $v): bool => $v !== null),
            $request
        );

        return back()->with('success', "Bulk action '{$action}' applied to {$targetUsers->count()} user(s).");
    }

    /**
     * Approve a pending teacher registration request and promote the account to instructor.
     */
    public function approveTeacher(Request $request, User $user): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        if ($user->isAdmin()) {
            return back()->with('info', 'Administrators already have full access.');
        }

        $user->update([
            'role' => 'instructor',
            'teacher_approval_status' => 'approved',
            'teacher_approved_at' => now(),
            'teacher_rejection_reason' => null,
            'headline' => str_contains((string) $user->headline, 'Pending')
                ? 'Teacher / Assessment Author'
                : $user->headline,
        ]);

        AuditLogger::record(
            $request->user(),
            'user.teacher_approved',
            $user,
            "{$user->name} ({$user->email})",
            [],
            $request
        );

        UserNotification::notifyUser(
            userId: $user->id,
            type: 'teacher_approved',
            titleEn: 'Instructor Request Approved',
            titleAr: 'تمت الموافقة على طلب حساب المعلم',
            bodyEn: 'Your account has been approved! You can now access the Teacher Studio to create adaptive exams.',
            bodyAr: 'تم اعتماد حسابك كمعلم بنجاح! يمكنك الآن الدخول إلى لوحة المعلم لإنشاء الاختبارات التكيفية.',
            actionUrl: '/teacher'
        );

        return back()->with('success', "Approved {$user->name} as an instructor.");
    }

    /**
     * Reject a pending teacher registration request.
     */
    public function rejectTeacher(Request $request, User $user): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        if ($user->isAdmin()) {
            return back()->with('error', 'Cannot reject an administrator account.');
        }

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:300'],
        ]);

        $reason = trim((string) ($validated['reason'] ?? ''));

        $user->update([
            'role' => 'student',
            'teacher_approval_status' => 'rejected',
            'teacher_approved_at' => null,
            'teacher_rejection_reason' => $reason !== '' ? $reason : null,
        ]);

        AuditLogger::record(
            $request->user(),
            'user.teacher_rejected',
            $user,
            "{$user->name} ({$user->email})",
            array_filter(['reason' => $reason !== '' ? $reason : null]),
            $request
        );

        UserNotification::notifyUser(
            userId: $user->id,
            type: 'teacher_rejected',
            titleEn: 'Instructor Request Not Approved',
            titleAr: 'تعذّر اعتماد طلب حساب المعلم',
            bodyEn: $reason !== ''
                ? "Your instructor request was declined: {$reason}"
                : 'Your instructor request was declined. Your account remains active as a student.',
            bodyAr: $reason !== ''
                ? "لم تتم الموافقة على طلب حساب المعلم: {$reason}"
                : 'لم تتم الموافقة على طلب حساب المعلم، ويستمر حسابك نشطاً كحساب طالب.',
            actionUrl: '/'
        );

        return back()->with('success', "Declined instructor request for {$user->name}.");
    }

    /**
     * Transfer primary ownership of an exam to another active instructor or admin.
     */
    public function transferExamOwner(Request $request, Exam $exam): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'new_owner_id' => ['required', 'integer', 'exists:users,id'],
        ]);

        $newOwner = User::query()->findOrFail((int) $validated['new_owner_id']);
        if (! $newOwner->isInstructor() || ! $newOwner->is_active) {
            throw ValidationException::withMessages([
                'new_owner_id' => 'New owner must be an active instructor or administrator.',
            ]);
        }

        if ($exam->creator_id === $newOwner->id) {
            return back()->with('info', "{$newOwner->name} already owns this exam.");
        }

        $exam->loadMissing('creator:id,name,email');
        $previousOwnerName = $exam->creator?->name ?? 'Unknown';

        $exam->update(['creator_id' => $newOwner->id]);
        $exam->collaborators()->detach($newOwner->id);

        AuditLogger::record(
            $request->user(),
            'exam.ownership_transferred',
            $exam,
            $exam->title,
            [
                'from_user' => $previousOwnerName,
                'to_user' => "{$newOwner->name} ({$newOwner->email})",
            ],
            $request
        );

        UserNotification::notifyUser(
            userId: $newOwner->id,
            type: 'exam_ownership_transferred',
            titleEn: "Exam Ownership Transferred: {$exam->title}",
            titleAr: "تم نقل ملكية اختبار إليك: {$exam->title}",
            bodyEn: "An administrator assigned you as the primary owner of \"{$exam->title}\".",
            bodyAr: "قام مسؤول المنصة بتعيينك المالك الأساسي للاختبار «{$exam->title}».",
            actionUrl: "/studio/exams/{$exam->id}"
        );

        return back()->with('success', "Transferred \"{$exam->title}\" ownership to {$newOwner->name}.");
    }

    /**
     * Transfer primary ownership of a student group to another active instructor or admin.
     */
    public function transferGroupOwner(Request $request, Group $group): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'new_owner_id' => ['required', 'integer', 'exists:users,id'],
        ]);

        $newOwner = User::query()->findOrFail((int) $validated['new_owner_id']);
        if (! $newOwner->isInstructor() || ! $newOwner->is_active) {
            throw ValidationException::withMessages([
                'new_owner_id' => 'New owner must be an active instructor or administrator.',
            ]);
        }

        if ($group->teacher_id === $newOwner->id) {
            return back()->with('info', "{$newOwner->name} already owns this group.");
        }

        $group->loadMissing('teacher:id,name,email');
        $previousOwnerName = $group->teacher?->name ?? 'Unknown';

        $group->update(['teacher_id' => $newOwner->id]);
        $group->collaborators()->detach($newOwner->id);

        AuditLogger::record(
            $request->user(),
            'group.ownership_transferred',
            $group,
            $group->name,
            [
                'from_user' => $previousOwnerName,
                'to_user' => "{$newOwner->name} ({$newOwner->email})",
            ],
            $request
        );

        UserNotification::notifyUser(
            userId: $newOwner->id,
            type: 'group_ownership_transferred',
            titleEn: "Group Ownership Transferred: {$group->name}",
            titleAr: "تم نقل ملكية مجموعة إليك: {$group->name}",
            bodyEn: "An administrator assigned you as the primary owner of group \"{$group->name}\".",
            bodyAr: "قام مسؤول المنصة بتعيينك المالك الأساسي للمجموعة «{$group->name}».",
            actionUrl: "/teacher/groups/{$group->id}"
        );

        return back()->with('success', "Transferred group \"{$group->name}\" ownership to {$newOwner->name}.");
    }

    /**
     * Stream filtered platform users as a UTF-8 CSV export.
     */
    public function exportUsers(Request $request): StreamedResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $users = $this->buildFilteredUsersQuery($request)->get();

        AuditLogger::record(
            $request->user(),
            'user.exported_csv',
            null,
            "Users CSV ({$users->count()} rows)",
            ['count' => $users->count()],
            $request
        );

        return CsvExporter::download(
            'platform-users-'.now()->format('Y-m-d').'.csv',
            [
                'User ID',
                'Name',
                'Email',
                'Role',
                'Teacher Approval',
                'Active',
                'Email Verified',
                'Groups',
                'Exams Created',
                'Attempts Taken',
                'Registered At',
            ],
            function (callable $writeRow) use ($users): void {
                foreach ($users as $u) {
                    $writeRow([
                        $u->id,
                        $u->name,
                        $u->email,
                        $u->role,
                        $u->teacher_approval_status ?? 'approved',
                        $u->is_active ? 'Yes' : 'No',
                        $u->hasVerifiedEmail() ? 'Yes' : 'No',
                        $u->groups->pluck('name')->implode('; '),
                        $u->created_exams_count,
                        $u->attempts_count,
                        $u->created_at?->toIso8601String() ?? '',
                    ]);
                }
            }
        );
    }

    /**
     * Stream filtered platform attempts as a UTF-8 CSV export.
     */
    public function exportAttempts(Request $request, AdaptiveEngineService $engine): StreamedResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $attempts = $this->buildFilteredAttemptsQuery($request)->get();

        AuditLogger::record(
            $request->user(),
            'attempt.exported_csv',
            null,
            "Attempts CSV ({$attempts->count()} rows)",
            ['count' => $attempts->count()],
            $request
        );

        return CsvExporter::download(
            'platform-attempts-'.now()->format('Y-m-d').'.csv',
            [
                'Attempt ID',
                'Candidate Name',
                'Candidate Email',
                'Exam Title',
                'Topic',
                'Status',
                'Scaled Score',
                'Ability Theta',
                'Standard Error',
                'Proficiency Band',
                'Passed',
                'Correct Answers',
                'Questions Answered',
                'Termination Reason',
                'Started At',
                'Completed At',
            ],
            function (callable $writeRow) use ($attempts, $engine): void {
                foreach ($attempts as $a) {
                    $writeRow([
                        $a->id,
                        (string) ($a->user?->name ?? ''),
                        (string) ($a->user?->email ?? ''),
                        (string) ($a->exam?->title ?? ''),
                        (string) ($a->exam?->topic?->name ?? ''),
                        $a->status,
                        $a->final_score ?? '',
                        $a->current_theta,
                        $a->current_se,
                        $engine->proficiencyBand((float) $a->current_theta),
                        $a->passed === null ? '' : ($a->passed ? 'Yes' : 'No'),
                        $a->correct_count,
                        $a->questions_answered,
                        (string) ($a->termination_reason ?? ''),
                        $a->started_at?->toIso8601String() ?? '',
                        $a->completed_at?->toIso8601String() ?? '',
                    ]);
                }
            }
        );
    }

    /**
     * Stream filtered audit log entries as a UTF-8 CSV export.
     */
    public function exportAuditLogs(Request $request): StreamedResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $logs = $this->buildFilteredAuditLogsQuery($request)->get();

        return CsvExporter::download(
            'audit-logs-'.now()->format('Y-m-d').'.csv',
            [
                'Log ID',
                'Timestamp',
                'Actor Name',
                'Actor Email',
                'Actor Role',
                'Action',
                'Target Type',
                'Target Label',
                'IP Address',
                'Metadata',
            ],
            function (callable $writeRow) use ($logs): void {
                foreach ($logs as $log) {
                    $writeRow([
                        $log->id,
                        $log->created_at?->toIso8601String() ?? '',
                        (string) ($log->actor?->name ?? 'System'),
                        (string) ($log->actor?->email ?? ''),
                        (string) ($log->actor?->role ?? ''),
                        $log->action,
                        (string) ($log->target_type ?? ''),
                        (string) ($log->target_label ?? ''),
                        (string) ($log->ip_address ?? ''),
                        $log->metadata ? json_encode($log->metadata, JSON_UNESCAPED_UNICODE) : '',
                    ]);
                }
            }
        );
    }

    /**
     * Run a non-destructive diagnostic check on the AI question generator.
     */
    public function testAiStatus(Request $request, AiQuestionGeneratorService $generator): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $probeExam = new Exam([
            'title' => 'Platform AI Diagnostic',
            'description' => 'IRT adaptive testing verification',
            'adaptive_mode' => 'irt_3pl',
        ]);

        $result = $generator->generate(
            exam: $probeExam,
            topicPrompt: 'Computer Science Fundamentals',
            sourceText: 'Binary search operates in O(log n) time on sorted arrays.',
            questionType: 'mcq',
            count: 1,
            difficultyProfile: 'adaptive_mix',
            language: 'en'
        );

        $provider = (string) ($result['provider'] ?? 'local_synthesizer');
        $draftsCount = count($result['drafts'] ?? []);

        AuditLogger::record(
            $request->user(),
            'system.ai_tested',
            null,
            "AI Provider: {$provider}",
            ['provider' => $provider, 'drafts_count' => $draftsCount],
            $request
        );

        $label = $provider === 'gemini'
            ? 'Gemini API is live and responded successfully'
            : 'Using built-in Local Synthesizer (set GEMINI_API_KEY in .env to enable Gemini API)';

        return back()->with('success', "{$label} ({$draftsCount} sample draft generated).");
    }

    public function testSmtpEmail(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'to_email' => ['nullable', 'email', 'max:190'],
        ]);

        $settings = SiteSetting::current();
        $recipient = trim((string) ($validated['to_email'] ?? ''))
            ?: ($settings->support_email ?: $request->user()->email);
        $siteName = $settings->site_name_en ?: config('app.name', 'Adaptive Exams');

        try {
            Mail::raw(
                "This is an automated SMTP diagnostic message sent from {$siteName} Admin System Health at ".now()->toDateTimeString().'.',
                function ($message) use ($recipient, $siteName): void {
                    $message->to($recipient)->subject("[{$siteName}] SMTP Diagnostic Email");
                }
            );
        } catch (\Throwable $e) {
            return back()->with('error', 'SMTP delivery failed: '.$e->getMessage());
        }

        AuditLogger::record(
            $request->user(),
            'system.smtp_tested',
            null,
            "Test email dispatched to {$recipient}",
            ['to' => $recipient, 'mailer' => config('mail.default')],
            $request
        );

        return back()->with('success', "Test email dispatched cleanly to {$recipient}.");
    }

    public function runSchedulerCommand(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'command' => ['required', Rule::in([
                'exams:finalize-expired',
                'exams:send-deadline-reminders',
                'system:prune-stale',
            ])],
        ]);

        $command = $validated['command'];
        Artisan::call($command);
        $output = trim(Artisan::output());

        AuditLogger::record(
            $request->user(),
            'system.scheduler_ran',
            null,
            "{$command}: {$output}",
            ['command' => $command],
            $request
        );

        return back()->with('success', $output !== '' ? $output : "Executed {$command}.");
    }

    public function updateAiGovernance(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'ai_enabled' => ['required', 'boolean'],
            'ai_model' => ['required', Rule::in(SiteSetting::AVAILABLE_AI_MODELS)],
            'ai_daily_quota' => ['required', 'integer', 'min:0', 'max:10000'],
            'ai_monthly_quota' => ['required', 'integer', 'min:0', 'max:100000'],
        ]);

        $settings = SiteSetting::current();
        $settings->update($validated);

        AuditLogger::record(
            $request->user(),
            'ai_governance.updated',
            $settings,
            'AI '.($settings->ai_enabled ? 'Enabled' : 'Disabled')." · {$settings->ai_model}",
            $validated,
            $request
        );

        return back()->with('success', 'AI governance & quota settings updated.');
    }

    public function approveSharedQuestion(Request $request, Question $question): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $question->loadMissing('exam');
        $question->update([
            'is_shared' => true,
            'shared_status' => 'approved',
            'shared_reviewed_by' => $request->user()->id,
            'shared_reviewed_at' => now(),
            'shared_rejection_reason' => null,
        ]);

        if ($question->exam?->creator_id) {
            UserNotification::notifyUser(
                userId: $question->exam->creator_id,
                type: 'shared_question_approved',
                titleEn: 'Shared Question Approved',
                titleAr: 'تمت الموافقة على نشر سؤالك في البنك المشترك',
                bodyEn: 'Your shared question has been approved and is now available in the verified question bank.',
                bodyAr: 'تمت مراجعة سؤالك والموافقة على إتاحته لبقية المعلمين في البنك المشترك.',
                actionUrl: $question->exam_id ? "/studio/exams/{$question->exam_id}" : '/teacher/questions',
                metadata: ['question_id' => $question->id]
            );
        }

        AuditLogger::record(
            $request->user(),
            'shared_bank.approved',
            $question,
            Str::limit((string) $question->stem, 90),
            ['question_id' => $question->id],
            $request
        );

        return back()->with('success', 'Shared question approved and published to the verified bank.');
    }

    public function rejectSharedQuestion(Request $request, Question $question): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $question->loadMissing('exam');
        $reason = trim((string) ($validated['reason'] ?? '')) ?: null;

        $question->update([
            'shared_status' => 'rejected',
            'shared_reviewed_by' => $request->user()->id,
            'shared_reviewed_at' => now(),
            'shared_rejection_reason' => $reason,
        ]);

        if ($question->exam?->creator_id) {
            UserNotification::notifyUser(
                userId: $question->exam->creator_id,
                type: 'shared_question_rejected',
                titleEn: 'Shared Question Needs Revision',
                titleAr: 'ملاحظات على سؤالك في البنك المشترك',
                bodyEn: $reason
                    ? "Your shared bank submission was not approved: {$reason}"
                    : 'Your shared bank submission was returned by an administrator.',
                bodyAr: $reason
                    ? "لم يتم اعتماد السؤال للبنك المشترك: {$reason}"
                    : 'لم يتم اعتماد السؤال للبنك المشترك حالياً.',
                actionUrl: $question->exam_id ? "/studio/exams/{$question->exam_id}" : '/teacher/questions',
                metadata: ['question_id' => $question->id]
            );
        }

        AuditLogger::record(
            $request->user(),
            'shared_bank.rejected',
            $question,
            Str::limit((string) $question->stem, 90),
            ['question_id' => $question->id, 'reason' => $reason],
            $request
        );

        return back()->with('success', 'Shared question marked as rejected.');
    }

    public function restoreTrashItem(Request $request, string $type, int $id): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $model = $this->resolveTrashedModel($type, $id);
        $model->restore();

        AuditLogger::record(
            $request->user(),
            'trash.restored',
            null,
            "Restored {$type} #{$id}",
            ['type' => $type, 'id' => $id],
            $request
        );

        return back()->with('success', "Restored {$type} record #{$id} from Recycle Bin.");
    }

    public function forceDeleteTrashItem(Request $request, string $type, int $id): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $model = $this->resolveTrashedModel($type, $id);
        if ($type === 'users' && $model->id === $request->user()->id) {
            return back()->with('error', 'Cannot permanently delete your own account.');
        }

        $model->forceDelete();

        AuditLogger::record(
            $request->user(),
            'trash.purged',
            null,
            "Permanently deleted {$type} #{$id}",
            ['type' => $type, 'id' => $id],
            $request
        );

        return back()->with('success', "Permanently removed {$type} record #{$id}.");
    }

    private function resolveTrashedModel(string $type, int $id): User|Exam|Question|Group
    {
        return match ($type) {
            'users' => User::onlyTrashed()->findOrFail($id),
            'exams' => Exam::onlyTrashed()->findOrFail($id),
            'questions' => Question::onlyTrashed()->findOrFail($id),
            'groups' => Group::onlyTrashed()->findOrFail($id),
            default => abort(404),
        };
    }

    /**
     * Retry a single failed queued job by UUID.
     */
    public function retryFailedJob(Request $request, string $uuid): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $table = (string) config('queue.failed.table', 'failed_jobs');
        if (! Schema::hasTable($table) || DB::table($table)->where('uuid', $uuid)->doesntExist()) {
            return back()->with('error', 'Failed job record not found.');
        }

        Artisan::call('queue:retry', ['id' => [$uuid]]);

        AuditLogger::record(
            $request->user(),
            'system.job_retried',
            null,
            $uuid,
            [],
            $request
        );

        return back()->with('success', "Queued retry for failed job {$uuid}.");
    }

    /**
     * Retry all failed queued jobs.
     */
    public function retryAllFailedJobs(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $table = (string) config('queue.failed.table', 'failed_jobs');
        $count = Schema::hasTable($table) ? DB::table($table)->count() : 0;

        if ($count === 0) {
            return back()->with('info', 'There are no failed jobs to retry.');
        }

        Artisan::call('queue:retry', ['id' => ['all']]);

        AuditLogger::record(
            $request->user(),
            'system.jobs_retried_all',
            null,
            "{$count} job(s)",
            ['count' => $count],
            $request
        );

        return back()->with('success', "Queued retry for {$count} failed job(s).");
    }

    /**
     * Remove a single failed job record by UUID.
     */
    public function forgetFailedJob(Request $request, string $uuid): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $table = (string) config('queue.failed.table', 'failed_jobs');
        if (! Schema::hasTable($table) || DB::table($table)->where('uuid', $uuid)->doesntExist()) {
            return back()->with('error', 'Failed job record not found.');
        }

        Artisan::call('queue:forget', ['id' => $uuid]);

        AuditLogger::record(
            $request->user(),
            'system.job_forgotten',
            null,
            $uuid,
            [],
            $request
        );

        return back()->with('success', "Removed failed job {$uuid}.");
    }

    /**
     * Clear all failed job records.
     */
    public function flushFailedJobs(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $table = (string) config('queue.failed.table', 'failed_jobs');
        $count = Schema::hasTable($table) ? DB::table($table)->count() : 0;

        if ($count === 0) {
            return back()->with('info', 'Failed jobs table is already empty.');
        }

        Artisan::call('queue:flush');

        AuditLogger::record(
            $request->user(),
            'system.jobs_flushed',
            null,
            "Cleared {$count} job(s)",
            ['count' => $count],
            $request
        );

        return back()->with('success', "Cleared {$count} failed job record(s).");
    }

    private function buildFilteredUsersQuery(Request $request): Builder
    {
        $query = User::query()
            ->with(['groups:id,name,color', 'subscriptionTier:id,name_en,name_ar,slug,is_pro,badge_color'])
            ->withCount(['createdExams', 'attempts', 'advisedGroups']);

        $search = trim($request->string('user_q')->toString());
        if ($search !== '') {
            $query->where(function (Builder $q) use ($search): void {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('headline', 'like', "%{$search}%");
            });
        }

        $role = $request->string('user_role', 'all')->toString();
        match ($role) {
            'admin' => $query->where('role', 'admin'),
            'instructor' => $query->whereIn('role', ['instructor', 'teacher']),
            'student' => $query->where('role', 'student'),
            'pending_teachers' => $query->where('teacher_approval_status', 'pending'),
            'unverified' => $query->whereNull('email_verified_at'),
            'suspended' => $query->where('is_active', false),
            default => null,
        };

        $this->applyDateRangeFilter($query, 'created_at', $request->string('user_from')->toString(), $request->string('user_to')->toString());

        $sort = $request->string('user_sort', 'id')->toString();
        $dir = strtolower($request->string('user_dir', 'desc')->toString()) === 'asc' ? 'asc' : 'desc';

        match ($sort) {
            'name' => $query->orderByRaw("LOWER(name) {$dir}")->orderByDesc('id'),
            'role' => $query->orderBy('role', $dir)->orderBy('teacher_approval_status', $dir)->orderByDesc('id'),
            'activity' => $query->orderByRaw(
                "((SELECT COUNT(*) FROM exams WHERE exams.creator_id = users.id) + (SELECT COUNT(*) FROM exam_attempts WHERE exam_attempts.user_id = users.id)) {$dir}"
            )->orderByDesc('id'),
            'status' => $query->orderBy('is_active', $dir)->orderBy('email_verified_at', $dir)->orderByDesc('id'),
            default => $query->orderBy('id', $dir),
        };

        return $query;
    }

    private function baseExamQuery(): Builder
    {
        return Exam::query()
            ->with(['topic:id,name,color', 'creator:id,name,email'])
            ->withCount([
                'questions',
                'questions as active_questions_count' => fn ($q) => $q->where('is_active', true),
                'attempts as completed_attempts_count' => fn ($q) => $q->where('status', '!=', 'in_progress'),
                'attempts as passed_attempts_count' => fn ($q) => $q->where('passed', true),
            ])
            ->withAvg(['attempts as avg_score' => fn ($q) => $q->where('status', '!=', 'in_progress')], 'final_score');
    }

    private function buildFilteredExamsQuery(Request $request): Builder
    {
        $query = $this->baseExamQuery()->orderByDesc('id');

        $search = trim($request->string('exam_q')->toString());
        if ($search !== '') {
            $query->where(function (Builder $q) use ($search): void {
                $q->where('title', 'like', "%{$search}%")
                    ->orWhereHas('creator', fn (Builder $cq) => $cq->where('name', 'like', "%{$search}%"))
                    ->orWhereHas('topic', fn (Builder $tq) => $tq->where('name', 'like', "%{$search}%"));
            });
        }

        $status = $request->string('exam_status', 'all')->toString();
        if (in_array($status, ['published', 'draft', 'archived'], true)) {
            $query->where('status', $status);
        }

        if ($request->filled('exam_topic_id') && is_numeric($request->input('exam_topic_id'))) {
            $query->where('topic_id', $request->integer('exam_topic_id'));
        }

        return $query;
    }

    private function buildFilteredAttemptsQuery(Request $request): Builder
    {
        $query = ExamAttempt::query()
            ->with(['user:id,name,email', 'exam:id,title,topic_id', 'exam.topic:id,name,color'])
            ->orderByDesc('id');

        $search = trim($request->string('attempt_q')->toString());
        if ($search !== '') {
            $query->where(function (Builder $q) use ($search): void {
                $q->whereHas('user', fn (Builder $uq) => $uq
                    ->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%"))
                    ->orWhereHas('exam', fn (Builder $eq) => $eq->where('title', 'like', "%{$search}%"));
            });
        }

        $status = $request->string('attempt_status', 'all')->toString();
        if (in_array($status, ['completed', 'in_progress', 'expired'], true)) {
            $query->where('status', $status);
        }

        if ($request->filled('attempt_exam_id') && is_numeric($request->input('attempt_exam_id'))) {
            $query->where('exam_id', $request->integer('attempt_exam_id'));
        }

        $passed = $request->string('attempt_passed', 'all')->toString();
        if ($passed === 'passed') {
            $query->where('passed', true);
        } elseif ($passed === 'failed') {
            $query->where('passed', false);
        }

        $this->applyDateRangeFilter($query, 'started_at', $request->string('attempt_from')->toString(), $request->string('attempt_to')->toString());

        return $query;
    }

    private function buildFilteredAuditLogsQuery(Request $request): Builder
    {
        $query = AuditLog::query()
            ->with('actor:id,name,email,role')
            ->orderByDesc('id');

        $search = trim($request->string('audit_q')->toString());
        if ($search !== '') {
            $query->where(function (Builder $q) use ($search): void {
                $q->where('action', 'like', "%{$search}%")
                    ->orWhere('target_label', 'like', "%{$search}%")
                    ->orWhereHas('actor', fn (Builder $aq) => $aq
                        ->where('name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%"));
            });
        }

        $category = $request->string('audit_cat', 'all')->toString();
        if ($category !== '' && $category !== 'all' && preg_match('/^[a-z_]+$/', $category) === 1) {
            $query->where('action', 'like', "{$category}.%");
        }

        $this->applyDateRangeFilter($query, 'created_at', $request->string('audit_from')->toString(), $request->string('audit_to')->toString());

        return $query;
    }

    private function applyDateRangeFilter(Builder $query, string $column, string $from, string $to): void
    {
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) === 1) {
            $query->where($column, '>=', Carbon::parse($from)->startOfDay());
        }

        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $to) === 1) {
            $query->where($column, '<=', Carbon::parse($to)->endOfDay());
        }
    }

    /**
     * @param  Collection<int|string, int|string>  $sessionCounts
     * @return array<string, mixed>
     */
    private function mapUserRow(User $u, Collection $sessionCounts): array
    {
        return [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'role' => $u->role,
            'subscription_tier_id' => $u->subscription_tier_id,
            'subscription_tier' => $u->subscriptionTier ? [
                'id' => $u->subscriptionTier->id,
                'name_en' => $u->subscriptionTier->name_en,
                'name_ar' => $u->subscriptionTier->name_ar,
                'slug' => $u->subscriptionTier->slug,
                'is_pro' => (bool) $u->subscriptionTier->is_pro,
                'badge_color' => $u->subscriptionTier->badge_color,
            ] : null,
            'subscription_expires_at' => $u->subscription_expires_at?->toIso8601String(),
            'admin_subrole' => $u->effectiveAdminSubrole(),
            'two_factor_enabled' => $u->hasTwoFactorEnabled(),
            'teacher_approval_status' => $u->teacher_approval_status ?? 'approved',
            'teacher_rejection_reason' => $u->teacher_rejection_reason,
            'headline' => $u->headline,
            'is_active' => (bool) $u->is_active,
            'email_verified' => $u->hasVerifiedEmail(),
            'email_verified_at' => $u->email_verified_at?->toIso8601String(),
            'active_sessions_count' => (int) ($sessionCounts[$u->id] ?? 0),
            'created_exams_count' => $u->created_exams_count,
            'advised_groups_count' => $u->advised_groups_count,
            'attempts_count' => $u->attempts_count,
            'groups' => $u->groups->map(fn (Group $g) => [
                'id' => $g->id,
                'name' => $g->name,
                'color' => $g->color,
            ])->values(),
            'created_at' => $u->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function mapExamRow(Exam $exam): array
    {
        $completed = (int) $exam->completed_attempts_count;
        $passed = (int) $exam->passed_attempts_count;

        return [
            'id' => $exam->id,
            'title' => $exam->title,
            'slug' => $exam->slug,
            'status' => $exam->status,
            'adaptive_mode' => $exam->adaptive_mode,
            'min_questions' => $exam->min_questions,
            'max_questions' => $exam->max_questions,
            'time_limit_minutes' => $exam->time_limit_minutes,
            'topic' => $exam->topic,
            'creator' => $exam->creator,
            'questions_count' => $exam->questions_count,
            'active_questions_count' => $exam->active_questions_count,
            'completed_attempts_count' => $completed,
            'avg_score' => $exam->avg_score !== null ? round((float) $exam->avg_score, 1) : null,
            'pass_rate' => $completed > 0 ? round(($passed / $completed) * 100, 1) : null,
            'created_at' => $exam->created_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function mapAttemptRow(ExamAttempt $a, AdaptiveEngineService $engine): array
    {
        return [
            'id' => $a->id,
            'candidate' => $a->user,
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
            'started_at' => $a->started_at?->toIso8601String(),
            'completed_at' => $a->completed_at?->toIso8601String(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function mapAuditLogRow(AuditLog $log): array
    {
        return [
            'id' => $log->id,
            'action' => $log->action,
            'target_type' => $log->target_type,
            'target_id' => $log->target_id,
            'target_label' => $log->target_label,
            'metadata' => $log->metadata,
            'ip_address' => $log->ip_address,
            'created_at' => $log->created_at?->toIso8601String(),
            'actor' => $log->actor ? [
                'id' => $log->actor->id,
                'name' => $log->actor->name,
                'email' => $log->actor->email,
                'role' => $log->actor->role,
            ] : null,
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array<string, mixed>
     */
    private function formatPaginator(LengthAwarePaginator $paginator, array $items): array
    {
        return [
            'data' => $items,
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
            'from' => $paginator->firstItem(),
            'to' => $paginator->lastItem(),
        ];
    }

    /**
     * Build 14-day growth trend, topic pass-rate breakdown, and platform theta distribution.
     *
     * @return array<string, mixed>
     */
    private function buildOverviewAnalytics(AdaptiveEngineService $engine): array
    {
        $days = 14;
        $startDate = now()->subDays($days - 1)->startOfDay();

        $userDates = User::query()
            ->where('created_at', '>=', $startDate)
            ->pluck('created_at')
            ->countBy(fn ($dt): string => Carbon::parse($dt)->format('Y-m-d'));

        $attemptDates = ExamAttempt::query()
            ->whereNotNull('started_at')
            ->where('started_at', '>=', $startDate)
            ->pluck('started_at')
            ->countBy(fn ($dt): string => Carbon::parse($dt)->format('Y-m-d'));

        $dailyTrend = [];
        for ($i = $days - 1; $i >= 0; $i--) {
            $day = now()->subDays($i);
            $key = $day->format('Y-m-d');
            $dailyTrend[] = [
                'date' => $key,
                'label' => $day->format('M j'),
                'registrations' => (int) ($userDates[$key] ?? 0),
                'attempts' => (int) ($attemptDates[$key] ?? 0),
            ];
        }

        $completedAttempts = ExamAttempt::query()
            ->where('status', '!=', 'in_progress')
            ->where('is_practice', false)
            ->with('exam:id,topic_id')
            ->get(['id', 'exam_id', 'current_theta', 'final_score', 'passed']);

        $topicsById = Topic::query()->get(['id', 'name', 'color'])->keyBy('id');

        $topicPerformance = $completedAttempts
            ->groupBy(fn (ExamAttempt $a): string => (string) ($a->exam?->topic_id ?? 'general'))
            ->map(function (Collection $group, string $topicKey) use ($topicsById): array {
                $topic = $topicKey !== 'general' ? $topicsById->get((int) $topicKey) : null;
                $total = $group->count();
                $passed = $group->where('passed', true)->count();

                return [
                    'topic_id' => $topic?->id,
                    'name' => $topic?->name ?? 'General',
                    'color' => $topic?->color ?? '#64748b',
                    'attempts_count' => $total,
                    'passed_count' => $passed,
                    'pass_rate' => $total > 0 ? round(($passed / $total) * 100, 1) : 0.0,
                    'avg_score' => round((float) $group->avg('final_score'), 1),
                ];
            })
            ->sortByDesc('attempts_count')
            ->values()
            ->all();

        $buckets = [
            'very_low' => ['bucket' => 'very_low', 'range' => '-3.0 .. -1.5', 'count' => 0],
            'low' => ['bucket' => 'low', 'range' => '-1.5 .. -0.5', 'count' => 0],
            'mid' => ['bucket' => 'mid', 'range' => '-0.5 .. +0.5', 'count' => 0],
            'high' => ['bucket' => 'high', 'range' => '+0.5 .. +1.5', 'count' => 0],
            'very_high' => ['bucket' => 'very_high', 'range' => '+1.5 .. +3.0', 'count' => 0],
        ];

        foreach ($completedAttempts as $attempt) {
            $theta = (float) $attempt->current_theta;
            $bucketKey = match (true) {
                $theta < -1.5 => 'very_low',
                $theta < -0.5 => 'low',
                $theta < 0.5 => 'mid',
                $theta < 1.5 => 'high',
                default => 'very_high',
            };
            $buckets[$bucketKey]['count']++;
        }

        return [
            'dailyTrend' => $dailyTrend,
            'topicPerformance' => $topicPerformance,
            'thetaDistribution' => array_values($buckets),
            'avgTheta' => $completedAttempts->isNotEmpty() ? round((float) $completedAttempts->avg('current_theta'), 2) : 0.0,
            'avgBand' => $completedAttempts->isNotEmpty()
                ? $engine->proficiencyBand((float) $completedAttempts->avg('current_theta'))
                : 'Proficient',
        ];
    }

    /**
     * Gather AI integration, queue health, and runtime environment diagnostics.
     *
     * @return array<string, mixed>
     */
    private function buildSystemHealth(): array
    {
        $geminiConfigured = trim((string) config('services.gemini.key', '')) !== '';
        $jobsTable = (string) config('queue.connections.database.table', 'jobs');
        $failedTable = (string) config('queue.failed.table', 'failed_jobs');

        $pendingJobsCount = Schema::hasTable($jobsTable)
            ? DB::table($jobsTable)->count()
            : 0;

        $failedJobsCount = 0;
        $failedJobs = [];
        if (Schema::hasTable($failedTable)) {
            $failedJobsCount = DB::table($failedTable)->count();
            $failedJobs = DB::table($failedTable)
                ->orderByDesc('failed_at')
                ->limit(20)
                ->get(['id', 'uuid', 'connection', 'queue', 'failed_at', 'exception'])
                ->map(fn (object $row): array => [
                    'id' => $row->id,
                    'uuid' => $row->uuid,
                    'connection' => $row->connection,
                    'queue' => $row->queue,
                    'failed_at' => (string) $row->failed_at,
                    'summary' => Str::limit(Str::before(trim((string) $row->exception), "\n"), 180),
                ])
                ->all();
        }

        $mailer = (string) config('mail.default', 'log');
        $settings = SiteSetting::current();

        $scheduledTasks = [
            [
                'command' => 'exams:finalize-expired',
                'schedule' => 'Every 15 minutes',
                'last_run' => Cache::get('scheduler_last_run:exams:finalize-expired'),
            ],
            [
                'command' => 'exams:send-deadline-reminders',
                'schedule' => 'Daily at 08:00',
                'last_run' => Cache::get('scheduler_last_run:exams:send-deadline-reminders'),
            ],
            [
                'command' => 'system:prune-stale',
                'schedule' => 'Weekly on Sunday 03:00',
                'last_run' => Cache::get('scheduler_last_run:system:prune-stale'),
            ],
        ];

        return [
            'ai' => [
                'gemini_configured' => $geminiConfigured,
                'ai_enabled' => (bool) ($settings->ai_enabled ?? true),
                'gemini_model' => (string) ($settings->ai_model ?: config('services.gemini.model', 'gemini-2.5-flash')),
                'active_provider' => $geminiConfigured ? 'gemini' : 'local_synthesizer',
            ],
            'scheduler' => $scheduledTasks,
            'queue' => [
                'connection' => (string) config('queue.default', 'database'),
                'pending_jobs_count' => $pendingJobsCount,
                'failed_jobs_count' => $failedJobsCount,
                'failed_jobs' => $failedJobs,
            ],
            'environment' => [
                'php_version' => PHP_VERSION,
                'laravel_version' => app()->version(),
                'app_env' => (string) config('app.env', 'local'),
                'db_connection' => (string) config('database.default', 'sqlite'),
                'cache_store' => (string) config('cache.default', 'database'),
                'session_driver' => (string) config('session.driver', 'database'),
                'mail_mailer' => $mailer,
                'mail_host' => (string) (config("mail.mailers.{$mailer}.host") ?? ''),
                'mail_from' => (string) config('mail.from.address', ''),
                'storage_linked' => is_dir(public_path('storage')) || is_link(public_path('storage')),
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function buildAiGovernance(SiteSetting $settings): array
    {
        $todayStart = now()->startOfDay();
        $monthStart = now()->startOfMonth();

        $requestsToday = AiUsageLog::query()->where('created_at', '>=', $todayStart)->count();
        $requestsMonth = AiUsageLog::query()->where('created_at', '>=', $monthStart)->count();
        $totalRequests = AiUsageLog::query()->count();
        $failedCount = AiUsageLog::query()->where('status', 'failed')->count();
        $blockedCount = AiUsageLog::query()->whereIn('status', ['blocked_quota', 'disabled'])->count();
        $tokensMonth = (int) AiUsageLog::query()->where('created_at', '>=', $monthStart)->sum('estimated_tokens');

        $topUsers = AiUsageLog::query()
            ->selectRaw('user_id, COUNT(*) as requests_count, COALESCE(SUM(items_generated), 0) as items_count, COALESCE(SUM(estimated_tokens), 0) as tokens_count')
            ->where('created_at', '>=', $monthStart)
            ->whereNotNull('user_id')
            ->groupBy('user_id')
            ->orderByDesc('requests_count')
            ->limit(10)
            ->get();

        $userMap = User::withTrashed()
            ->whereIn('id', $topUsers->pluck('user_id')->all())
            ->get(['id', 'name', 'email', 'role'])
            ->keyBy('id');

        $recentLogs = AiUsageLog::query()
            ->with(['user:id,name,email,role', 'exam:id,title'])
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(fn (AiUsageLog $log): array => [
                'id' => $log->id,
                'user_name' => $log->user?->name,
                'user_email' => $log->user?->email,
                'exam_title' => $log->exam?->title,
                'context' => $log->context,
                'provider' => $log->provider,
                'model' => $log->model,
                'items_requested' => $log->items_requested,
                'items_generated' => $log->items_generated,
                'estimated_tokens' => $log->estimated_tokens,
                'status' => $log->status,
                'error_message' => $log->error_message,
                'created_at' => $log->created_at?->toIso8601String(),
            ]);

        return [
            'summary' => [
                'ai_enabled' => (bool) ($settings->ai_enabled ?? true),
                'ai_model' => $settings->ai_model ?? 'gemini-2.5-flash',
                'available_models' => SiteSetting::AVAILABLE_AI_MODELS,
                'ai_daily_quota' => (int) ($settings->ai_daily_quota ?? 30),
                'ai_monthly_quota' => (int) ($settings->ai_monthly_quota ?? 300),
                'requests_today' => $requestsToday,
                'requests_month' => $requestsMonth,
                'total_requests' => $totalRequests,
                'failed_count' => $failedCount,
                'blocked_count' => $blockedCount,
                'estimated_tokens_month' => $tokensMonth,
            ],
            'topUsers' => $topUsers->map(function (object $row) use ($userMap): array {
                $user = $userMap->get($row->user_id);

                return [
                    'user_id' => $row->user_id,
                    'name' => $user?->name ?? "User #{$row->user_id}",
                    'email' => $user?->email,
                    'role' => $user?->role,
                    'requests_count' => (int) $row->requests_count,
                    'items_count' => (int) $row->items_count,
                    'tokens_count' => (int) $row->tokens_count,
                ];
            })->values(),
            'recentLogs' => $recentLogs->values(),
        ];
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array{ids: Collection<int, int>, label: string|null}
     */
    private function resolveBroadcastRecipients(array $validated): array
    {
        return match ($validated['audience']) {
            'all' => [
                'ids' => User::query()->where('is_active', true)->pluck('id'),
                'label' => null,
            ],
            'students' => [
                'ids' => User::query()->where('is_active', true)->where('role', 'student')->pluck('id'),
                'label' => null,
            ],
            'instructors' => [
                'ids' => User::query()->where('is_active', true)->whereIn('role', ['instructor', 'teacher'])->pluck('id'),
                'label' => null,
            ],
            'group' => $this->resolveGroupRecipients((int) $validated['group_id']),
            'user' => $this->resolveSingleUserRecipient((int) $validated['target_user_id']),
        };
    }

    /**
     * @return array{ids: Collection<int, int>, label: string}
     */
    private function resolveGroupRecipients(int $groupId): array
    {
        $group = Group::query()->findOrFail($groupId);

        return [
            'ids' => $group->members()->where('users.is_active', true)->pluck('users.id'),
            'label' => $group->name,
        ];
    }

    /**
     * @return array{ids: Collection<int, int>, label: string}
     */
    private function resolveSingleUserRecipient(int $userId): array
    {
        $targetUser = User::query()->findOrFail($userId);

        return [
            'ids' => collect([$targetUser->id]),
            'label' => "{$targetUser->name} ({$targetUser->email})",
        ];
    }
}
