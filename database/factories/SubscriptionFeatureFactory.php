<?php

namespace Database\Factories;

use App\Models\SubscriptionFeature;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<SubscriptionFeature>
 */
class SubscriptionFeatureFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = Str::title(fake()->unique()->words(3, true));

        return [
            'key' => Str::slug($name, '_').'_'.Str::lower(Str::random(4)),
            'name_en' => $name,
            'name_ar' => 'ميزة '.fake()->word(),
            'description_en' => fake()->sentence(10),
            'description_ar' => 'ميزة متقدمة لتعزيز تجربة الاختبارات التكيفية.',
            'category' => fake()->randomElement(SubscriptionFeature::CATEGORIES),
            'value_type' => 'boolean',
            'is_pro_only' => fake()->boolean(70),
            'is_active' => true,
            'sort_order' => fake()->numberBetween(1, 50),
        ];
    }

    public function proOnly(): static
    {
        return $this->state(fn (): array => [
            'is_pro_only' => true,
        ]);
    }

    public function freeIncluded(): static
    {
        return $this->state(fn (): array => [
            'is_pro_only' => false,
        ]);
    }

    public function limit(): static
    {
        return $this->state(fn (): array => [
            'value_type' => 'limit',
            'category' => 'limits',
        ]);
    }
}
