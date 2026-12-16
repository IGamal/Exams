<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('site_settings', function (Blueprint $table) {
            $table->id();
            $table->string('site_name_en', 120)->default('Adaptive Exams');
            $table->string('site_name_ar', 120)->default('منصة الاختبارات التكيفية');
            $table->string('tagline_en', 255)->default('Precision assessments that adapt to every response');
            $table->string('tagline_ar', 255)->default('تقييمات دقيقة تتكيف مع كل إجابة في الوقت الفعلي');
            $table->string('announcement_en', 255)->nullable();
            $table->string('announcement_ar', 255)->nullable();
            $table->string('default_locale', 8)->default('en');
            $table->string('default_theme', 12)->default('light');
            $table->boolean('allow_registration')->default(true);
            $table->boolean('allow_teacher_registration')->default(true);
            $table->boolean('maintenance_mode')->default(false);
            $table->string('support_email', 190)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('site_settings');
    }
};
