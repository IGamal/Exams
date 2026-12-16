<?php

namespace Database\Factories;

use App\Models\SubscriptionFeature;
use App\Models\SubscriptionTier;
use App\Models\SubscriptionTierFeature;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SubscriptionTierFeature>
 */
class SubscriptionTierFeatureFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'subscription_tier_id' => SubscriptionTier::factory(),
            'subscription_feature_id' => SubscriptionFeature::factory(),
            'is_enabled' => true,
            'limit_value' => null,
        ];
    }

    public function withLimit(int $limit): static
    {
        return $this->state(fn (): array => [
            'is_enabled' => true,
            'limit_value' => $limit,
        ]);
    }

    public function disabled(): static
    {
        return $this->state(fn (): array => [
            'is_enabled' => false,
            'limit_value' => null,
        ]);
    }
}
