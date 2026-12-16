<?php

namespace App\Services;

use App\Models\SubscriptionFeature;
use App\Models\SubscriptionTier;
use App\Models\User;
use Illuminate\Support\Facades\Schema;

class PlanEntitlementService
{
    /**
     * Check whether a user is entitled to use a given feature key based on Admin subscription rules.
     */
    public function canUseFeature(?User $user, string $featureKey): bool
    {
        if (! $user) {
            return false;
        }

        if ($user->isAdmin()) {
            return true;
        }

        if (
            ! Schema::hasTable('subscription_features')
            || ! Schema::hasTable('subscription_tiers')
            || ! Schema::hasTable('subscription_tier_features')
        ) {
            return true;
        }

        $feature = SubscriptionFeature::query()->where('key', $featureKey)->first();

        // If no subscription catalog rule is configured for this key (e.g. minimal test DBs), allow by default
        if (! $feature) {
            return true;
        }

        if (! $feature->is_active) {
            return false;
        }

        $tier = $this->resolveEffectiveTier($user);

        if (! $tier) {
            return ! $feature->is_pro_only;
        }

        if ($feature->is_pro_only && ! $tier->is_pro) {
            return false;
        }

        $pivot = $tier->tierFeatures()
            ->where('subscription_feature_id', $feature->id)
            ->first();

        if ($pivot !== null) {
            return (bool) $pivot->is_enabled;
        }

        return ! $feature->is_pro_only;
    }

    /**
     * Resolve an integer quota limit for a limit-typed feature (null means unlimited).
     */
    public function featureLimit(?User $user, string $featureKey): ?int
    {
        if (! $user || $user->isAdmin()) {
            return null;
        }

        if (
            ! Schema::hasTable('subscription_features')
            || ! Schema::hasTable('subscription_tiers')
            || ! Schema::hasTable('subscription_tier_features')
        ) {
            return null;
        }

        $feature = SubscriptionFeature::query()->where('key', $featureKey)->first();
        if (! $feature) {
            return null;
        }

        $tier = $this->resolveEffectiveTier($user);
        if (! $tier) {
            return null;
        }

        $pivot = $tier->tierFeatures()
            ->where('subscription_feature_id', $feature->id)
            ->where('is_enabled', true)
            ->first();

        return $pivot?->limit_value !== null ? (int) $pivot->limit_value : null;
    }

    public function resolveEffectiveTier(?User $user): ?SubscriptionTier
    {
        if (! $user) {
            return null;
        }

        $isExpired = $user->subscription_expires_at !== null && $user->subscription_expires_at->isPast();
        if (! $isExpired && $user->subscription_tier_id) {
            $tier = $user->relationLoaded('subscriptionTier')
                ? $user->subscriptionTier
                : $user->subscriptionTier()->first();

            if ($tier && $tier->is_active) {
                return $tier;
            }
        }

        return SubscriptionTier::query()
            ->where('is_default', true)
            ->where('is_active', true)
            ->first();
    }

    /**
     * Build a frontend-ready entitlement summary for shared Inertia props and Studio checks.
     *
     * @return array<string, mixed>
     */
    public function describeUserSubscription(?User $user): array
    {
        if (! $user) {
            return [
                'is_pro' => false,
                'tier' => null,
                'features' => [],
                'limits' => [],
            ];
        }

        if ($user->isAdmin()) {
            $allKeys = Schema::hasTable('subscription_features')
                ? SubscriptionFeature::query()->where('is_active', true)->pluck('key')->all()
                : [];
            $featuresMap = collect($allKeys)->mapWithKeys(fn (string $k): array => [$k => true])->all();

            return [
                'is_pro' => true,
                'tier' => [
                    'id' => null,
                    'slug' => 'admin-unlimited',
                    'name_en' => 'Administrator (Full Access)',
                    'name_ar' => 'مدير النظام (صلاحيات كاملة)',
                    'badge_color' => '#059669',
                    'is_pro' => true,
                ],
                'features' => $featuresMap,
                'limits' => [],
            ];
        }

        $tier = $this->resolveEffectiveTier($user);
        $featuresMap = [];
        $limitsMap = [];

        if (Schema::hasTable('subscription_features')) {
            $allFeatures = SubscriptionFeature::query()->where('is_active', true)->get();
            foreach ($allFeatures as $feat) {
                $featuresMap[$feat->key] = $this->canUseFeature($user, $feat->key);
                if ($feat->value_type === 'limit') {
                    $limitsMap[$feat->key] = $this->featureLimit($user, $feat->key);
                }
            }
        }

        return [
            'is_pro' => $tier !== null && $tier->is_pro,
            'tier' => $tier ? [
                'id' => $tier->id,
                'slug' => $tier->slug,
                'name_en' => $tier->name_en,
                'name_ar' => $tier->name_ar,
                'badge_color' => $tier->badge_color ?: '#4f46e5',
                'is_pro' => (bool) $tier->is_pro,
                'expires_at' => $user->subscription_expires_at?->toIso8601String(),
            ] : null,
            'features' => $featuresMap,
            'limits' => $limitsMap,
        ];
    }
}
