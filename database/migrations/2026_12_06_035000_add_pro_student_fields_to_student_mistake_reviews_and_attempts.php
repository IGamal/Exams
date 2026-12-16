<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('student_mistake_reviews', function (Blueprint $table): void {
            $table->unsignedSmallInteger('repetitions')->default(0)->after('notes');
            $table->unsignedSmallInteger('interval_days')->default(1)->after('repetitions');
            $table->decimal('ease_factor', 4, 2)->default(2.50)->after('interval_days');
            $table->timestamp('last_reviewed_at')->nullable()->after('ease_factor');
            $table->timestamp('next_review_at')->nullable()->index()->after('last_reviewed_at');
            $table->string('last_confidence', 20)->nullable()->after('next_review_at');
            $table->text('ai_tutor_explanation')->nullable()->after('last_confidence');
            $table->string('ai_tutor_locale', 10)->nullable()->after('ai_tutor_explanation');
            $table->timestamp('ai_tutor_generated_at')->nullable()->after('ai_tutor_locale');
        });

        Schema::table('exam_attempts', function (Blueprint $table): void {
            $table->json('practice_focus_config')->nullable()->after('is_practice');
        });
    }

    public function down(): void
    {
        Schema::table('student_mistake_reviews', function (Blueprint $table): void {
            $table->dropIndex(['next_review_at']);
            $table->dropColumn([
                'repetitions',
                'interval_days',
                'ease_factor',
                'last_reviewed_at',
                'next_review_at',
                'last_confidence',
                'ai_tutor_explanation',
                'ai_tutor_locale',
                'ai_tutor_generated_at',
            ]);
        });

        Schema::table('exam_attempts', function (Blueprint $table): void {
            $table->dropColumn('practice_focus_config');
        });
    }
};
