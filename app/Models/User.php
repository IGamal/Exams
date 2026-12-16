<?php

namespace App\Models;

use App\Notifications\ResetPasswordNotification;
use App\Notifications\VerifyEmailNotification;
use App\Services\PlanEntitlementService;
use App\Support\MediaStorage;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

#[Fillable([
    'name',
    'email',
    'password',
    'role',
    'subscription_tier_id',
    'subscription_expires_at',
    'admin_subrole',
    'teacher_approval_status',
    'teacher_approved_at',
    'teacher_rejection_reason',
    'headline',
    'avatar_path',
    'is_active',
    'must_change_password',
    'created_by_teacher_id',
])]
#[Hidden([
    'password',
    'remember_token',
    'two_factor_secret',
    'two_factor_recovery_codes',
])]
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, SoftDeletes;

    /** @var array<int, string> */
    public const ADMIN_SUBROLES = [
        'super_admin',
        'content_moderator',
        'exam_proctor',
        'department_head',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'subscription_expires_at' => 'datetime',
            'teacher_approved_at' => 'datetime',
            'two_factor_confirmed_at' => 'datetime',
            'two_factor_secret' => 'encrypted',
            'two_factor_recovery_codes' => 'encrypted:array',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'must_change_password' => 'boolean',
        ];
    }

    public function createdExams(): HasMany
    {
        return $this->hasMany(Exam::class, 'creator_id');
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(ExamAttempt::class);
    }

    public function socialAccounts(): HasMany
    {
        return $this->hasMany(SocialAccount::class);
    }

    public function createdByTeacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_teacher_id');
    }

    public function managedStudents(): HasMany
    {
        return $this->hasMany(User::class, 'created_by_teacher_id');
    }

    public function groups(): BelongsToMany
    {
        return $this->belongsToMany(Group::class, 'group_memberships', 'user_id', 'group_id')
            ->withPivot('joined_at')
            ->withTimestamps();
    }

    public function advisedGroups(): HasMany
    {
        return $this->hasMany(Group::class, 'teacher_id');
    }

    public function collaboratedExams(): BelongsToMany
    {
        return $this->belongsToMany(Exam::class, 'exam_collaborators', 'user_id', 'exam_id')
            ->withPivot(['added_by', 'role'])
            ->withTimestamps();
    }

    public function collaboratedGroups(): BelongsToMany
    {
        return $this->belongsToMany(Group::class, 'group_collaborators', 'user_id', 'group_id')
            ->withPivot(['added_by', 'role'])
            ->withTimestamps();
    }

    public function certificates(): HasMany
    {
        return $this->hasMany(Certificate::class);
    }

    public function userNotifications(): HasMany
    {
        return $this->hasMany(UserNotification::class)->orderByDesc('id');
    }

    public function mistakeReviews(): HasMany
    {
        return $this->hasMany(StudentMistakeReview::class);
    }

    public function examAccommodations(): HasMany
    {
        return $this->hasMany(ExamStudentAccommodation::class, 'user_id');
    }

    public function loginHistories(): HasMany
    {
        return $this->hasMany(LoginHistory::class)->orderByDesc('logged_in_at');
    }

    public function aiUsageLogs(): HasMany
    {
        return $this->hasMany(AiUsageLog::class)->orderByDesc('id');
    }

    public function subscriptionTier(): BelongsTo
    {
        return $this->belongsTo(SubscriptionTier::class, 'subscription_tier_id');
    }

    public function branding(): HasOne
    {
        return $this->hasOne(TeacherBranding::class);
    }

    public function webhooks(): HasMany
    {
        return $this->hasMany(TeacherWebhook::class);
    }

    public function apiTokens(): HasMany
    {
        return $this->hasMany(TeacherApiToken::class);
    }

    public function examEnrollments(): HasMany
    {
        return $this->hasMany(ExamEnrollment::class);
    }

    public function studyGoals(): HasMany
    {
        return $this->hasMany(StudentStudyGoal::class)->orderByDesc('id');
    }

    public function hasActiveProSubscription(): bool
    {
        if ($this->isAdmin()) {
            return true;
        }

        if ($this->subscription_expires_at !== null && $this->subscription_expires_at->isPast()) {
            return false;
        }

        $tier = $this->subscriptionTier;

        return $tier !== null && $tier->is_active && $tier->is_pro;
    }

    public function hasFeature(string $featureKey): bool
    {
        return app(PlanEntitlementService::class)->canUseFeature($this, $featureKey);
    }

    public function hasTwoFactorEnabled(): bool
    {
        return $this->two_factor_confirmed_at !== null && ! empty($this->two_factor_secret);
    }

    public function effectiveAdminSubrole(): ?string
    {
        if (! $this->isAdmin()) {
            return null;
        }

        return $this->admin_subrole ?: 'super_admin';
    }

    public function isInstructor(): bool
    {
        return in_array($this->role, ['instructor', 'teacher', 'admin'], true);
    }

    public function isTeacher(): bool
    {
        return in_array($this->role, ['instructor', 'teacher'], true);
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin';
    }

    public function isPendingTeacher(): bool
    {
        return $this->teacher_approval_status === 'pending';
    }

    /**
     * Invalidate active database sessions and rotate the remember token.
     */
    public function terminateAllSessions(): void
    {
        if (config('session.driver') === 'database') {
            $table = (string) config('session.table', 'sessions');
            if (Schema::hasTable($table)) {
                DB::table($table)->where('user_id', $this->id)->delete();
            }
        }

        $this->forceFill(['remember_token' => Str::random(60)])->saveQuietly();
    }

    public function avatarUrl(): ?string
    {
        if (! $this->avatar_path) {
            return null;
        }

        if (Str::startsWith($this->avatar_path, ['http://', 'https://'])) {
            return $this->avatar_path;
        }

        return '/storage/'.ltrim($this->avatar_path, '/');
    }

    public function sendPasswordResetNotification($token): void
    {
        $this->notify(new ResetPasswordNotification($token));
    }

    public function sendEmailVerificationNotification(): void
    {
        $this->notify(new VerifyEmailNotification);
    }

    protected static function booted(): void
    {
        static::deleting(function (User $user): void {
            MediaStorage::deletePublicFileIfUnreferenced(
                $user->avatar_path,
                static fn (string $path): bool => static::withTrashed()
                    ->where('avatar_path', $path)
                    ->where('id', '!=', $user->id)
                    ->doesntExist(),
            );

            if (! $user->isForceDeleting() && $user->avatar_path !== null) {
                static::withTrashed()->whereKey($user->id)->update(['avatar_path' => null]);
                $user->avatar_path = null;
            }
        });

        static::forceDeleting(function (User $user): void {
            $user->branding()->get()->each->delete();
            $user->attempts()->get()->each->delete();
            $user->createdExams()->withTrashed()->get()->each->forceDelete();
        });
    }
}
