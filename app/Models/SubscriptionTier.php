<?php

namespace App\Models;

use Database\Factories\SubscriptionTierFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'name_en',
    'name_ar',
    'slug',
    'description_en',
    'description_ar',
    'audience',
    'price_monthly',
    'price_yearly',
    'currency',
    'badge_color',
    'is_pro',
    'is_featured',
    'is_default',
    'is_active',
    'sort_order',
])]
class SubscriptionTier extends Model
{
    /** @use HasFactory<SubscriptionTierFactory> */
    use HasFactory;

    /** @var array<int, string> */
    public const AUDIENCES = [
        'all',
        'teacher',
        'student',
    ];

    /** @var array<int, string> */
    public const CURRENCIES = [
        'USD',
        'EUR',
        'SAR',
        'AED',
        'EGP',
        'GBP',
    ];

    protected function casts(): array
    {
        return [
            'price_monthly' => 'float',
            'price_yearly' => 'float',
            'is_pro' => 'boolean',
            'is_featured' => 'boolean',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function features(): BelongsToMany
    {
        return $this->belongsToMany(
            SubscriptionFeature::class,
            'subscription_tier_features',
            'subscription_tier_id',
            'subscription_feature_id'
        )
            ->withPivot(['is_enabled', 'limit_value'])
            ->withTimestamps();
    }

    public function tierFeatures(): HasMany
    {
        return $this->hasMany(SubscriptionTierFeature::class, 'subscription_tier_id');
    }
}
