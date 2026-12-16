<?php

namespace Database\Factories;

use App\Models\Group;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Group>
 */
class GroupFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->randomElement([
                'Computer Science Batch',
                'Algorithms Honors Group',
                'Backend Engineering Track',
                'Distributed Systems Cohort',
                'Security Assessment Group',
            ]).' '.Str::upper(Str::random(2)),
            'code' => 'GRP-'.Str::upper(Str::random(5)),
            'description' => fake()->sentence(10),
            'color' => fake()->randomElement(['#4f46e5', '#0891b2', '#059669', '#d97706', '#7c3aed']),
            'teacher_id' => User::factory()->instructor(),
            'is_active' => true,
        ];
    }

    public function inactive(): static
    {
        return $this->state(fn (array $attributes) => ['is_active' => false]);
    }
}
