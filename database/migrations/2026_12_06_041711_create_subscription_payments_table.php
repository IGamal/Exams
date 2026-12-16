<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subscription_payments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subscription_tier_id')->constrained('subscription_tiers')->cascadeOnDelete();
            $table->string('billing_cycle', 16)->default('monthly');
            $table->unsignedBigInteger('amount_cents');
            $table->string('currency', 8)->default('EGP');
            $table->string('status', 24)->default('pending')->index();
            $table->string('provider', 24)->default('paymob');
            $table->string('merchant_order_id', 80)->unique();
            $table->string('paymob_intention_id', 120)->nullable()->index();
            $table->string('paymob_order_id', 80)->nullable()->index();
            $table->string('paymob_transaction_id', 80)->nullable()->index();
            $table->text('checkout_url')->nullable();
            $table->string('failure_reason', 255)->nullable();
            $table->json('raw_payload')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscription_payments');
    }
};
