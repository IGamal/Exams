<?php

namespace Database\Factories;

use App\Models\Exam;
use App\Models\ExamEnrollment;
use App\Models\ExamVoucher;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ExamEnrollment>
 */
class ExamEnrollmentFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'exam_id' => Exam::factory(),
            'user_id' => User::factory()->student(),
            'voucher_id' => ExamVoucher::factory(),
            'amount_paid' => 25.00,
            'currency' => 'USD',
            'unlocked_at' => now(),
        ];
    }
}
