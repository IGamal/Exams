<?php

namespace Database\Factories;

use App\Models\Exam;
use App\Models\ExamAssignment;
use App\Models\Group;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ExamAssignment>
 */
class ExamAssignmentFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'group_id' => Group::factory(),
            'exam_id' => Exam::factory(),
            'assigned_by' => User::factory()->instructor(),
            'due_at' => now()->addDays(fake()->numberBetween(3, 21)),
            'notes' => fake()->randomElement([
                'Complete before Friday diagnostic review.',
                'Mandatory baseline adaptive assessment.',
                'Diagnostic mode enabled — review item explanations after completion.',
                null,
            ]),
        ];
    }
}
