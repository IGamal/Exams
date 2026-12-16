<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('exams', function (Blueprint $table) {
            $table->id();
            $table->foreignId('topic_id')->nullable()->constrained('topics')->nullOnDelete();
            $table->foreignId('creator_id')->constrained('users')->cascadeOnDelete();
            $table->string('title');
            $table->string('slug')->unique();
            $table->text('description');
            $table->string('status', 24)->default('published');
            $table->string('adaptive_mode', 24)->default('irt_3pl');
            $table->unsignedSmallInteger('min_questions')->default(5);
            $table->unsignedSmallInteger('max_questions')->default(12);
            $table->decimal('target_se', 5, 3)->default(0.350);
            $table->decimal('initial_theta', 6, 3)->default(0.000);
            $table->decimal('passing_theta', 6, 3)->default(0.250);
            $table->unsignedSmallInteger('time_limit_minutes')->default(20);
            $table->boolean('show_feedback_immediately')->default(false);
            $table->timestamps();

            $table->index(['status', 'topic_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('exams');
    }
};
