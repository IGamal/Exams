<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('exams', function (Blueprint $table) {
            $table->boolean('shuffle_options')->default(false)->after('max_attempts');
            $table->boolean('proctoring_enabled')->default(false)->after('shuffle_options');
            $table->boolean('require_fullscreen')->default(false)->after('proctoring_enabled');
            $table->unsignedSmallInteger('max_violations')->nullable()->after('require_fullscreen');
            $table->string('access_pin', 32)->nullable()->after('max_violations');
            $table->boolean('hide_results_until_close')->default(false)->after('access_pin');
        });
    }

    public function down(): void
    {
        Schema::table('exams', function (Blueprint $table) {
            $table->dropColumn([
                'shuffle_options',
                'proctoring_enabled',
                'require_fullscreen',
                'max_violations',
                'access_pin',
                'hide_results_until_close',
            ]);
        });
    }
};
