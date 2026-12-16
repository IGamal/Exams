<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('exams', function (Blueprint $table) {
            $table->timestamp('starts_at')->nullable()->after('show_feedback_immediately');
            $table->timestamp('closes_at')->nullable()->after('starts_at');
            $table->unsignedSmallInteger('max_attempts')->nullable()->after('closes_at');
        });
    }

    public function down(): void
    {
        Schema::table('exams', function (Blueprint $table) {
            $table->dropColumn(['starts_at', 'closes_at', 'max_attempts']);
        });
    }
};
