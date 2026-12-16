<?php

namespace App\Http\Controllers;

use App\Models\AiUsageLog;
use App\Models\LoginHistory;
use App\Models\SiteSetting;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionTier;
use App\Services\PlanEntitlementService;
use App\Services\TotpService;
use App\Support\MediaStorage;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class AccountController extends Controller
{
    public function edit(Request $request, TotpService $totp, PlanEntitlementService $entitlements): Response
    {
        $user = $request->user();
        abort_unless($user !== null, 403);

        $completedAttempts = $user->attempts()->where('status', '!=', 'in_progress')->count();
        $passedAttempts = $user->attempts()->where('passed', true)->count();
        $pendingSecret = $request->session()->get('two_factor_setup_secret');
        $settings = SiteSetting::current();
        $siteName = $settings->site_name_en ?: config('app.name', 'Adaptive Exams');

        $loginHistories = LoginHistory::query()
            ->where('user_id', $user->id)
            ->orderByDesc('logged_in_at')
            ->limit(15)
            ->get()
            ->map(fn (LoginHistory $log): array => [
                'id' => $log->id,
                'ip_address' => $log->ip_address,
                'user_agent' => $log->user_agent,
                'status' => $log->status,
                'logged_in_at' => $log->logged_in_at?->toIso8601String(),
            ]);

        $subscriptionSummary = $entitlements->describeUserSubscription($user);
        $hasSubscriptionTables = Schema::hasTable('subscription_features')
            && Schema::hasTable('subscription_tiers')
            && Schema::hasTable('subscription_tier_features');

        $aiMonthlyLimit = $entitlements->featureLimit($user, 'ai_monthly_quota');
        $siteAiMonthlyLimit = (int) ($settings->ai_monthly_quota ?? 300);
        if (! $user->isAdmin() && $siteAiMonthlyLimit > 0) {
            $aiMonthlyLimit = $aiMonthlyLimit !== null
                ? min($aiMonthlyLimit, $siteAiMonthlyLimit)
                : $siteAiMonthlyLimit;
        }

        $aiMonthUsed = AiUsageLog::query()
            ->where('user_id', $user->id)
            ->where('created_at', '>=', now()->startOfMonth())
            ->whereIn('status', ['success', 'fallback'])
            ->count();

        $practiceUsed30d = $user->attempts()
            ->where('is_practice', true)
            ->where('created_at', '>=', now()->subDays(30))
            ->count();

        $unlimitedPractice = $entitlements->canUseFeature($user, 'unlimited_practice_mistake_bank');

        $featuresList = [];
        $availableTiers = [];

        if ($hasSubscriptionTables) {
            $activeFeatures = SubscriptionFeature::query()
                ->where('is_active', true)
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get();

            $relevantAudiences = match (true) {
                $user->isAdmin() => ['all', 'teacher', 'student'],
                $user->isInstructor() => ['all', 'teacher'],
                default => ['all', 'student'],
            };

            $featuresList = $activeFeatures
                ->map(fn (SubscriptionFeature $feat): array => [
                    'key' => $feat->key,
                    'name_en' => $feat->name_en,
                    'name_ar' => $feat->name_ar,
                    'category' => $feat->category,
                    'value_type' => $feat->value_type,
                    'is_pro_only' => (bool) $feat->is_pro_only,
                    'enabled' => (bool) ($subscriptionSummary['features'][$feat->key] ?? false),
                    'limit_value' => $subscriptionSummary['limits'][$feat->key] ?? null,
                ])
                ->values()
                ->all();

            $availableTiers = SubscriptionTier::query()
                ->where('is_active', true)
                ->whereIn('audience', $relevantAudiences)
                ->withCount(['tierFeatures as enabled_features_count' => fn ($q) => $q->where('is_enabled', true)])
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get()
                ->map(fn (SubscriptionTier $tier): array => [
                    'id' => $tier->id,
                    'slug' => $tier->slug,
                    'name_en' => $tier->name_en,
                    'name_ar' => $tier->name_ar,
                    'description_en' => $tier->description_en,
                    'description_ar' => $tier->description_ar,
                    'audience' => $tier->audience,
                    'price_monthly' => (float) $tier->price_monthly,
                    'price_yearly' => (float) $tier->price_yearly,
                    'currency' => $tier->currency,
                    'badge_color' => $tier->badge_color ?: '#4f46e5',
                    'is_pro' => (bool) $tier->is_pro,
                    'is_featured' => (bool) $tier->is_featured,
                    'is_default' => (bool) $tier->is_default,
                    'enabled_features_count' => (int) ($tier->enabled_features_count ?? 0),
                ])
                ->values()
                ->all();
        }

        return Inertia::render('Account/Edit', [
            'account' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'headline' => $user->headline ?? '',
                'role' => $user->role,
                'admin_subrole' => $user->effectiveAdminSubrole(),
                'avatar_url' => $user->avatarUrl(),
                'created_at' => $user->created_at?->toIso8601String(),
            ],
            'connectedProviders' => $user->socialAccounts()->pluck('provider')->values(),
            'accountStats' => [
                'completed_attempts' => $completedAttempts,
                'passed_attempts' => $passedAttempts,
                'created_exams' => $user->isInstructor() ? $user->createdExams()->count() : 0,
                'enrolled_groups' => $user->groups()->count(),
            ],
            'twoFactor' => [
                'enabled' => $user->hasTwoFactorEnabled(),
                'confirmed_at' => $user->two_factor_confirmed_at?->toIso8601String(),
                'pending_secret' => is_string($pendingSecret) ? $pendingSecret : null,
                'pending_uri' => is_string($pendingSecret)
                    ? $totp->provisioningUri($siteName, $user->email, $pendingSecret)
                    : null,
                'recovery_codes_count' => is_array($user->two_factor_recovery_codes)
                    ? count($user->two_factor_recovery_codes)
                    : 0,
                'just_recovery_codes' => $request->session()->get('two_factor_just_recovery_codes', []),
            ],
            'loginHistories' => $loginHistories,
            'subscriptionOverview' => [
                'current' => $subscriptionSummary,
                'usage' => [
                    'ai_month_used' => $aiMonthUsed,
                    'ai_monthly_limit' => $aiMonthlyLimit,
                    'practice_30d_used' => $practiceUsed30d,
                    'unlimited_practice' => $unlimitedPractice,
                    'practice_limit' => $unlimitedPractice ? null : 3,
                ],
                'features' => $featuresList,
                'available_tiers' => $availableTiers,
            ],
        ]);
    }

    public function updateProfile(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', Rule::unique('users', 'email')->ignore($user->id)],
            'headline' => ['nullable', 'string', 'max:140'],
            'avatar' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'remove_avatar' => ['nullable', 'boolean'],
        ]);

        $avatarPath = $user->avatar_path;

        if ($request->boolean('remove_avatar') && $avatarPath) {
            $this->deleteLocalAvatar($avatarPath);
            $avatarPath = null;
        }

        if ($request->hasFile('avatar')) {
            if ($avatarPath) {
                $this->deleteLocalAvatar($avatarPath);
            }
            $avatarPath = $request->file('avatar')->store('avatars', 'public');
        }

        $emailChanged = $validated['email'] !== $user->email;

        $user->update([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'headline' => ($validated['headline'] ?? null) ?: null,
            'avatar_path' => $avatarPath,
        ]);

        if ($emailChanged) {
            $user->forceFill(['email_verified_at' => null])->save();
            $user->sendEmailVerificationNotification();

            return back()->with('success', 'Your profile has been updated. Please verify your new email address.');
        }

        return back()->with('success', 'Your account profile has been updated.');
    }

    public function updatePassword(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);

        $validated = $request->validate([
            'current_password' => ['required', 'string', 'current_password'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $user->update([
            'password' => $validated['password'],
        ]);

        return back()->with('success', 'Your password has been updated.');
    }

    public function destroyAvatar(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);

        if ($user->avatar_path) {
            $this->deleteLocalAvatar($user->avatar_path);
            $user->update(['avatar_path' => null]);
        }

        return back()->with('success', 'Profile picture removed.');
    }

    public function setupTwoFactor(Request $request, TotpService $totp): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);

        $request->session()->put('two_factor_setup_secret', $totp->generateSecret());

        return back()->with('success', 'Two-factor authentication key generated. Scan the QR code and confirm with a 6-digit code.');
    }

    public function confirmTwoFactor(Request $request, TotpService $totp): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);

        $validated = $request->validate([
            'code' => ['required', 'string', 'max:16'],
        ]);

        $secret = (string) $request->session()->get('two_factor_setup_secret', '');
        if ($secret === '' || ! $totp->verifyCode($secret, $validated['code'])) {
            return back()->withErrors([
                'two_factor_code' => 'Invalid verification code. Please check your authenticator app time and try again.',
            ]);
        }

        $recoveryCodes = $totp->generateRecoveryCodes();

        $user->forceFill([
            'two_factor_secret' => $secret,
            'two_factor_recovery_codes' => $recoveryCodes,
            'two_factor_confirmed_at' => now(),
        ])->save();

        $request->session()->forget('two_factor_setup_secret');
        $request->session()->flash('two_factor_just_recovery_codes', $recoveryCodes);

        return back()->with('success', 'Two-factor authentication enabled. Save your recovery codes in a safe place.');
    }

    public function disableTwoFactor(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user !== null, 403);

        $request->validate([
            'current_password' => ['required', 'string', 'current_password'],
        ]);

        $user->forceFill([
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ])->save();

        $request->session()->forget(['two_factor_setup_secret', 'two_factor_just_recovery_codes']);

        return back()->with('success', 'Two-factor authentication has been disabled.');
    }

    private function deleteLocalAvatar(string $path): void
    {
        MediaStorage::deletePublicFile($path);
    }
}
