<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('student_study_goals', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('topic_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title', 160);
            $table->decimal('target_theta', 4, 2)->default(1.00);
            $table->decimal('target_score', 5, 1)->default(85.0);
            $table->unsignedSmallInteger('weekly_hours')->default(5);
            $table->unsignedSmallInteger('daily_question_goal')->default(15);
            $table->date('target_exam_date')->nullable();
            $table->string('status', 30)->default('active');
            $table->text('notes')->nullable();
            $table->json('ai_roadmap')->nullable();
            $table->timestamp('ai_roadmap_generated_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('student_study_goals');
    }
};
