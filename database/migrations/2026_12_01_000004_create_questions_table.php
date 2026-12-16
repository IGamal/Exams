<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('exam_id')->constrained('exams')->cascadeOnDelete();
            $table->foreignId('topic_id')->nullable()->constrained('topics')->nullOnDelete();
            $table->text('stem');
            $table->json('options');
            $table->string('correct_option', 8);
            $table->text('explanation')->nullable();
            $table->decimal('difficulty', 6, 3)->default(0.000);      // IRT b parameter [-3.0, 3.0]
            $table->decimal('discrimination', 6, 3)->default(1.200); // IRT a parameter [0.4, 2.5]
            $table->decimal('guessing', 5, 3)->default(0.250);       // IRT c parameter [0.0, 0.35]
            $table->unsignedInteger('exposure_count')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['exam_id', 'is_active', 'difficulty']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('questions');
    }
};
