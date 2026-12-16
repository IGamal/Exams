<?php

namespace App\Http\Middleware;

use App\Models\SiteSetting;
use App\Models\UserNotification;
use App\Services\PlanEntitlementService;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $settings = SiteSetting::current();

        return [
            ...parent::share($request),
            'notifications' => function () use ($user): array {
                if (! $user) {
                    return [
                        'unread_count' => 0,
                        'items' => [],
                    ];
                }

                $unreadCount = UserNotification::query()
                    ->where('user_id', $user->id)
                    ->whereNull('read_at')
                    ->count();

                $recentNotifications = UserNotification::query()
                    ->where('user_id', $user->id)
                    ->orderByDesc('id')
                    ->limit(12)
                    ->get()
                    ->map(fn (UserNotification $n): array => [
                        'id' => $n->id,
                        'type' => $n->type,
                        'title_en' => $n->title_en,
                        'title_ar' => $n->title_ar,
                        'body_en' => $n->body_en,
                        'body_ar' => $n->body_ar,
                        'action_url' => $n->action_url,
                        'read_at' => $n->read_at?->toIso8601String(),
                        'created_at' => $n->created_at?->toIso8601String(),
                    ])
                    ->values()
                    ->all();

                return [
                    'unread_count' => $unreadCount,
                    'items' => $recentNotifications,
                ];
            },
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role,
                    'admin_subrole' => $user->effectiveAdminSubrole(),
                    'two_factor_enabled' => $user->hasTwoFactorEnabled(),
                    'teacher_approval_status' => $user->teacher_approval_status ?? 'approved',
                    'teacher_rejection_reason' => $user->teacher_rejection_reason,
                    'headline' => $user->headline,
                    'avatar_url' => $user->avatarUrl(),
                    'is_active' => $user->is_active,
                    'email_verified' => $user->hasVerifiedEmail(),
                    'must_change_password' => (bool) $user->must_change_password,
                    'is_instructor' => $user->isInstructor(),
                    'is_teacher' => $user->isTeacher(),
                    'is_admin' => $user->isAdmin(),
                    'subscription' => app(PlanEntitlementService::class)->describeUserSubscription($user),
                ] : null,
            ],
            'siteSettings' => [
                'site_name_en' => $settings->site_name_en,
                'site_name_ar' => $settings->site_name_ar,
                'tagline_en' => $settings->tagline_en,
                'tagline_ar' => $settings->tagline_ar,
                'announcement_en' => $settings->announcement_en,
                'announcement_ar' => $settings->announcement_ar,
                'default_locale' => $settings->default_locale,
                'default_theme' => $settings->default_theme,
                'allow_registration' => $settings->allow_registration,
                'allow_teacher_registration' => $settings->allow_teacher_registration,
                'require_teacher_approval' => (bool) $settings->require_teacher_approval,
                'default_proctoring_enabled' => (bool) $settings->default_proctoring_enabled,
                'default_require_fullscreen' => (bool) $settings->default_require_fullscreen,
                'default_max_violations' => $settings->default_max_violations,
                'default_time_limit_minutes' => (int) ($settings->default_time_limit_minutes ?? 15),
                'default_adaptive_mode' => $settings->default_adaptive_mode ?? 'irt_3pl',
                'maintenance_mode' => $settings->maintenance_mode,
                'support_email' => $settings->support_email,
                'ai_enabled' => (bool) ($settings->ai_enabled ?? true),
                'ai_model' => $settings->ai_model ?? 'gemini-2.5-flash',
                'ai_daily_quota' => (int) ($settings->ai_daily_quota ?? 30),
                'ai_monthly_quota' => (int) ($settings->ai_monthly_quota ?? 300),
                'logo_url' => $settings->logoUrl(),
                'favicon_url' => $settings->faviconUrl(),
                'certificate_signature_url' => $settings->certificateSignatureUrl(),
                'certificate_signer_name' => $settings->certificate_signer_name,
                'certificate_signer_title' => $settings->certificate_signer_title,
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'new_api_token' => fn () => $request->session()->get('new_api_token'),
                'new_webhook_secret' => fn () => $request->session()->get('new_webhook_secret'),
            ],
        ];
    }
}
