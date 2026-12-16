<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('site_settings', function (Blueprint $table): void {
            if (! Schema::hasColumn('site_settings', 'ai_enabled')) {
                $table->boolean('ai_enabled')->default(true)->after('support_email');
            }
            if (! Schema::hasColumn('site_settings', 'ai_model')) {
                $table->string('ai_model', 80)->default('gemini-2.5-flash')->after('ai_enabled');
            }
            if (! Schema::hasColumn('site_settings', 'ai_daily_quota')) {
                $table->unsignedInteger('ai_daily_quota')->default(30)->after('ai_model');
            }
            if (! Schema::hasColumn('site_settings', 'ai_monthly_quota')) {
                $table->unsignedInteger('ai_monthly_quota')->default(300)->after('ai_daily_quota');
            }
            if (! Schema::hasColumn('site_settings', 'logo_path')) {
                $table->string('logo_path', 255)->nullable()->after('ai_monthly_quota');
            }
            if (! Schema::hasColumn('site_settings', 'favicon_path')) {
                $table->string('favicon_path', 255)->nullable()->after('logo_path');
            }
            if (! Schema::hasColumn('site_settings', 'certificate_signature_path')) {
                $table->string('certificate_signature_path', 255)->nullable()->after('favicon_path');
            }
            if (! Schema::hasColumn('site_settings', 'certificate_signer_name')) {
                $table->string('certificate_signer_name', 120)->nullable()->after('certificate_signature_path');
            }
            if (! Schema::hasColumn('site_settings', 'certificate_signer_title')) {
                $table->string('certificate_signer_title', 120)->nullable()->after('certificate_signer_name');
            }
            if (! Schema::hasColumn('site_settings', 'privacy_en')) {
                $table->longText('privacy_en')->nullable()->after('certificate_signer_title');
            }
            if (! Schema::hasColumn('site_settings', 'privacy_ar')) {
                $table->longText('privacy_ar')->nullable()->after('privacy_en');
            }
            if (! Schema::hasColumn('site_settings', 'terms_en')) {
                $table->longText('terms_en')->nullable()->after('privacy_ar');
            }
            if (! Schema::hasColumn('site_settings', 'terms_ar')) {
                $table->longText('terms_ar')->nullable()->after('terms_en');
            }
            if (! Schema::hasColumn('site_settings', 'faq_json')) {
                $table->json('faq_json')->nullable()->after('terms_ar');
            }
        });
    }

    public function down(): void
    {
        $columns = [
            'faq_json',
            'terms_ar',
            'terms_en',
            'privacy_ar',
            'privacy_en',
            'certificate_signer_title',
            'certificate_signer_name',
            'certificate_signature_path',
            'favicon_path',
            'logo_path',
            'ai_monthly_quota',
            'ai_daily_quota',
            'ai_model',
            'ai_enabled',
        ];

        Schema::table('site_settings', function (Blueprint $table) use ($columns): void {
            $existing = array_values(array_filter($columns, fn (string $c): bool => Schema::hasColumn('site_settings', $c)));
            if ($existing !== []) {
                $table->dropColumn($existing);
            }
        });
    }
};
