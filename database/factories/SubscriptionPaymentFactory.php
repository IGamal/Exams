<?php

namespace Database\Factories;

use App\Models\SubscriptionPayment;
use App\Models\SubscriptionTier;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<SubscriptionPayment>
 */
class SubscriptionPaymentFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $cycle = fake()->randomElement(['monthly', 'yearly']);
        $amountCents = $cycle === 'yearly'
            ? fake()->randomElement([420000, 1140000])
            : fake()->randomElement([45000, 120000]);

        return [
            'user_id' => User::factory(),
            'subscription_tier_id' => SubscriptionTier::factory()->pro(),
            'billing_cycle' => $cycle,
            'amount_cents' => $amountCents,
            'currency' => 'EGP',
            'status' => 'paid',
            'provider' => 'paymob',
            'merchant_order_id' => 'SUB-'.Str::upper(Str::random(10)),
            'paymob_intention_id' => 'int_'.Str::lower(Str::random(16)),
            'paymob_order_id' => (string) fake()->numberBetween(100000000, 999999999),
            'paymob_transaction_id' => (string) fake()->numberBetween(100000000, 999999999),
            'checkout_url' => null,
            'failure_reason' => null,
            'raw_payload' => ['source' => 'factory'],
            'paid_at' => now()->subDays(fake()->numberBetween(1, 45)),
        ];
    }

    public function pending(): static
    {
        return $this->state(fn (): array => [
            'status' => 'pending',
            'paymob_transaction_id' => null,
            'paid_at' => null,
            'checkout_url' => 'https://accept.paymob.com/unifiedcheckout/?publicKey=pk_test_demo&clientSecret=csk_test_demo',
        ]);
    }

    public function failed(): static
    {
        return $this->state(fn (): array => [
            'status' => 'failed',
            'failure_reason' => 'Declined by issuer bank.',
            'paid_at' => null,
        ]);
    }
}
