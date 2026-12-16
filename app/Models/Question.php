<?php

namespace App\Models;

use App\Support\MediaStorage;
use Database\Factories\QuestionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Random\Engine\Mt19937;
use Random\Randomizer;

#[Fillable([
    'exam_id',
    'topic_id',
    'question_type',
    'stem',
    'code_snippet',
    'image_path',
    'audio_path',
    'options',
    'answer_config',
    'correct_option',
    'explanation',
    'hint',
    'difficulty',
    'discrimination',
    'guessing',
    'exposure_count',
    'is_active',
    'is_shared',
    'shared_status',
    'shared_reviewed_by',
    'shared_reviewed_at',
    'shared_rejection_reason',
])]
class Question extends Model
{
    /** @use HasFactory<QuestionFactory> */
    use HasFactory, SoftDeletes;

    /** @var array<int, string> */
    public const SUPPORTED_TYPES = [
        'mcq',
        'true_false',
        'multi_select',
        'numeric',
        'short_answer',
        'ordering',
        'matching',
        'essay',
    ];

    protected static function booted(): void
    {
        static::deleting(function (Question $question): void {
            MediaStorage::deletePublicFileIfUnreferenced(
                $question->image_path,
                fn (string $p): bool => static::withTrashed()
                    ->where('image_path', $p)
                    ->where('id', '!=', $question->id)
                    ->doesntExist()
            );

            MediaStorage::deletePublicFileIfUnreferenced(
                $question->audio_path,
                fn (string $p): bool => static::withTrashed()
                    ->where('audio_path', $p)
                    ->where('id', '!=', $question->id)
                    ->doesntExist()
            );

            if (! $question->isForceDeleting() && ($question->image_path !== null || $question->audio_path !== null)) {
                static::withTrashed()
                    ->whereKey($question->id)
                    ->update([
                        'image_path' => null,
                        'audio_path' => null,
                    ]);
                $question->image_path = null;
                $question->audio_path = null;
            }
        });
    }

    protected function casts(): array
    {
        return [
            'options' => 'array',
            'answer_config' => 'array',
            'difficulty' => 'float',
            'discrimination' => 'float',
            'guessing' => 'float',
            'exposure_count' => 'integer',
            'is_active' => 'boolean',
            'is_shared' => 'boolean',
            'shared_reviewed_at' => 'datetime',
        ];
    }

    public function scopeApprovedShared($query)
    {
        return $query->where('is_shared', true)->where('shared_status', 'approved');
    }

