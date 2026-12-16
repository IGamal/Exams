<?php

namespace Database\Factories;

use App\Models\AttemptAnswer;
use App\Models\ExamAttempt;
use App\Models\Question;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AttemptAnswer>
 */
class AttemptAnswerFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $thetaBefore = fake()->randomFloat(3, -1.5, 1.5);
        $isCorrect = fake()->boolean(65);
        $thetaAfter = round($thetaBefore + ($isCorrect ? 0.32 : -0.28), 3);

        return [
            'attempt_id' => ExamAttempt::factory(),
            'question_id' => Question::factory(),
            'step_number' => fake()->numberBetween(1, 10),
            'selected_option' => fake()->randomElement(['a', 'b', 'c', 'd']),
            'is_correct' => $isCorrect,
            'grading_status' => 'auto',
            'awarded_points' => null,
            'max_points' => null,
            'grader_feedback' => null,
            'graded_by' => null,
            'graded_at' => null,
            'response_time_seconds' => fake()->numberBetween(6, 55),
            'theta_before' => $thetaBefore,
            'theta_after' => $thetaAfter,
            'se_after' => fake()->randomFloat(3, 0.30, 0.85),
            'item_difficulty' => fake()->randomFloat(3, -2.0, 2.0),
            'item_information' => fake()->randomFloat(4, 0.25, 1.15),
            'answered_at' => now()->subMinutes(fake()->numberBetween(1, 30)),
        ];
    }

    public function pendingEssay(float $maxPoints = 10.0, ?string $response = null): static
    {
        return $this->state(fn (array $attributes) => [
            'selected_option' => $response ?? fake()->paragraphs(2, true),
            'is_correct' => false,
            'grading_status' => 'pending',
            'awarded_points' => null,
            'max_points' => $maxPoints,
            'grader_feedback' => null,
            'graded_by' => null,
            'graded_at' => null,
        ]);
    }

    public function gradedEssay(float $awardedPoints = 8.5, float $maxPoints = 10.0, ?int $graderId = null, ?string $feedback = null): static
    {
        return $this->state(fn (array $attributes) => [
            'selected_option' => fake()->paragraphs(2, true),
            'is_correct' => ($awardedPoints / max(1.0, $maxPoints)) * 100 >= 60,
            'grading_status' => 'graded',
            'awarded_points' => $awardedPoints,
            'max_points' => $maxPoints,
            'grader_feedback' => $feedback ?? 'Well-structured reasoning with clear edge-case justification.',
            'graded_by' => $graderId,
            'graded_at' => now()->subHours(2),
        ]);
    }
}
