<?php

namespace App\Models;

use Database\Factories\ExamFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'topic_id',
    'creator_id',
    'title',
    'slug',
    'description',
    'status',
    'visibility',
    'adaptive_mode',
    'selection_strategy',
    'randomesque_k',
    'content_blueprint',
    'min_questions',
    'max_questions',
    'target_se',
    'initial_theta',
    'passing_theta',
    'time_limit_minutes',
    'show_feedback_immediately',
    'practice_enabled',
    'starts_at',
    'closes_at',
    'max_attempts',
    'shuffle_options',
    'proctoring_enabled',
    'require_fullscreen',
    'max_violations',
    'require_webcam',
    'webcam_interval_seconds',
    'access_pin',
    'requires_voucher',
    'access_price',
    'access_currency',
    'hide_results_until_close',
    'auto_reminders_enabled',
])]
#[Hidden(['access_pin'])]
class Exam extends Model
{
    /** @use HasFactory<ExamFactory> */
    use HasFactory, SoftDeletes;

    /** @var string */
    public const VISIBILITY_PUBLIC = 'public';

    /** @var string */
    public const VISIBILITY_GROUPS_ONLY = 'groups_only';

    /** @var string */
    public const VISIBILITY_UNLISTED = 'unlisted';

    /** @var array<int, string> */
    public const VISIBILITIES = [
        self::VISIBILITY_PUBLIC,
        self::VISIBILITY_GROUPS_ONLY,
        self::VISIBILITY_UNLISTED,
    ];

    /** @var string */
    public const SELECTION_DETERMINISTIC = 'deterministic';

    /** @var string */
    public const SELECTION_RANDOMESQUE = 'randomesque';

    /** @var string */
    public const SELECTION_RANDOM = 'random';

    /** @var array<int, string> */
    public const SELECTION_STRATEGIES = [
        self::SELECTION_DETERMINISTIC,
        self::SELECTION_RANDOMESQUE,
        self::SELECTION_RANDOM,
    ];

    protected function casts(): array
    {
        return [
            'randomesque_k' => 'integer',
            'content_blueprint' => 'array',
            'min_questions' => 'integer',
            'max_questions' => 'integer',
            'target_se' => 'float',
            'initial_theta' => 'float',
            'passing_theta' => 'float',
            'time_limit_minutes' => 'integer',
            'show_feedback_immediately' => 'boolean',
            'practice_enabled' => 'boolean',
            'starts_at' => 'datetime',
            'closes_at' => 'datetime',
            'max_attempts' => 'integer',
            'shuffle_options' => 'boolean',
            'proctoring_enabled' => 'boolean',
            'require_fullscreen' => 'boolean',
            'max_violations' => 'integer',
            'require_webcam' => 'boolean',
            'webcam_interval_seconds' => 'integer',
            'requires_voucher' => 'boolean',
            'access_price' => 'float',
            'hide_results_until_close' => 'boolean',
            'auto_reminders_enabled' => 'boolean',
        ];
    }

    public function topic(): BelongsTo
    {
        return $this->belongsTo(Topic::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creator_id');
    }

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class);
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(ExamAttempt::class);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(ExamAssignment::class);
    }

    public function reports(): HasMany
    {
        return $this->hasMany(QuestionReport::class);
    }

    public function collaborators(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'exam_collaborators', 'exam_id', 'user_id')
            ->withPivot(['added_by', 'role'])
            ->withTimestamps();
    }

    public function certificates(): HasMany
    {
        return $this->hasMany(Certificate::class);
    }

    public function accommodations(): HasMany
    {
        return $this->hasMany(ExamStudentAccommodation::class);
    }

    public function vouchers(): HasMany
    {
        return $this->hasMany(ExamVoucher::class);
    }

    public function enrollments(): HasMany
    {
        return $this->hasMany(ExamEnrollment::class);
    }

    public function requiresVoucher(): bool
    {
        return (bool) $this->requires_voucher;
    }

    public function hasEnrollmentFor(?User $user): bool
    {
        if (! $user) {
            return false;
        }

        if ($this->isManagedBy($user)) {
            return true;
        }

        if ($this->relationLoaded('enrollments')) {
            return $this->enrollments->contains('user_id', $user->id);
        }

        return $this->enrollments()->where('user_id', $user->id)->exists();
    }

    public function accommodationFor(?User $user): ?ExamStudentAccommodation
    {
        if (! $user) {
            return null;
        }

        if ($this->relationLoaded('accommodations')) {
            return $this->accommodations->firstWhere('user_id', $user->id);
        }

        return $this->accommodations()->where('user_id', $user->id)->first();
    }

    public function scopeManagedBy($query, User $user)
    {
        if ($user->isAdmin()) {
            return $query;
        }

        return $query->where(function ($sub) use ($user): void {
            $sub->where('creator_id', $user->id)
                ->orWhereHas('collaborators', fn ($cq) => $cq->where('users.id', $user->id));
        });
    }

    public function isManagedBy(?User $user): bool
    {
        if (! $user) {
            return false;
        }

        if ($user->isAdmin()) {
            return true;
        }

        if (! $user->isInstructor()) {
            return false;
        }

        if ($this->creator_id === $user->id) {
            return true;
        }

        return $this->collaborators()->where('users.id', $user->id)->exists();
    }

    public function groups(): BelongsToMany
    {
        return $this->belongsToMany(Group::class, 'exam_assignments', 'exam_id', 'group_id')
            ->withPivot(['assigned_by', 'due_at', 'notes'])
            ->withTimestamps();
    }

    public function requiresPin(): bool
    {
        return is_string($this->access_pin) && $this->access_pin !== '';
    }

    public function matchesPin(?string $pin): bool
    {
        if (! $this->requiresPin()) {
            return true;
        }

        if ($pin === null) {
            return false;
        }

        return hash_equals((string) $this->access_pin, trim($pin));
    }

    public function isResultsHiddenFor(?User $user): bool
    {
        if (! $this->hide_results_until_close || $this->closes_at === null) {
            return false;
        }

        if (now()->greaterThanOrEqualTo($this->closes_at)) {
            return false;
        }

        if ($this->isManagedBy($user)) {
            return false;
        }

        return true;
    }

    /**
     * Determine whether a user is allowed to access and start this exam based on status and visibility.
     */
    public function isAccessibleBy(?User $user): bool
    {
        if ($this->isManagedBy($user)) {
            return true;
        }

        if ($this->status !== 'published') {
            return false;
        }

        if (($this->visibility ?? self::VISIBILITY_PUBLIC) === self::VISIBILITY_GROUPS_ONLY) {
            if (! $user) {
                return false;
            }

            return $this->assignments()
                ->whereHas('group', function ($gq) use ($user): void {
                    $gq->where('is_active', true)
                        ->whereHas('members', fn ($mq) => $mq->where('users.id', $user->id));
                })
                ->exists();
        }

        return true;
    }

    /**
     * Determine whether Practice Mode can currently be launched by the given user.
     */
    public function canStartPracticeFor(?User $user): bool
    {
        if (! $this->practice_enabled) {
            return false;
        }

        if (! $this->isAccessibleBy($user)) {
            return false;
        }

        if ($this->isManagedBy($user)) {
            return true;
        }

        if ($this->starts_at !== null && now()->lt($this->starts_at)) {
            return false;
        }

        if ($this->isResultsHiddenFor($user)) {
            return false;
        }

        return true;
    }

    protected static function booted(): void
    {
        static::forceDeleting(function (Exam $exam): void {
            $exam->questions()->withTrashed()->get()->each->forceDelete();
            $exam->attempts()->get()->each->delete();
        });
    }
}
