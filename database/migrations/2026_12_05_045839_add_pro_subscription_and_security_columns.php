<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->foreignId('subscription_tier_id')
                ->nullable()
                ->after('role')
                ->constrained('subscription_tiers')
                ->nullOnDelete();
            $table->timestamp('subscription_expires_at')->nullable()->after('subscription_tier_id');
        });

        Schema::table('exams', function (Blueprint $table): void {
            $table->boolean('require_webcam')->default(false)->after('max_violations');
            $table->unsignedSmallInteger('webcam_interval_seconds')->default(60)->after('require_webcam');
            $table->boolean('requires_voucher')->default(false)->after('access_pin');
            $table->decimal('access_price', 10, 2)->nullable()->after('requires_voucher');
            $table->string('access_currency', 10)->default('USD')->after('access_price');
            $table->boolean('auto_reminders_enabled')->default(true)->after('hide_results_until_close');
        });

        Schema::table('exam_attempts', function (Blueprint $table): void {
            $table->string('initial_ip', 45)->nullable()->after('active_session_token');
            $table->string('initial_user_agent_hash', 64)->nullable()->after('initial_ip');
            $table->string('last_ip', 45)->nullable()->after('initial_user_agent_hash');
            $table->string('last_user_agent_hash', 64)->nullable()->after('last_ip');
            $table->unsignedSmallInteger('device_mismatch_count')->default(0)->after('violations_count');
            $table->unsignedTinyInteger('integrity_risk_score')->default(0)->after('device_mismatch_count');
        });
    }

    public function down(): void
    {
        Schema::table('exam_attempts', function (Blueprint $table): void {
            $table->dropColumn([
                'initial_ip',
                'initial_user_agent_hash',
                'last_ip',
                'last_user_agent_hash',
                'device_mismatch_count',
                'integrity_risk_score',
            ]);
        });

        Schema::table('exams', function (Blueprint $table): void {
            $table->dropColumn([
                'require_webcam',
                'webcam_interval_seconds',
                'requires_voucher',
                'access_price',
                'access_currency',
                'auto_reminders_enabled',
            ]);
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('subscription_tier_id');
            $table->dropColumn('subscription_expires_at');
        });
    }
};
