<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subscription_features', function (Blueprint $table): void {
            $table->id();
            $table->string('key', 100)->unique();
            $table->string('name_en', 150);
            $table->string('name_ar', 150);
            $table->text('description_en')->nullable();
            $table->text('description_ar')->nullable();
            $table->string('category', 40)->default('general')->index();
            $table->string('value_type', 20)->default('boolean');
            $table->boolean('is_pro_only')->default(true)->index();
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subscription_features');
    }
};
