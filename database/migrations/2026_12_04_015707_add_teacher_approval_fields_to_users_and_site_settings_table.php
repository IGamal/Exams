<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('teacher_approval_status', 20)->default('approved')->after('role')->index();
            $table->timestamp('teacher_approved_at')->nullable()->after('teacher_approval_status');
            $table->string('teacher_rejection_reason', 300)->nullable()->after('teacher_approved_at');
        });

        Schema::table('site_settings', function (Blueprint $table): void {
            $table->boolean('require_teacher_approval')->default(false)->after('allow_teacher_registration');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropIndex(['teacher_approval_status']);
            $table->dropColumn([
                'teacher_approval_status',
                'teacher_approved_at',
                'teacher_rejection_reason',
            ]);
        });

        Schema::table('site_settings', function (Blueprint $table): void {
            $table->dropColumn('require_teacher_approval');
        });
    }
};
