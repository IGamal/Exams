<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attempt_answers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('attempt_id')->constrained('exam_attempts')->cascadeOnDelete();
            $table->foreignId('question_id')->constrained('questions')->cascadeOnDelete();
            $table->unsignedSmallInteger('step_number');
            $table->string('selected_option', 8);
            $table->boolean('is_correct');
            $table->unsignedInteger('response_time_seconds')->default(0);
            $table->decimal('theta_before', 6, 3);
            $table->decimal('theta_after', 6, 3);
            $table->decimal('se_after', 6, 3);
            $table->decimal('item_difficulty', 6, 3);
            $table->decimal('item_information', 7, 4);
            $table->timestamp('answered_at');

            $table->unique(['attempt_id', 'question_id']);
            $table->index(['attempt_id', 'step_number']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attempt_answers');
    }
};
