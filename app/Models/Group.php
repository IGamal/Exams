<?php

namespace App\Models;

use Database\Factories\GroupFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'name',
    'code',
    'description',
    'color',
    'teacher_id',
    'is_active',
])]
class Group extends Model
{
    /** @use HasFactory<GroupFactory> */
    use HasFactory, SoftDeletes;

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function collaborators(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'group_collaborators', 'group_id', 'user_id')
            ->withPivot(['added_by', 'role'])
            ->withTimestamps();
    }

    public function scopeManagedBy($query, User $user)
    {
        if ($user->isAdmin()) {
            return $query;
        }

        return $query->where(function ($sub) use ($user): void {
            $sub->where('teacher_id', $user->id)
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

        if ($this->teacher_id === $user->id) {
            return true;
        }

        return $this->collaborators()->where('users.id', $user->id)->exists();
    }

    public function memberships(): HasMany
    {
        return $this->hasMany(GroupMembership::class);
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'group_memberships', 'group_id', 'user_id')
            ->withPivot('joined_at')
            ->withTimestamps();
    }

    public function students(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'group_memberships', 'group_id', 'user_id')
            ->where('users.role', 'student')
            ->withPivot('joined_at')
            ->withTimestamps();
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(ExamAssignment::class);
    }

    public function exams(): BelongsToMany
    {
        return $this->belongsToMany(Exam::class, 'exam_assignments', 'group_id', 'exam_id')
            ->withPivot(['assigned_by', 'due_at', 'notes'])
            ->withTimestamps();
    }
}
