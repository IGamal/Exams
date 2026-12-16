<?php

namespace App\Models;

use Database\Factories\SubscriptionFeatureFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'key',
    'name_en',
    'name_ar',
    'description_en',
    'description_ar',
    'category',
    'value_type',
    'is_pro_only',
    'is_active',
    'sort_order',
])]
class SubscriptionFeature extends Model
{
    /** @use HasFactory<SubscriptionFeatureFactory> */
    use HasFactory;

    /** @var array<int, string> */
    public const CATEGORIES = [
        'ai',
        'proctoring',
        'psychometrics',
        'authoring',
        'student',
        'limits',
        'branding',
        'general',
    ];

    /** @var array<int, string> */
    public const VALUE_TYPES = [
        'boolean',
        'limit',
    ];

    protected function casts(): array
    {
        return [
            'is_pro_only' => 'boolean',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function tiers(): BelongsToMany
    {
        return $this->belongsToMany(
            SubscriptionTier::class,
            'subscription_tier_features',
            'subscription_feature_id',
            'subscription_tier_id'
        )
            ->withPivot(['is_enabled', 'limit_value'])
            ->withTimestamps();
    }

    public function tierFeatures(): HasMany
    {
        return $this->hasMany(SubscriptionTierFeature::class, 'subscription_feature_id');
    }
}
