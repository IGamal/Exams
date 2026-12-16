<?php

namespace App\Http\Controllers;

use App\Models\SubscriptionFeature;
use App\Models\SubscriptionTier;
use App\Models\SubscriptionTierFeature;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AdminSubscriptionController extends Controller
{
    /**
     * Build the subscription tiers, feature catalog, and KPI summary payload for Admin/Index.
     *
     * @return array<string, mixed>
     */
    public static function buildAdminPayload(): array
    {
        if (
            ! Schema::hasTable('subscription_tiers')
            || ! Schema::hasTable('subscription_features')
            || ! Schema::hasTable('subscription_tier_features')
        ) {
            return [
                'tiers' => [],
                'features' => [],
                'summary' => [
                    'total_tiers' => 0,
                    'active_tiers' => 0,
                    'pro_tiers' => 0,
                    'total_features' => 0,
                    'pro_only_features' => 0,
                    'free_features' => 0,
                ],
                'categories' => SubscriptionFeature::CATEGORIES,
                'audiences' => SubscriptionTier::AUDIENCES,
                'currencies' => SubscriptionTier::CURRENCIES,
            ];
        }

        $tiers = SubscriptionTier::query()
            ->with('tierFeatures')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $features = SubscriptionFeature::query()
            ->withCount([
                'tierFeatures as enabled_tiers_count' => fn ($q) => $q->where('is_enabled', true),
            ])
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $mappedTiers = $tiers->map(function (SubscriptionTier $tier): array {
            $assignments = [];
            $enabledCount = 0;

            foreach ($tier->tierFeatures as $tf) {
                $enabled = (bool) $tf->is_enabled;
                if ($enabled) {
                    $enabledCount++;
                }

                $assignments[(string) $tf->subscription_feature_id] = [
                    'feature_id' => (int) $tf->subscription_feature_id,
                    'is_enabled' => $enabled,
                    'limit_value' => $tf->limit_value !== null ? (int) $tf->limit_value : null,
                ];
            }

            return [
                'id' => $tier->id,
                'name_en' => $tier->name_en,
                'name_ar' => $tier->name_ar,
                'slug' => $tier->slug,
                'description_en' => $tier->description_en ?? '',
                'description_ar' => $tier->description_ar ?? '',
                'audience' => $tier->audience,
                'price_monthly' => (float) $tier->price_monthly,
                'price_yearly' => (float) $tier->price_yearly,
                'currency' => $tier->currency,
                'badge_color' => $tier->badge_color ?: '#4f46e5',
                'is_pro' => (bool) $tier->is_pro,
                'is_featured' => (bool) $tier->is_featured,
                'is_default' => (bool) $tier->is_default,
                'is_active' => (bool) $tier->is_active,
                'sort_order' => (int) $tier->sort_order,
                'enabled_features_count' => $enabledCount,
                'feature_assignments' => $assignments,
                'created_at' => $tier->created_at?->toIso8601String(),
                'updated_at' => $tier->updated_at?->toIso8601String(),
            ];
        })->values();

        $mappedFeatures = $features->map(fn (SubscriptionFeature $feature): array => [
            'id' => $feature->id,
            'key' => $feature->key,
            'name_en' => $feature->name_en,
            'name_ar' => $feature->name_ar,
            'description_en' => $feature->description_en ?? '',
            'description_ar' => $feature->description_ar ?? '',
            'category' => $feature->category,
            'value_type' => $feature->value_type,
            'is_pro_only' => (bool) $feature->is_pro_only,
            'is_active' => (bool) $feature->is_active,
            'sort_order' => (int) $feature->sort_order,
            'enabled_tiers_count' => (int) $feature->enabled_tiers_count,
        ])->values();

        return [
            'tiers' => $mappedTiers,
            'features' => $mappedFeatures,
            'summary' => [
                'total_tiers' => $tiers->count(),
                'active_tiers' => $tiers->where('is_active', true)->count(),
                'pro_tiers' => $tiers->where('is_pro', true)->count(),
                'total_features' => $features->count(),
                'pro_only_features' => $features->where('is_pro_only', true)->count(),
                'free_features' => $features->where('is_pro_only', false)->count(),
            ],
            'categories' => SubscriptionFeature::CATEGORIES,
            'audiences' => SubscriptionTier::AUDIENCES,
            'currencies' => SubscriptionTier::CURRENCIES,
        ];
    }

    public function storeTier(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $this->validateTier($request);
        $slug = $this->resolveUniqueTierSlug($validated['slug'] ?? '', $validated['name_en']);

        $tier = DB::transaction(function () use ($validated, $slug): SubscriptionTier {
            if (! empty($validated['is_default'])) {
                SubscriptionTier::query()->update(['is_default' => false]);
            }

            $tier = SubscriptionTier::query()->create([
                'name_en' => trim($validated['name_en']),
                'name_ar' => trim($validated['name_ar']),
                'slug' => $slug,
                'description_en' => $this->nullableTrim($validated['description_en'] ?? null),
                'description_ar' => $this->nullableTrim($validated['description_ar'] ?? null),
                'audience' => $validated['audience'],
                'price_monthly' => round((float) $validated['price_monthly'], 2),
                'price_yearly' => round((float) $validated['price_yearly'], 2),
                'currency' => $validated['currency'],
                'badge_color' => $validated['badge_color'] ?: '#4f46e5',
                'is_pro' => (bool) ($validated['is_pro'] ?? false),
                'is_featured' => (bool) ($validated['is_featured'] ?? false),
                'is_default' => (bool) ($validated['is_default'] ?? false),
                'is_active' => (bool) ($validated['is_active'] ?? true),
                'sort_order' => (int) ($validated['sort_order'] ?? ((int) SubscriptionTier::query()->max('sort_order') + 1)),
            ]);

            if (array_key_exists('features', $validated)) {
                $this->syncTierFeatures($tier, $validated['features'] ?? []);
            }

            return $tier;
        });

        AuditLogger::record(
            $request->user(),
            'subscription.tier_created',
            $tier,
            "{$tier->name_en} ({$tier->slug})",
            [
                'is_pro' => $tier->is_pro,
                'price_monthly' => $tier->price_monthly,
                'currency' => $tier->currency,
            ],
            $request
        );

        return back()->with('success', "Subscription tier \"{$tier->name_en}\" created.");
    }

    public function updateTier(Request $request, SubscriptionTier $tier): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $this->validateTier($request, $tier);
        $slug = $this->resolveUniqueTierSlug($validated['slug'] ?? $tier->slug, $validated['name_en'], $tier->id);

        DB::transaction(function () use ($tier, $validated, $slug): void {
            if (! empty($validated['is_default'])) {
                SubscriptionTier::query()
                    ->where('id', '!=', $tier->id)
                    ->update(['is_default' => false]);
            }

            $tier->update([
                'name_en' => trim($validated['name_en']),
                'name_ar' => trim($validated['name_ar']),
                'slug' => $slug,
                'description_en' => $this->nullableTrim($validated['description_en'] ?? null),
                'description_ar' => $this->nullableTrim($validated['description_ar'] ?? null),
                'audience' => $validated['audience'],
                'price_monthly' => round((float) $validated['price_monthly'], 2),
                'price_yearly' => round((float) $validated['price_yearly'], 2),
                'currency' => $validated['currency'],
                'badge_color' => $validated['badge_color'] ?: '#4f46e5',
                'is_pro' => (bool) ($validated['is_pro'] ?? false),
                'is_featured' => (bool) ($validated['is_featured'] ?? false),
                'is_default' => (bool) ($validated['is_default'] ?? false),
                'is_active' => (bool) ($validated['is_active'] ?? true),
                'sort_order' => (int) ($validated['sort_order'] ?? $tier->sort_order),
            ]);

            if (array_key_exists('features', $validated)) {
                $this->syncTierFeatures($tier, $validated['features'] ?? []);
            } elseif (! $tier->is_pro) {
                $proFeatureIds = SubscriptionFeature::query()
                    ->where('is_pro_only', true)
                    ->pluck('id');

                if ($proFeatureIds->isNotEmpty()) {
                    SubscriptionTierFeature::query()
                        ->where('subscription_tier_id', $tier->id)
                        ->whereIn('subscription_feature_id', $proFeatureIds)
                        ->update(['is_enabled' => false]);
                }
            }
        });

        AuditLogger::record(
            $request->user(),
            'subscription.tier_updated',
            $tier,
            "{$tier->name_en} ({$tier->slug})",
            [
                'is_pro' => $tier->is_pro,
                'price_monthly' => $tier->price_monthly,
                'is_active' => $tier->is_active,
            ],
            $request
        );

        return back()->with('success', "Subscription tier \"{$tier->name_en}\" updated.");
    }

    public function toggleTierStatus(Request $request, SubscriptionTier $tier): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $tier->update(['is_active' => ! $tier->is_active]);

        AuditLogger::record(
            $request->user(),
            'subscription.tier_toggled',
            $tier,
            "{$tier->name_en} → ".($tier->is_active ? 'Active' : 'Inactive'),
            ['is_active' => $tier->is_active],
            $request
        );

        return back()->with('success', $tier->is_active
            ? "Tier \"{$tier->name_en}\" activated."
            : "Tier \"{$tier->name_en}\" deactivated.");
    }

    public function destroyTier(Request $request, SubscriptionTier $tier): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $label = "{$tier->name_en} ({$tier->slug})";
        $tier->delete();

        AuditLogger::record(
            $request->user(),
            'subscription.tier_deleted',
            null,
            $label,
            ['slug' => $tier->slug],
            $request
        );

        return back()->with('success', "Subscription tier \"{$tier->name_en}\" deleted.");
    }

    public function storeFeature(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $this->validateFeature($request);
        $key = $this->resolveUniqueFeatureKey($validated['key'] ?? '', $validated['name_en']);

        $feature = DB::transaction(function () use ($validated, $key): SubscriptionFeature {
            $isProOnly = (bool) ($validated['is_pro_only'] ?? true);

            $feature = SubscriptionFeature::query()->create([
                'key' => $key,
                'name_en' => trim($validated['name_en']),
                'name_ar' => trim($validated['name_ar']),
                'description_en' => $this->nullableTrim($validated['description_en'] ?? null),
                'description_ar' => $this->nullableTrim($validated['description_ar'] ?? null),
                'category' => $validated['category'],
                'value_type' => $validated['value_type'],
                'is_pro_only' => $isProOnly,
                'is_active' => (bool) ($validated['is_active'] ?? true),
                'sort_order' => (int) ($validated['sort_order'] ?? ((int) SubscriptionFeature::query()->max('sort_order') + 1)),
            ]);

            if (! empty($validated['tier_ids'])) {
                $this->syncFeatureTiers($feature, $validated['tier_ids']);
            }

            return $feature;
        });

        AuditLogger::record(
            $request->user(),
            'subscription.feature_created',
            $feature,
            "{$feature->name_en} ({$feature->key})",
            [
                'category' => $feature->category,
                'is_pro_only' => $feature->is_pro_only,
                'value_type' => $feature->value_type,
            ],
            $request
        );

        return back()->with('success', "Feature \"{$feature->name_en}\" added to the catalog.");
    }

    public function updateFeature(Request $request, SubscriptionFeature $feature): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $this->validateFeature($request, $feature);
        $key = $this->resolveUniqueFeatureKey($validated['key'] ?? $feature->key, $validated['name_en'], $feature->id);

        DB::transaction(function () use ($feature, $validated, $key): void {
            $isProOnly = (bool) ($validated['is_pro_only'] ?? true);

            $feature->update([
                'key' => $key,
                'name_en' => trim($validated['name_en']),
                'name_ar' => trim($validated['name_ar']),
                'description_en' => $this->nullableTrim($validated['description_en'] ?? null),
                'description_ar' => $this->nullableTrim($validated['description_ar'] ?? null),
                'category' => $validated['category'],
                'value_type' => $validated['value_type'],
                'is_pro_only' => $isProOnly,
                'is_active' => (bool) ($validated['is_active'] ?? true),
                'sort_order' => (int) ($validated['sort_order'] ?? $feature->sort_order),
            ]);

            if ($isProOnly) {
                $this->disableFeatureOnFreeTiers($feature);
            }

            if (array_key_exists('tier_ids', $validated)) {
                $this->syncFeatureTiers($feature, $validated['tier_ids'] ?? []);
            }
        });

        AuditLogger::record(
            $request->user(),
            'subscription.feature_updated',
            $feature,
            "{$feature->name_en} ({$feature->key})",
            [
                'category' => $feature->category,
                'is_pro_only' => $feature->is_pro_only,
                'is_active' => $feature->is_active,
            ],
            $request
        );

        return back()->with('success', "Feature \"{$feature->name_en}\" updated.");
    }

    public function toggleFeaturePro(Request $request, SubscriptionFeature $feature): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $targetPro = $request->has('is_pro_only')
            ? $request->boolean('is_pro_only')
            : ! $feature->is_pro_only;

        DB::transaction(function () use ($feature, $targetPro): void {
            $feature->update(['is_pro_only' => $targetPro]);

            if ($targetPro) {
                $this->disableFeatureOnFreeTiers($feature);

                $hasAnyProTierEnabled = SubscriptionTierFeature::query()
                    ->where('subscription_feature_id', $feature->id)
                    ->where('is_enabled', true)
                    ->whereHas('tier', fn ($q) => $q->where('is_pro', true))
                    ->exists();

                if (! $hasAnyProTierEnabled) {
                    $activeProTierIds = SubscriptionTier::query()
                        ->where('is_pro', true)
                        ->where('is_active', true)
                        ->pluck('id');

                    foreach ($activeProTierIds as $tierId) {
                        SubscriptionTierFeature::query()->updateOrCreate(
                            [
                                'subscription_tier_id' => $tierId,
                                'subscription_feature_id' => $feature->id,
                            ],
                            ['is_enabled' => true]
                        );
                    }
                }
            }
        });

        AuditLogger::record(
            $request->user(),
            'subscription.feature_toggled_pro',
            $feature,
            "{$feature->name_en} → ".($targetPro ? 'Pro Only' : 'Standard / Free'),
            ['is_pro_only' => $targetPro],
            $request
        );

        return back()->with(
            'success',
            $targetPro
                ? "Feature \"{$feature->name_en}\" is now Pro-only."
                : "Feature \"{$feature->name_en}\" is now available for Free & Pro tiers."
        );
    }

    public function destroyFeature(Request $request, SubscriptionFeature $feature): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $label = "{$feature->name_en} ({$feature->key})";
        $feature->delete();

        AuditLogger::record(
            $request->user(),
            'subscription.feature_deleted',
            null,
            $label,
            ['key' => $feature->key],
            $request
        );

        return back()->with('success', "Feature \"{$feature->name_en}\" removed from the catalog.");
    }

    public function syncMatrix(Request $request): RedirectResponse
    {
        abort_unless($request->user()?->isAdmin(), 403);

        $validated = $request->validate([
            'assignments' => ['required', 'array', 'min:1'],
            'assignments.*.tier_id' => ['required', 'integer', 'exists:subscription_tiers,id'],
            'assignments.*.feature_id' => ['required', 'integer', 'exists:subscription_features,id'],
            'assignments.*.is_enabled' => ['required', 'boolean'],
            'assignments.*.limit_value' => ['nullable', 'integer', 'min:0', 'max:1000000'],
        ]);

        $tierIds = collect($validated['assignments'])->pluck('tier_id')->unique()->values();
        $featureIds = collect($validated['assignments'])->pluck('feature_id')->unique()->values();

        $tiers = SubscriptionTier::query()->whereIn('id', $tierIds)->get()->keyBy('id');
        $features = SubscriptionFeature::query()->whereIn('id', $featureIds)->get()->keyBy('id');

        $updatedCount = 0;

        DB::transaction(function () use ($validated, $tiers, $features, &$updatedCount): void {
            foreach ($validated['assignments'] as $entry) {
                $tier = $tiers->get((int) $entry['tier_id']);
                $feature = $features->get((int) $entry['feature_id']);
                if (! $tier || ! $feature) {
                    continue;
                }

                $isEnabled = (bool) $entry['is_enabled'];
                if ($feature->is_pro_only && ! $tier->is_pro) {
                    $isEnabled = false;
                }

                $limitValue = $feature->value_type === 'limit' && $entry['limit_value'] !== null && $entry['limit_value'] !== ''
                    ? (int) $entry['limit_value']
                    : null;

                SubscriptionTierFeature::query()->updateOrCreate(
                    [
                        'subscription_tier_id' => $tier->id,
                        'subscription_feature_id' => $feature->id,
                    ],
                    [
                        'is_enabled' => $isEnabled,
                        'limit_value' => $isEnabled ? $limitValue : null,
                    ]
                );

                $updatedCount++;
            }
        });

        AuditLogger::record(
            $request->user(),
            'subscription.matrix_synced',
            null,
            "Updated {$updatedCount} tier-feature entitlement(s)",
            ['updated_count' => $updatedCount],
            $request
        );

        return back()->with('success', 'Subscription feature matrix saved.');
    }

    /**
     * @return array<string, mixed>
     */
    private function validateTier(Request $request, ?SubscriptionTier $ignore = null): array
    {
        return $request->validate([
            'name_en' => ['required', 'string', 'max:120'],
            'name_ar' => ['required', 'string', 'max:120'],
            'slug' => [
                'nullable',
                'string',
                'max:140',
                'regex:/^[a-z0-9-]+$/',
                Rule::unique('subscription_tiers', 'slug')->ignore($ignore?->id),
            ],
            'description_en' => ['nullable', 'string', 'max:1000'],
            'description_ar' => ['nullable', 'string', 'max:1000'],
            'audience' => ['required', 'string', Rule::in(SubscriptionTier::AUDIENCES)],
            'price_monthly' => ['required', 'numeric', 'min:0', 'max:99999.99'],
            'price_yearly' => ['required', 'numeric', 'min:0', 'max:999999.99'],
            'currency' => ['required', 'string', Rule::in(SubscriptionTier::CURRENCIES)],
            'badge_color' => ['nullable', 'string', 'max:20', 'regex:/^#[0-9A-Fa-f]{3,8}$/'],
            'is_pro' => ['boolean'],
            'is_featured' => ['boolean'],
            'is_default' => ['boolean'],
            'is_active' => ['boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:9999'],
            'features' => ['nullable', 'array'],
            'features.*.feature_id' => ['required_with:features', 'integer', 'exists:subscription_features,id'],
            'features.*.is_enabled' => ['boolean'],
            'features.*.limit_value' => ['nullable', 'integer', 'min:0', 'max:1000000'],
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateFeature(Request $request, ?SubscriptionFeature $ignore = null): array
    {
        return $request->validate([
            'key' => [
                'nullable',
                'string',
                'max:100',
                'regex:/^[a-z0-9_]+$/',
                Rule::unique('subscription_features', 'key')->ignore($ignore?->id),
            ],
            'name_en' => ['required', 'string', 'max:150'],
            'name_ar' => ['required', 'string', 'max:150'],
            'description_en' => ['nullable', 'string', 'max:1000'],
            'description_ar' => ['nullable', 'string', 'max:1000'],
            'category' => ['required', 'string', Rule::in(SubscriptionFeature::CATEGORIES)],
            'value_type' => ['required', 'string', Rule::in(SubscriptionFeature::VALUE_TYPES)],
            'is_pro_only' => ['boolean'],
            'is_active' => ['boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:9999'],
            'tier_ids' => ['nullable', 'array'],
            'tier_ids.*' => ['integer', 'exists:subscription_tiers,id'],
        ]);
    }

    /**
     * @param  array<int, array{feature_id: int, is_enabled?: bool, limit_value?: int|null}>  $featureEntries
     */
    private function syncTierFeatures(SubscriptionTier $tier, array $featureEntries): void
    {
        $catalog = SubscriptionFeature::query()->get()->keyBy('id');
        $seenIds = [];

        foreach ($featureEntries as $entry) {
            $featureId = (int) ($entry['feature_id'] ?? 0);
            $feature = $catalog->get($featureId);
            if (! $feature) {
                continue;
            }

            $isEnabled = (bool) ($entry['is_enabled'] ?? false);
            if ($feature->is_pro_only && ! $tier->is_pro) {
                $isEnabled = false;
            }

            $limitValue = $feature->value_type === 'limit' && isset($entry['limit_value']) && $entry['limit_value'] !== ''
                ? (int) $entry['limit_value']
                : null;

            SubscriptionTierFeature::query()->updateOrCreate(
                [
                    'subscription_tier_id' => $tier->id,
                    'subscription_feature_id' => $feature->id,
                ],
                [
                    'is_enabled' => $isEnabled,
                    'limit_value' => $isEnabled ? $limitValue : null,
                ]
            );

            $seenIds[] = $feature->id;
        }

        if ($seenIds !== []) {
            SubscriptionTierFeature::query()
                ->where('subscription_tier_id', $tier->id)
                ->whereNotIn('subscription_feature_id', $seenIds)
                ->update(['is_enabled' => false]);
        } else {
            SubscriptionTierFeature::query()
                ->where('subscription_tier_id', $tier->id)
                ->update(['is_enabled' => false]);
        }
    }

    /**
     * @param  array<int, int|string>  $tierIds
     */
    private function syncFeatureTiers(SubscriptionFeature $feature, array $tierIds): void
    {
        $selectedIds = collect($tierIds)->map(fn ($id): int => (int) $id)->unique()->values();
        $tiers = SubscriptionTier::query()->get();

        foreach ($tiers as $tier) {
            $shouldEnable = $selectedIds->contains($tier->id)
                && (! $feature->is_pro_only || $tier->is_pro);

            $existing = SubscriptionTierFeature::query()
                ->where('subscription_tier_id', $tier->id)
                ->where('subscription_feature_id', $feature->id)
                ->first();

            if ($existing) {
                $existing->update(['is_enabled' => $shouldEnable]);
            } elseif ($shouldEnable) {
                SubscriptionTierFeature::query()->create([
                    'subscription_tier_id' => $tier->id,
                    'subscription_feature_id' => $feature->id,
                    'is_enabled' => true,
                    'limit_value' => null,
                ]);
            }
        }
    }

    private function disableFeatureOnFreeTiers(SubscriptionFeature $feature): void
    {
        $freeTierIds = SubscriptionTier::query()
            ->where('is_pro', false)
            ->pluck('id');

        if ($freeTierIds->isNotEmpty()) {
            SubscriptionTierFeature::query()
                ->where('subscription_feature_id', $feature->id)
                ->whereIn('subscription_tier_id', $freeTierIds)
                ->update(['is_enabled' => false]);
        }
    }

    private function resolveUniqueTierSlug(string $requestedSlug, string $fallbackName, ?int $ignoreId = null): string
    {
        $base = trim($requestedSlug) !== '' ? Str::slug($requestedSlug) : Str::slug($fallbackName);
        if ($base === '') {
            $base = 'tier';
        }

        $candidate = $base;
        $counter = 2;
        while (
            SubscriptionTier::query()
                ->where('slug', $candidate)
                ->when($ignoreId !== null, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->exists()
        ) {
            $candidate = "{$base}-{$counter}";
            $counter++;
        }

        return $candidate;
    }

    private function resolveUniqueFeatureKey(string $requestedKey, string $fallbackName, ?int $ignoreId = null): string
    {
        $base = trim($requestedKey) !== ''
            ? Str::snake(Str::slug($requestedKey, '_'))
            : Str::snake(Str::slug($fallbackName, '_'));

        if ($base === '') {
            $base = 'custom_feature';
        }

        $base = Str::limit($base, 88, '');
        $candidate = $base;
        $counter = 2;
        while (
            SubscriptionFeature::query()
                ->where('key', $candidate)
                ->when($ignoreId !== null, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->exists()
        ) {
            $candidate = "{$base}_{$counter}";
            $counter++;
        }

        return $candidate;
    }

    private function nullableTrim(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim($value);

        return $trimmed !== '' ? $trimmed : null;
    }
}
