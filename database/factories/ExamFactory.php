<?php

namespace Database\Factories;

use App\Models\Exam;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Exam>
 */
class ExamFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $title = Str::title(fake()->words(3, true)).' Adaptive Assessment';

        return [
            'topic_id' => Topic::factory(),
            'creator_id' => User::factory()->instructor(),
            'title' => $title,
            'slug' => Str::slug($title).'-'.Str::lower(Str::random(5)),
            'description' => fake()->paragraph(2),
            'status' => 'published',
            'visibility' => Exam::VISIBILITY_PUBLIC,
            'adaptive_mode' => fake()->randomElement(['irt_3pl', 'irt_2pl']),
            'selection_strategy' => Exam::SELECTION_DETERMINISTIC,
            'randomesque_k' => 3,
            'content_blueprint' => null,
            'min_questions' => 5,
            'max_questions' => 10,
            'target_se' => 0.450,
            'initial_theta' => 0.000,
            'passing_theta' => 0.250,
            'time_limit_minutes' => fake()->randomElement([15, 20, 30, 45]),
            'show_feedback_immediately' => fake()->boolean(70),
            'practice_enabled' => false,
            'starts_at' => null,
            'closes_at' => null,
            'max_attempts' => null,
            'shuffle_options' => false,
            'proctoring_enabled' => false,
            'require_fullscreen' => false,
            'max_violations' => null,
            'access_pin' => null,
            'hide_results_until_close' => false,
        ];
    }

    public function scheduled(): static
    {
        return $this->state(fn (array $attributes) => [
            'starts_at' => now()->subDay(),
            'closes_at' => now()->addDays(14),
            'max_attempts' => 2,
        ]);
    }

    public function proctored(int $maxViolations = 3, bool $requireFullscreen = true): static
    {
        return $this->state(fn (array $attributes) => [
            'shuffle_options' => true,
            'proctoring_enabled' => true,
            'require_fullscreen' => $requireFullscreen,
            'max_violations' => $maxViolations,
        ]);
    }

    public function withPin(string $pin = '2026'): static
    {
        return $this->state(fn (array $attributes) => [
            'access_pin' => $pin,
        ]);
    }

    public function hideResultsUntilClose(): static
    {
        return $this->state(fn (array $attributes) => [
            'closes_at' => now()->addDays(7),
            'hide_results_until_close' => true,
        ]);
    }

    public function draft(): static
    {
        return $this->state(fn (array $attributes) => ['status' => 'draft']);
    }

    public function archived(): static
    {
        return $this->state(fn (array $attributes) => ['status' => 'archived']);
    }

    public function groupsOnly(): static
    {
        return $this->state(fn (array $attributes) => ['visibility' => Exam::VISIBILITY_GROUPS_ONLY]);
    }

    public function unlisted(): static
    {
        return $this->state(fn (array $attributes) => ['visibility' => Exam::VISIBILITY_UNLISTED]);
    }

    public function practiceEnabled(): static
    {
        return $this->state(fn (array $attributes) => ['practice_enabled' => true]);
    }

    public function randomesque(int $k = 3): static
    {
        return $this->state(fn (array $attributes) => [
            'selection_strategy' => Exam::SELECTION_RANDOMESQUE,
            'randomesque_k' => max(2, min(10, $k)),
        ]);
    }

    public function randomSubset(): static
    {
        return $this->state(fn (array $attributes) => [
            'selection_strategy' => Exam::SELECTION_RANDOM,
        ]);
    }

    /**
     * @param  array<int, array{topic_id: int, weight_percent?: int|float, min_items?: int|null, max_items?: int|null}>  $blueprint
     */
    public function withBlueprint(array $blueprint): static
    {
        return $this->state(fn (array $attributes) => [
            'content_blueprint' => $blueprint,
        ]);
    }
}
