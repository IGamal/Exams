<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('exam_student_accommodations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('exam_id')->constrained('exams')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('granted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->decimal('time_multiplier', 4, 2)->default(1.00);
            $table->unsignedSmallInteger('extra_minutes')->default(0);
            $table->unsignedSmallInteger('extra_attempts')->default(0);
            $table->timestamp('custom_closes_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['exam_id', 'user_id']);
            $table->index(['user_id', 'exam_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('exam_student_accommodations');
    }
};
