<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_usage_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('exam_id')->nullable()->constrained('exams')->nullOnDelete();
            $table->string('context', 40)->index();
            $table->string('provider', 32)->default('gemini');
            $table->string('model', 80)->nullable();
            $table->unsignedInteger('items_requested')->default(1);
            $table->unsignedInteger('items_generated')->default(0);
            $table->unsignedInteger('estimated_tokens')->default(0);
            $table->string('status', 24)->default('success')->index();
            $table->text('error_message')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_usage_logs');
    }
};
