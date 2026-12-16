<?php

namespace Database\Factories;

use App\Models\SubscriptionTier;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<SubscriptionTier>
 */
class SubscriptionTierFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = Str::title(fake()->unique()->words(2, true));
        $isPro = fake()->boolean(65);
        $monthly = $isPro ? fake()->randomElement([9.00, 19.00, 29.00, 49.00, 79.00]) : 0.00;

        return [
            'name_en' => $name,
            'name_ar' => 'باقة '.fake()->word(),
            'slug' => Str::slug($name).'-'.Str::lower(Str::random(4)),
            'description_en' => fake()->sentence(12),
            'description_ar' => 'خطة اشتراك مرنة مع أدوات تقييم تكيفية متقدمة.',
            'audience' => fake()->randomElement(SubscriptionTier::AUDIENCES),
            'price_monthly' => $monthly,
            'price_yearly' => $monthly > 0 ? round($monthly * 10, 2) : 0.00,
            'currency' => 'USD',
            'badge_color' => fake()->randomElement(['#64748b', '#4f46e5', '#0891b2', '#059669', '#d97706', '#7c3aed']),
            'is_pro' => $isPro,
            'is_featured' => false,
            'is_default' => false,
            'is_active' => true,
            'sort_order' => fake()->numberBetween(1, 20),
        ];
    }

    public function free(): static
    {
        return $this->state(fn (): array => [
            'price_monthly' => 0.00,
            'price_yearly' => 0.00,
            'is_pro' => false,
            'badge_color' => '#64748b',
        ]);
    }

    public function pro(): static
    {
        return $this->state(fn (): array => [
            'price_monthly' => 19.00,
            'price_yearly' => 190.00,
            'is_pro' => true,
            'badge_color' => '#4f46e5',
        ]);
    }

    public function featured(): static
    {
        return $this->state(fn (): array => [
            'is_featured' => true,
        ]);
    }

    public function inactive(): static
    {
        return $this->state(fn (): array => [
            'is_active' => false,
        ]);
    }
}
