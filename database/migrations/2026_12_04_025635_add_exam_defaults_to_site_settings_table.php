<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('site_settings', function (Blueprint $table): void {
            $table->boolean('default_proctoring_enabled')->default(false)->after('require_teacher_approval');
            $table->boolean('default_require_fullscreen')->default(false)->after('default_proctoring_enabled');
            $table->unsignedSmallInteger('default_max_violations')->nullable()->default(3)->after('default_require_fullscreen');
            $table->unsignedSmallInteger('default_time_limit_minutes')->default(15)->after('default_max_violations');
            $table->string('default_adaptive_mode', 20)->default('irt_3pl')->after('default_time_limit_minutes');
        });
    }

    public function down(): void
    {
        Schema::table('site_settings', function (Blueprint $table): void {
            $table->dropColumn([
                'default_proctoring_enabled',
                'default_require_fullscreen',
                'default_max_violations',
                'default_time_limit_minutes',
                'default_adaptive_mode',
            ]);
        });
    }
};
