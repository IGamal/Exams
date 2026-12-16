<?php

namespace Database\Factories;

use App\Models\AttemptViolation;
use App\Models\ExamAttempt;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AttemptViolation>
 */
class AttemptViolationFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $type = fake()->randomElement([
            'tab_switch',
            'window_blur',
            'fullscreen_exit',
            'copy_paste',
            'context_menu',
        ]);

        return [
            'attempt_id' => ExamAttempt::factory(),
            'type' => $type,
            'details' => match ($type) {
                'tab_switch' => 'Candidate switched browser tab during active item.',
                'window_blur' => 'Browser window lost focus.',
                'fullscreen_exit' => 'Candidate exited required fullscreen mode.',
                'copy_paste' => 'Blocked copy/paste shortcut attempt.',
                default => 'Blocked context menu open attempt.',
            },
            'occurred_at' => now()->subMinutes(fake()->numberBetween(1, 30)),
        ];
    }
}
