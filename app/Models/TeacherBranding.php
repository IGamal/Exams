<?php

namespace App\Models;

use App\Support\MediaStorage;
use Database\Factories\TeacherBrandingFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

#[Fillable([
    'user_id',
    'academy_name',
    'academy_tagline',
    'brand_color',
    'logo_path',
    'certificate_signature_path',
    'certificate_signer_name',
    'certificate_signer_title',
    'report_footer_note',
    'show_platform_branding',
])]
class TeacherBranding extends Model
{
    /** @use HasFactory<TeacherBrandingFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::deleting(function (TeacherBranding $branding): void {
            MediaStorage::deletePublicFileIfUnreferenced(
                $branding->logo_path,
                fn (string $p): bool => static::query()
                    ->where('logo_path', $p)
                    ->where('id', '!=', $branding->id)
                    ->doesntExist()
            );

            MediaStorage::deletePublicFileIfUnreferenced(
                $branding->certificate_signature_path,
                fn (string $p): bool => static::query()
                    ->where('certificate_signature_path', $p)
                    ->where('id', '!=', $branding->id)
                    ->doesntExist()
            );
        });
    }

    protected function casts(): array
    {
        return [
            'show_platform_branding' => 'boolean',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function logoUrl(): ?string
    {
        return $this->resolveAssetUrl($this->logo_path);
    }

    public function certificateSignatureUrl(): ?string
    {
        return $this->resolveAssetUrl($this->certificate_signature_path);
    }

    /**
     * Format branding payload for frontend certificate, printable exam, and PDF report components.
     *
     * @return array<string, mixed>
     */
    public function toFrontendPayload(): array
    {
        return [
            'id' => $this->id,
            'academy_name' => $this->academy_name,
            'academy_tagline' => $this->academy_tagline,
            'brand_color' => $this->brand_color ?: '#4f46e5',
            'logo_url' => $this->logoUrl(),
            'certificate_signature_url' => $this->certificateSignatureUrl(),
            'certificate_signer_name' => $this->certificate_signer_name,
            'certificate_signer_title' => $this->certificate_signer_title,
            'report_footer_note' => $this->report_footer_note,
            'show_platform_branding' => (bool) $this->show_platform_branding,
        ];
    }

    private function resolveAssetUrl(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        if (Str::startsWith($path, ['http://', 'https://', '/'])) {
            return $path;
        }

        return '/storage/'.ltrim($path, '/');
    }
}
