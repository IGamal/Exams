<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->string('question_type', 24)->default('mcq')->after('topic_id');
            $table->text('code_snippet')->nullable()->after('stem');
            $table->string('image_path', 512)->nullable()->after('code_snippet');
            $table->string('correct_option', 32)->change();
        });

        Schema::table('attempt_answers', function (Blueprint $table) {
            $table->string('selected_option', 32)->change();
        });
    }

    public function down(): void
    {
        Schema::table('attempt_answers', function (Blueprint $table) {
            $table->string('selected_option', 8)->change();
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->string('correct_option', 8)->change();
            $table->dropColumn(['question_type', 'code_snippet', 'image_path']);
        });
    }
};
