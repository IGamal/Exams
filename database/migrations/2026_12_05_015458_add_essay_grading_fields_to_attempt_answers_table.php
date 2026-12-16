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
        Schema::table('attempt_answers', function (Blueprint $table) {
            $table->string('grading_status', 20)->default('auto')->after('is_correct');
            $table->decimal('awarded_points', 6, 2)->nullable()->after('grading_status');
            $table->decimal('max_points', 6, 2)->nullable()->after('awarded_points');
            $table->text('grader_feedback')->nullable()->after('max_points');
            $table->foreignId('graded_by')->nullable()->after('grader_feedback')->constrained('users')->nullOnDelete();
            $table->timestamp('graded_at')->nullable()->after('graded_by');

            $table->index(['grading_status', 'answered_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('attempt_answers', function (Blueprint $table) {
            $table->dropIndex(['grading_status', 'answered_at']);
            $table->dropConstrainedForeignId('graded_by');
            $table->dropColumn([
                'grading_status',
                'awarded_points',
                'max_points',
                'grader_feedback',
                'graded_at',
            ]);
        });
    }
};
