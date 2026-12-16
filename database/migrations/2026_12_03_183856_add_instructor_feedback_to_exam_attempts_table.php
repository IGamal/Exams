<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('exam_attempts', function (Blueprint $table) {
            $table->text('instructor_feedback')->nullable()->after('termination_reason');
            $table->timestamp('instructor_feedback_at')->nullable()->after('instructor_feedback');
        });
    }

    public function down(): void
    {
        Schema::table('exam_attempts', function (Blueprint $table) {
            $table->dropColumn(['instructor_feedback', 'instructor_feedback_at']);
        });
    }
};
