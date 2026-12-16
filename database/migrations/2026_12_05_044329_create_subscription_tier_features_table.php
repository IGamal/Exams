<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subscription_tier_features', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('subscription_tier_id')->constrained('subscription_tiers')->cascadeOnDelete();
            $table->foreignId('subscription_feature_id')->constrained('subscription_features')->cascadeOnDelete();
            $table->boolean('is_enabled')->default(true);
            $table->integer('limit_value')->nullable();
            $table->timestamps();

            $table->unique(['subscription_tier_id', 'subscription_feature_id'], 'sub_tier_feature_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscription_tier_features');
    }
};
