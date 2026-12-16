<?php

namespace Database\Factories;

use App\Models\Exam;
use App\Models\ExamVoucher;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<ExamVoucher>
 */
class ExamVoucherFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'exam_id' => Exam::factory(),
            'created_by' => User::factory()->instructor(),
            'code' => 'EXM-'.Str::upper(Str::random(4)).'-'.Str::upper(Str::random(4)),
            'label' => 'Batch '.fake()->word(),
            'max_uses' => 1,
            'uses_count' => 0,
            'price' => fake()->randomElement([15.00, 25.00, 40.00]),
            'currency' => 'USD',
            'expires_at' => now()->addMonths(2),
            'is_active' => true,
            'redeemed_by_user_id' => null,
            'redeemed_at' => null,
        ];
    }

    public function redeemed(?User $student = null): static
    {
        return $this->state(fn (): array => [
            'uses_count' => 1,
            'redeemed_by_user_id' => $student?->id ?? User::factory()->student(),
            'redeemed_at' => now()->subDays(1),
        ]);
    }
}
