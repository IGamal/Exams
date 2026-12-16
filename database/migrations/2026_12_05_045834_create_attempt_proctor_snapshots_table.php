<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attempt_proctor_snapshots', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('attempt_id')->constrained('exam_attempts')->cascadeOnDelete();
            $table->string('capture_type', 24)->default('periodic')->index();
            $table->string('image_path', 255);
            $table->string('ip_address', 45)->nullable();
            $table->boolean('face_detected')->nullable();
            $table->string('notes', 255)->nullable();
            $table->timestamp('captured_at')->useCurrent();
            $table->timestamps();

            $table->index(['attempt_id', 'captured_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attempt_proctor_snapshots');
    }
};