    public function sharedReviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'shared_reviewed_by');
    }

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }

    public function topic(): BelongsTo
    {
        return $this->belongsTo(Topic::class);
    }

    public function attemptAnswers(): HasMany
    {
        return $this->hasMany(AttemptAnswer::class);
    }

    public function reports(): HasMany
    {
        return $this->hasMany(QuestionReport::class);
    }

    public function mistakeReviews(): HasMany
    {
        return $this->hasMany(StudentMistakeReview::class);
    }

    public function difficultyLabel(): string
    {
        if ($this->difficulty < -1.0) {
            return 'Foundational';
        }
        if ($this->difficulty < 0.25) {
            return 'Intermediate';
        }
        if ($this->difficulty < 1.25) {
            return 'Advanced';
        }

        return 'Expert';
    }

    public function imageUrl(): ?string
    {
        if (! $this->image_path) {
            return null;
        }

        if (str_starts_with($this->image_path, 'http://') || str_starts_with($this->image_path, 'https://')) {
            return $this->image_path;
        }

        return '/storage/'.ltrim($this->image_path, '/');
    }

    public function audioUrl(): ?string
    {
        if (! $this->audio_path) {
            return null;
        }

        if (str_starts_with($this->audio_path, 'http://') || str_starts_with($this->audio_path, 'https://')) {
            return $this->audio_path;
        }

        return '/storage/'.ltrim($this->audio_path, '/');
    }

    /**
     * Normalize a single or comma-separated multi-select answer into a sorted, comma-separated string.
     *
     * @param  string|array<int, string>  $selection
     */
    public static function normalizeSelection(string|array $selection): string
    {
        $items = is_array($selection) ? $selection : explode(',', $selection);

        $normalized = collect($items)
            ->map(fn ($item): string => strtolower(trim((string) $item)))
            ->filter(fn (string $item): bool => $item !== '')
            ->unique()
            ->sort()
            ->values()
            ->all();

        return implode(',', $normalized);
    }

    /**
     * Normalize an ordered sequence of item IDs while preserving the candidate's order.
     *
     * @param  string|array<int, string>  $selection
     */
    public static function normalizeOrderedSelection(string|array $selection): string
    {
        $items = is_array($selection) ? $selection : explode(',', $selection);

        $normalized = collect($items)
            ->map(fn ($item): string => strtolower(trim((string) $item)))
            ->filter(fn (string $item): bool => $item !== '')
            ->unique()
            ->values()
            ->all();

        return implode(',', $normalized);
    }

    /**
     * Convert Arabic-Indic / Eastern Arabic numerals and decimal separators to ASCII.
     */
    public static function normalizeNumericString(string $raw): string
    {
        $arabic = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '٫', '−', '،'];
        $ascii = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '-', '.'];

        return trim(str_replace($arabic, $ascii, $raw));
    }

    /**
     * Normalize a candidate's response string according to this question's type.
     *
     * @param  string|array<int, string>  $selection
     */
    public function normalizeAnswerForType(string|array $selection): string
    {
        $type = $this->question_type ?? 'mcq';

        if ($type === 'ordering') {
            return self::normalizeOrderedSelection($selection);
        }

        if ($type === 'matching') {
            return self::normalizeSelection($selection);
        }

        if ($type === 'numeric') {
            $raw = is_array($selection) ? (string) ($selection[0] ?? '') : $selection;

            return self::normalizeNumericString($raw);
        }

        if ($type === 'short_answer') {
            $raw = is_array($selection) ? (string) ($selection[0] ?? '') : $selection;

            return preg_replace('/\s+/u', ' ', trim($raw)) ?? '';
        }

        if ($type === 'essay') {
            $raw = is_array($selection) ? (string) ($selection[0] ?? '') : $selection;

            return trim(str_replace(["\r\n", "\r"], "\n", $raw));
        }

        return self::normalizeSelection($selection);
    }

    public function isManualGraded(): bool
    {
        return ($this->question_type ?? 'mcq') === 'essay';
    }

    public function essayMaxPoints(): float
    {
        $config = $this->answer_config ?? [];

        return round(max(1.0, min(100.0, (float) ($config['max_points'] ?? 10.0))), 2);
    }

    public function essayPassThresholdPercent(): int
    {
        $config = $this->answer_config ?? [];

        return max(1, min(100, (int) ($config['pass_threshold_percent'] ?? 60)));
    }

    /**
     * Determine whether the provided answer matches this question's canonical answer(s).
     *
     * @param  string|array<int, string>  $selection
     */
    public function isCorrectSelection(string|array $selection): bool
    {
        $type = $this->question_type ?? 'mcq';

        if ($type === 'essay') {
            return false;
        }

        if ($type === 'numeric') {
            $candidate = $this->normalizeAnswerForType($selection);
            if (! is_numeric($candidate)) {
                return false;
            }

            $config = $this->answer_config ?? [];
            $expectedRaw = $config['expected_number'] ?? self::normalizeNumericString((string) $this->correct_option);
            if (! is_numeric((string) $expectedRaw)) {
                return false;
            }

            $tolerance = max(0.0, (float) ($config['tolerance'] ?? 0.0));

            return abs((float) $candidate - (float) $expectedRaw) <= ($tolerance + 1e-9);
        }

        if ($type === 'short_answer') {
            $candidate = $this->normalizeAnswerForType($selection);
            if ($candidate === '') {
                return false;
            }

            $config = $this->answer_config ?? [];
            $caseSensitive = (bool) ($config['case_sensitive'] ?? false);
            $accepted = $config['accepted_answers'] ?? [$this->correct_option];
            if (! is_array($accepted) || $accepted === []) {
                $accepted = [$this->correct_option];
            }

            $normCandidate = $caseSensitive ? $candidate : mb_strtolower($candidate, 'UTF-8');

            foreach ($accepted as $allowed) {
                $cleanAllowed = preg_replace('/\s+/u', ' ', trim((string) $allowed)) ?? '';
                if ($cleanAllowed === '') {
                    continue;
                }
                $normAllowed = $caseSensitive ? $cleanAllowed : mb_strtolower($cleanAllowed, 'UTF-8');
                if ($normCandidate === $normAllowed) {
                    return true;
                }
            }

            return false;
        }

        if ($type === 'ordering') {
            return self::normalizeOrderedSelection($selection) === self::normalizeOrderedSelection((string) $this->correct_option);
        }

        if ($type === 'matching') {
            return self::normalizeSelection($selection) === self::normalizeSelection((string) $this->correct_option);
        }

        return self::normalizeSelection($selection) === self::normalizeSelection((string) $this->correct_option);
    }

    /**
     * Deterministically shuffle an array for a specific attempt & question without losing IDs.
     *
     * @template TItem
     *
     * @param  array<int, TItem>  $items
     * @return array<int, TItem>
     */
    public function deterministicShuffleForAttempt(array $items, int $attemptId, string $salt = 'opt'): array
    {
        if (count($items) <= 1) {
            return array_values($items);
        }

        $seed = crc32("{$attemptId}:{$this->id}:{$salt}");
        $randomizer = new Randomizer(new Mt19937($seed));

        return $randomizer->shuffleArray(array_values($items));
    }

    /**
     * Prepare safe candidate-facing payload (hides answer keys, deterministically shuffles options/ordering/matching).
     *
     * @return array<string, mixed>
     */
    public function toRunnerPayload(int $attemptId, bool $shuffleOptions = false, bool $includeHint = false): array
    {
        $type = $this->question_type ?? 'mcq';
        $options = $this->options ?? [];
        $config = $this->answer_config ?? [];

        if ($type === 'ordering') {
            $options = $this->deterministicShuffleForAttempt($options, $attemptId, 'order');
            if ($options === ($this->options ?? []) && count($options) > 1) {
                // Ensure ordering items are never left in exact canonical order when possible
                $first = array_shift($options);
                $options[] = $first;
            }
        } elseif ($shuffleOptions && in_array($type, ['mcq', 'multi_select'], true)) {
            $options = $this->deterministicShuffleForAttempt($options, $attemptId, 'opts');
        }

        $matchingChoices = null;
        if ($type === 'matching') {
            $pairs = $config['pairs'] ?? [];
            $choices = collect($pairs)
                ->map(fn (array $pair): array => [
                    'id' => (string) ($pair['right_id'] ?? ''),
                    'text' => (string) ($pair['right'] ?? ''),
                ])
                ->filter(fn (array $c): bool => $c['id'] !== '')
                ->values()
                ->all();

            $matchingChoices = $this->deterministicShuffleForAttempt($choices, $attemptId, 'match');
        }

        return [
            'id' => $this->id,
            'question_type' => $type,
            'stem' => $this->stem,
            'code_snippet' => $this->code_snippet,
            'image_url' => $this->imageUrl(),
            'audio_url' => $this->audioUrl(),
            'options' => $options,
            'matching_choices' => $matchingChoices,
            'numeric_unit' => $type === 'numeric' ? ($config['unit'] ?? null) : null,
            'essay_max_points' => $type === 'essay' ? $this->essayMaxPoints() : null,
            'essay_rubric' => $type === 'essay' ? ($config['rubric'] ?? null) : null,
            'difficulty' => $this->difficulty,
            'difficulty_label' => $this->difficultyLabel(),
            'discrimination' => $this->discrimination,
            'hint' => $includeHint ? $this->hint : null,
            'topic' => $this->topic,
        ];
    }

    /**
     * Format the canonical answer key in a human-readable form across all supported types.
     */
    public function formatCorrectDisplay(): string
    {
        $type = $this->question_type ?? 'mcq';

        if ($type === 'numeric') {
            $unit = $this->answer_config['unit'] ?? null;

            return trim((string) $this->correct_option.($unit ? " {$unit}" : ''));
        }

        if ($type === 'short_answer') {
            $accepted = $this->answer_config['accepted_answers'] ?? [$this->correct_option];

            return implode(' / ', array_map('strval', is_array($accepted) ? $accepted : [$this->correct_option]));
        }

        if ($type === 'ordering') {
            $byId = collect($this->options ?? [])->keyBy(fn ($o) => strtolower((string) ($o['id'] ?? '')));

            return collect(explode(',', (string) $this->correct_option))
                ->map(fn ($id) => $byId->get(strtolower(trim($id)))['text'] ?? $id)
                ->implode(' → ');
        }

        if ($type === 'matching') {
            $pairs = $this->answer_config['pairs'] ?? [];

            return collect($pairs)
                ->map(fn ($p): string => ($p['left'] ?? '').' → '.($p['right'] ?? ''))
                ->implode(' | ');
        }

        if ($type === 'essay') {
            $maxPts = $this->essayMaxPoints();
            $sample = trim((string) (($this->answer_config ?? [])['sample_answer'] ?? ''));

            return $sample !== ''
                ? "Rubric ({$maxPts} pts): {$sample}"
                : "Manual Rubric Grading ({$maxPts} pts)";
        }

        return strtoupper((string) $this->correct_option);
    }
}
