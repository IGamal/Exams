<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('must_change_password')->default(false)->after('is_active');
            $table->foreignId('created_by_teacher_id')
                ->nullable()
                ->after('must_change_password')
                ->constrained('users')
                ->nullOnDelete();

            $table->index(['created_by_teacher_id', 'role']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['created_by_teacher_id', 'role']);
            $table->dropConstrainedForeignId('created_by_teacher_id');
            $table->dropColumn('must_change_password');
        });
    }
};
