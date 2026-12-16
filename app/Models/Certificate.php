<?php

namespace App\Models;

use App\Services\AdaptiveEngineService;
use Database\Factories\CertificateFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

#[Fillable([
    'certificate_code',
    'attempt_id',
    'user_id',
    'exam_id',
    'recipient_name',
    'exam_title',
    'final_score',
    'theta',
    'proficiency_band',
    'issued_at',
    'revoked_at',
])]
class Certificate extends Model
{
    /** @use HasFactory<CertificateFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'final_score' => 'float',
            'theta' => 'float',
            'issued_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    public function attempt(): BelongsTo
    {
        return $this->belongsTo(ExamAttempt::class, 'attempt_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }

    public function isRevoked(): bool
    {
        return $this->revoked_at !== null;
    }

    public static function generateUniqueCode(): string
    {
        do {
            $code = 'CERT-'.Str::upper(Str::random(10));
        } while (self::query()->where('certificate_code', $code)->exists());

        return $code;
    }

    public static function issueForAttempt(ExamAttempt $attempt, ?AdaptiveEngineService $engine = null): ?self
    {
        if (! $attempt->passed || $attempt->isInProgress()) {
            return null;
        }

        $existing = self::query()->where('attempt_id', $attempt->id)->first();
        if ($existing) {
            return $existing;
        }

        $attempt->loadMissing(['user:id,name', 'exam:id,title']);
        $engine ??= app(AdaptiveEngineService::class);
        $theta = (float) $attempt->current_theta;

        return self::create([
            'certificate_code' => self::generateUniqueCode(),
            'attempt_id' => $attempt->id,
            'user_id' => $attempt->user_id,
            'exam_id' => $attempt->exam_id,
            'recipient_name' => $attempt->user?->name ?? 'Candidate',
            'exam_title' => $attempt->exam?->title ?? 'Adaptive Assessment',
            'final_score' => (float) ($attempt->final_score ?? $engine->thetaToScaledScore($theta)),
            'theta' => round($theta, 3),
            'proficiency_band' => $engine->proficiencyBand($theta),
            'issued_at' => $attempt->completed_at ?? now(),
        ]);
    }
}
