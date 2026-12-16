<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table): void {
            if (! Schema::hasColumn('questions', 'shared_status')) {
                $table->string('shared_status', 20)->default('none')->index()->after('is_shared');
            }
            if (! Schema::hasColumn('questions', 'shared_reviewed_by')) {
                $table->foreignId('shared_reviewed_by')
                    ->nullable()
                    ->after('shared_status')
                    ->constrained('users')
                    ->nullOnDelete();
            }
            if (! Schema::hasColumn('questions', 'shared_reviewed_at')) {
                $table->timestamp('shared_reviewed_at')->nullable()->after('shared_reviewed_by');
            }
            if (! Schema::hasColumn('questions', 'shared_rejection_reason')) {
                $table->text('shared_rejection_reason')->nullable()->after('shared_reviewed_at');
            }
        });

        DB::table('questions')
            ->where('is_shared', true)
            ->update([
                'shared_status' => 'approved',
                'shared_reviewed_at' => now(),
            ]);
    }

    public function down(): void
    {
        Schema::table('questions', function (Blueprint $table): void {
            if (Schema::hasColumn('questions', 'shared_rejection_reason')) {
                $table->dropColumn('shared_rejection_reason');
            }
            if (Schema::hasColumn('questions', 'shared_reviewed_at')) {
                $table->dropColumn('shared_reviewed_at');
            }
            if (Schema::hasColumn('questions', 'shared_reviewed_by')) {
                $table->dropConstrainedForeignId('shared_reviewed_by');
            }
            if (Schema::hasColumn('questions', 'shared_status')) {
                $table->dropIndex(['shared_status']);
                $table->dropColumn('shared_status');
            }
        });
    }
};
