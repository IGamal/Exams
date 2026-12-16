<?php

namespace App\Models;

use App\Support\MediaStorage;
use Database\Factories\AttemptProctorSnapshotFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

#[Fillable([
    'attempt_id',
    'capture_type',
    'image_path',
    'ip_address',
    'face_detected',
    'notes',
    'captured_at',
])]
class AttemptProctorSnapshot extends Model
{
    /** @use HasFactory<AttemptProctorSnapshotFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::deleting(function (AttemptProctorSnapshot $snapshot): void {
            MediaStorage::deletePublicFileIfUnreferenced(
                $snapshot->image_path,
                fn (string $p): bool => static::query()
                    ->where('image_path', $p)
                    ->where('id', '!=', $snapshot->id)
                    ->doesntExist()
            );
        });
    }

    protected function casts(): array
    {
        return [
            'face_detected' => 'boolean',
            'captured_at' => 'datetime',
        ];
    }

    public function attempt(): BelongsTo
    {
        return $this->belongsTo(ExamAttempt::class, 'attempt_id');
    }

    public function imageUrl(): string
    {
        if (Str::startsWith($this->image_path, ['http://', 'https://', '/', 'data:'])) {
            return $this->image_path;
        }

        return '/storage/'.ltrim($this->image_path, '/');
    }
}
