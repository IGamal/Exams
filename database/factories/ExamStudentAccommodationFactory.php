<?php

namespace Database\Factories;

use App\Models\Exam;
use App\Models\ExamStudentAccommodation;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ExamStudentAccommodation>
 */
class ExamStudentAccommodationFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'exam_id' => Exam::factory(),
            'user_id' => User::factory()->student(),
            'granted_by' => User::factory()->instructor(),
            'time_multiplier' => fake()->randomElement([1.0, 1.25, 1.5, 2.0]),
            'extra_minutes' => fake()->randomElement([0, 5, 10, 15]),
            'extra_attempts' => fake()->randomElement([0, 1, 2]),
            'custom_closes_at' => null,
            'notes' => fake()->optional(0.7)->sentence(10),
        ];
    }

    public function extendedTime(float $multiplier = 1.5, int $extraMinutes = 10): static
    {
        return $this->state(fn (array $attributes) => [
            'time_multiplier' => $multiplier,
            'extra_minutes' => $extraMinutes,
        ]);
    }

    public function withCustomDeadline(int $daysAhead = 5): static
    {
        return $this->state(fn (array $attributes) => [
            'custom_closes_at' => now()->addDays($daysAhead),
        ]);
    }
}
