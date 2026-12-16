<?php

namespace Database\Factories;

use App\Models\Exam;
use App\Models\Question;
use App\Models\Topic;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Question>
 */
class QuestionFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $correct = fake()->randomElement(['a', 'b', 'c', 'd']);

        return [
            'exam_id' => Exam::factory(),
            'topic_id' => Topic::factory(),
            'question_type' => 'mcq',
            'stem' => fake()->sentence(14).'?',
            'code_snippet' => null,
            'image_path' => null,
            'audio_path' => null,
            'options' => [
                ['id' => 'a', 'text' => fake()->sentence(4)],
                ['id' => 'b', 'text' => fake()->sentence(4)],
                ['id' => 'c', 'text' => fake()->sentence(4)],
                ['id' => 'd', 'text' => fake()->sentence(4)],
            ],
            'answer_config' => null,
            'correct_option' => $correct,
            'explanation' => fake()->sentence(12),
            'hint' => null,
            'difficulty' => fake()->randomFloat(3, -2.5, 2.5),
            'discrimination' => fake()->randomFloat(3, 0.7, 2.2),
            'guessing' => 0.250,
            'exposure_count' => fake()->numberBetween(0, 40),
            'is_active' => true,
            'is_shared' => false,
        ];
    }

    public function shared(): static
    {
        return $this->state(fn (array $attributes) => [
            'is_shared' => true,
        ]);
    }

    public function trueFalse(?string $correct = null): static
    {
        return $this->state(fn (array $attributes) => [
            'question_type' => 'true_false',
            'options' => [
                ['id' => 'a', 'text' => 'True'],
                ['id' => 'b', 'text' => 'False'],
            ],
            'correct_option' => $correct ?? fake()->randomElement(['a', 'b']),
            'guessing' => 0.500,
        ]);
    }

    public function multiSelect(string $correct = 'a,c'): static
    {
        return $this->state(fn (array $attributes) => [
            'question_type' => 'multi_select',
            'correct_option' => Question::normalizeSelection($correct),
            'guessing' => 0.150,
        ]);
    }

    public function numeric(float $expected = 42.0, float $tolerance = 0.01, ?string $unit = null): static
    {
        return $this->state(fn (array $attributes) => [
            'question_type' => 'numeric',
            'options' => [],
            'answer_config' => [
                'expected_number' => $expected,
                'tolerance' => $tolerance,
                'unit' => $unit,
            ],
            'correct_option' => (string) $expected,
            'guessing' => 0.000,
        ]);
    }

    /**
     * @param  array<int, string>  $accepted
     */
    public function shortAnswer(array $accepted = ['binary search', 'binary-search'], bool $caseSensitive = false): static
    {
        return $this->state(fn (array $attributes) => [
            'question_type' => 'short_answer',
            'options' => [],
            'answer_config' => [
                'accepted_answers' => $accepted,
                'case_sensitive' => $caseSensitive,
            ],
            'correct_option' => $accepted[0] ?? 'answer',
            'guessing' => 0.000,
        ]);
    }

    public function ordering(): static
    {
        return $this->state(fn (array $attributes) => [
            'question_type' => 'ordering',
            'options' => [
                ['id' => '1', 'text' => 'Step 1: Initialize'],
                ['id' => '2', 'text' => 'Step 2: Validate'],
                ['id' => '3', 'text' => 'Step 3: Persist'],
                ['id' => '4', 'text' => 'Step 4: Respond'],
            ],
            'answer_config' => null,
            'correct_option' => '1,2,3,4',
            'guessing' => 0.050,
        ]);
    }

    public function matching(): static
    {
        return $this->state(fn (array $attributes) => [
            'question_type' => 'matching',
            'options' => [
                ['id' => '1', 'text' => 'O(1)'],
                ['id' => '2', 'text' => 'O(log n)'],
                ['id' => '3', 'text' => 'O(n log n)'],
            ],
            'answer_config' => [
                'pairs' => [
                    ['id' => '1', 'left' => 'O(1)', 'right_id' => 'r1', 'right' => 'Hash Map Lookup'],
                    ['id' => '2', 'left' => 'O(log n)', 'right_id' => 'r2', 'right' => 'Binary Search'],
                    ['id' => '3', 'left' => 'O(n log n)', 'right_id' => 'r3', 'right' => 'Merge Sort'],
                ],
            ],
            'correct_option' => '1:r1,2:r2,3:r3',
            'guessing' => 0.100,
        ]);
    }

    public function withAudio(string $path = 'question-audio/sample-listening.wav'): static
    {
        return $this->state(fn (array $attributes) => [
            'audio_path' => $path,
        ]);
    }

    public function withCodeSnippet(?string $snippet = null): static
    {
        return $this->state(fn (array $attributes) => [
            'code_snippet' => $snippet ?? "function complexity(int \$n): int {\n    return \$n * (int) log(\$n, 2);\n}",
        ]);
    }

    public function withHint(?string $hint = null): static
    {
        return $this->state(fn (array $attributes) => [
            'hint' => $hint ?? fake()->sentence(9),
        ]);
    }

    public function essay(float $maxPoints = 10.0, int $passThresholdPercent = 60, ?string $rubric = null): static
    {
        return $this->state(fn (array $attributes) => [
            'question_type' => 'essay',
            'options' => [],
            'answer_config' => [
                'rubric' => $rubric ?? 'Explain the core algorithm or principle clearly, justify complexity/trade-offs, and provide a concrete example.',
                'max_points' => $maxPoints,
                'pass_threshold_percent' => $passThresholdPercent,
                'sample_answer' => 'A strong response identifies the invariant, compares edge cases, and derives the complexity step by step.',
            ],
            'correct_option' => 'manual_rubric',
            'guessing' => 0.000,
        ]);
    }
}
