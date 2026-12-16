<?php

namespace Database\Factories;

use App\Models\Question;
use App\Models\StudentMistakeReview;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<StudentMistakeReview>
 */
class StudentMistakeReviewFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $reps = fake()->numberBetween(0, 3);
        $interval = match ($reps) {
            0 => 1,
            1 => 3,
            default => 6,
        };

        return [
            'user_id' => User::factory()->student(),
            'question_id' => Question::factory(),
            'mastered_at' => fake()->boolean(40) ? now()->subDays(fake()->numberBetween(1, 5)) : null,
            'notes' => fake()->boolean(60) ? fake()->sentence(10) : null,
            'repetitions' => $reps,
            'interval_days' => $interval,
            'ease_factor' => 2.50,
            'last_reviewed_at' => now()->subDays(2),
            'next_review_at' => fake()->boolean(50) ? now()->subHours(2) : now()->addDays($interval),
            'last_confidence' => fake()->randomElement(['hard', 'good', 'easy']),
            'ai_tutor_explanation' => null,
            'ai_tutor_locale' => null,
            'ai_tutor_generated_at' => null,
        ];
    }

    public function mastered(): static
    {
        return $this->state(fn (array $attributes): array => [
            'mastered_at' => now(),
        ]);
    }

    public function pending(): static
    {
        return $this->state(fn (array $attributes): array => [
            'mastered_at' => null,
        ]);
    }
}
