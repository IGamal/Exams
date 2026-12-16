<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subscription_tiers', function (Blueprint $table): void {
            $table->id();
            $table->string('name_en', 120);
            $table->string('name_ar', 120);
            $table->string('slug', 140)->unique();
            $table->text('description_en')->nullable();
            $table->text('description_ar')->nullable();
            $table->string('audience', 24)->default('all')->index();
            $table->decimal('price_monthly', 10, 2)->default(0);
            $table->decimal('price_yearly', 10, 2)->default(0);
            $table->string('currency', 10)->default('USD');
            $table->string('badge_color', 20)->default('#4f46e5');
            $table->boolean('is_pro')->default(false)->index();
            $table->boolean('is_featured')->default(false);
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscription_tiers');
    }
};
