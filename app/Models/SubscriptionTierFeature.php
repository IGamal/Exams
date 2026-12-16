<?php

namespace App\Models;

use Database\Factories\SubscriptionTierFeatureFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'subscription_tier_id',
    'subscription_feature_id',
    'is_enabled',
    'limit_value',
])]
class SubscriptionTierFeature extends Model
{
    /** @use HasFactory<SubscriptionTierFeatureFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'is_enabled' => 'boolean',
            'limit_value' => 'integer',
        ];
    }

    public function tier(): BelongsTo
    {
        return $this->belongsTo(SubscriptionTier::class, 'subscription_tier_id');
    }

    public function feature(): BelongsTo
    {
        return $this->belongsTo(SubscriptionFeature::class, 'subscription_feature_id');
    }
}
