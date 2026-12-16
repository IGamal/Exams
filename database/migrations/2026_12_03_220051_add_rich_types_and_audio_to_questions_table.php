<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->string('audio_path', 512)->nullable()->after('image_path');
            $table->json('answer_config')->nullable()->after('options');
            $table->text('correct_option')->change();
        });

        Schema::table('attempt_answers', function (Blueprint $table) {
            $table->text('selected_option')->change();
        });
    }

    public function down(): void
    {
        Schema::table('attempt_answers', function (Blueprint $table) {
            $table->string('selected_option', 32)->change();
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->string('correct_option', 32)->change();
            $table->dropColumn(['audio_path', 'answer_config']);
        });
    }
};
