<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('exam_attempts', function (Blueprint $table) {
            $table->string('active_session_token', 64)->nullable()->after('current_question_id');
            $table->unsignedSmallInteger('violations_count')->default(0)->after('active_session_token');
            $table->timestamp('last_heartbeat_at')->nullable()->after('violations_count');
            $table->timestamp('last_violation_at')->nullable()->after('last_heartbeat_at');
        });
    }

    public function down(): void
    {
        Schema::table('exam_attempts', function (Blueprint $table) {
            $table->dropColumn([
                'active_session_token',
                'violations_count',
                'last_heartbeat_at',
                'last_violation_at',
            ]);
        });
    }
};
