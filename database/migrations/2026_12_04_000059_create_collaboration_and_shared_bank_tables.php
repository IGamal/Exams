<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('exam_collaborators', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('exam_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('added_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('role', 40)->default('editor');
            $table->timestamps();

            $table->unique(['exam_id', 'user_id']);
        });

        Schema::create('group_collaborators', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('group_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('added_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('role', 40)->default('co_teacher');
            $table->timestamps();

            $table->unique(['group_id', 'user_id']);
        });

        Schema::table('questions', function (Blueprint $table): void {
            $table->boolean('is_shared')->default(false)->index()->after('is_active');
        });
    }

    public function down(): void
    {
        Schema::table('questions', function (Blueprint $table): void {
            $table->dropColumn('is_shared');
        });

        Schema::dropIfExists('group_collaborators');
        Schema::dropIfExists('exam_collaborators');
    }
};
