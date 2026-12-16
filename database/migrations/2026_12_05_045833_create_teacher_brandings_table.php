<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('teacher_brandings', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->string('academy_name', 150)->nullable();
            $table->string('academy_tagline', 220)->nullable();
            $table->string('brand_color', 20)->default('#4f46e5');
            $table->string('logo_path', 255)->nullable();
            $table->string('certificate_signature_path', 255)->nullable();
            $table->string('certificate_signer_name', 140)->nullable();
            $table->string('certificate_signer_title', 140)->nullable();
            $table->string('report_footer_note', 255)->nullable();
            $table->boolean('show_platform_branding')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('teacher_brandings');
    }
};
