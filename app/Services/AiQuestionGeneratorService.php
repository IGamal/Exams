<?php

namespace App\Services;

use App\Exceptions\AiGovernanceException;
use App\Models\AiUsageLog;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\SiteSetting;
use App\Models\StudentStudyGoal;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;

class AiQuestionGeneratorService
{
    public function resolveConfiguredModel(): string
    {
        $configured = Schema::hasTable('site_settings')
            ? (SiteSetting::current()->ai_model ?: '')
            : '';

        return $configured !== '' ? $configured : (string) config('services.gemini.model', 'gemini-2.5-flash');
    }

    /**
     * Verify global AI kill-switch and per-user daily/monthly quotas.
     *
     * @throws AiGovernanceException
     */
    public function enforceQuota(?User $actor, string $context, int $itemsRequested = 1, ?int $examId = null): void
    {
        $settings = SiteSetting::current();
        $model = $this->resolveConfiguredModel();

        if (! ($settings->ai_enabled ?? true)) {
            $this->logUsage(
                actor: $actor,
                examId: $examId,
                context: $context,
                provider: 'gemini',
                model: $model,
                itemsRequested: $itemsRequested,
                itemsGenerated: 0,
                status: 'disabled',
                errorMessage: 'AI generation is disabled by administrator settings.'
            );

            throw new AiGovernanceException(
                'AI tools are currently disabled by the site administrator.',
                403,
                'ai_disabled'
            );
        }

        if (! $actor || $actor->isAdmin() || ! Schema::hasTable('ai_usage_logs')) {
            return;
        }

        $dailyQuota = max(0, (int) ($settings->ai_daily_quota ?? 30));
        $monthlyQuota = max(0, (int) ($settings->ai_monthly_quota ?? 300));
        $tierMonthlyLimit = app(PlanEntitlementService::class)->featureLimit($actor, 'ai_monthly_quota');
        if ($tierMonthlyLimit !== null) {
            $monthlyQuota = $monthlyQuota > 0 ? min($monthlyQuota, $tierMonthlyLimit) : $tierMonthlyLimit;
        }

        $dailyUsed = AiUsageLog::query()
            ->where('user_id', $actor->id)
            ->where('created_at', '>=', now()->startOfDay())
            ->whereIn('status', ['success', 'fallback'])
            ->count();

        if ($dailyQuota > 0 && $dailyUsed >= $dailyQuota) {
            $this->logUsage(
                actor: $actor,
                examId: $examId,
                context: $context,
                provider: 'gemini',
                model: $model,
                itemsRequested: $itemsRequested,
                itemsGenerated: 0,
                status: 'blocked_quota',
                errorMessage: "Daily AI quota reached ({$dailyUsed}/{$dailyQuota})."
            );

            throw new AiGovernanceException(
                "You have reached your daily AI usage limit ({$dailyUsed}/{$dailyQuota} requests).",
                429,
                'daily_quota_exceeded'
            );
        }

        $monthlyUsed = AiUsageLog::query()
            ->where('user_id', $actor->id)
            ->where('created_at', '>=', now()->startOfMonth())
            ->whereIn('status', ['success', 'fallback'])
            ->count();

        if ($monthlyQuota > 0 && $monthlyUsed >= $monthlyQuota) {
            $this->logUsage(
                actor: $actor,
                examId: $examId,
                context: $context,
                provider: 'gemini',
                model: $model,
                itemsRequested: $itemsRequested,
                itemsGenerated: 0,
                status: 'blocked_quota',
                errorMessage: "Monthly AI quota reached ({$monthlyUsed}/{$monthlyQuota})."
            );

            throw new AiGovernanceException(
                "You have reached your monthly AI usage limit ({$monthlyUsed}/{$monthlyQuota} requests).",
                429,
                'monthly_quota_exceeded'
            );
        }
    }

    public function logUsage(
        ?User $actor,
        ?int $examId,
        string $context,
        string $provider,
        ?string $model,
        int $itemsRequested,
        int $itemsGenerated,
        string $status = 'success',
        ?string $errorMessage = null,
        ?int $estimatedTokens = null,
    ): void {
        if (! Schema::hasTable('ai_usage_logs')) {
            return;
        }

        AiUsageLog::query()->create([
            'user_id' => $actor?->id,
            'exam_id' => $examId,
            'context' => $context,
            'provider' => $provider,
            'model' => $model ?: $this->resolveConfiguredModel(),
            'items_requested' => max(1, $itemsRequested),
            'items_generated' => max(0, $itemsGenerated),
            'estimated_tokens' => $estimatedTokens ?? (max(0, $itemsGenerated) * 280),
            'status' => $status,
            'error_message' => $errorMessage,
        ]);
    }

    /**
     * Generate calibrated draft questions using Gemini API (when configured)
     * or the built-in structured lesson analyzer fallback.
     *
     * @param  array<int, string>  $questionTypes
     * @return array{provider: string, drafts: array<int, array<string, mixed>>}
     */
    public function generate(
        ?Exam $exam = null,
        string $topicPrompt = '',
        string $sourceText = '',
        string $questionType = 'mcq',
        int $count = 5,
        string $difficultyProfile = 'adaptive_mix',
        string $language = 'auto',
        string $examTitle = '',
        string $examDescription = '',
        string $adaptiveMode = 'irt_3pl',
        array $questionTypes = [],
        string $topicName = '',
        ?User $actor = null
    ): array {
        $count = max(1, min(20, $count));
        if ($actor !== null) {
            $this->enforceQuota($actor, 'question_generation', $count, $exam?->id);
        }

        $model = $this->resolveConfiguredModel();
        $resolvedTitle = trim($exam?->title ?? $examTitle);
        $resolvedDescription = trim($exam?->description ?? $examDescription);
        $resolvedTopicName = trim($exam?->topic?->name ?? $topicName);
        $resolvedAdaptiveMode = $exam?->adaptive_mode ?? (in_array($adaptiveMode, ['irt_2pl', 'irt_3pl'], true) ? $adaptiveMode : 'irt_3pl');
        $resolvedTopicPrompt = trim($topicPrompt) !== ''
            ? trim($topicPrompt)
            : trim(collect([$resolvedTitle, $resolvedTopicName])->filter()->implode(' — '));

        if ($resolvedTopicPrompt === '' && $resolvedDescription !== '') {
            $resolvedTopicPrompt = mb_substr($resolvedDescription, 0, 120);
        }

        $allowedTypes = $this->resolveTypesCycle($questionType, $questionTypes);
        $combinedSample = trim(collect([$resolvedTitle, $resolvedTopicName, $resolvedDescription, $resolvedTopicPrompt, $sourceText])->filter()->implode("\n"));
        $resolvedLanguage = $this->detectLanguage($combinedSample, $language);

        $geminiKey = (string) config('services.gemini.key', '');
        if ($geminiKey !== '') {
            $remote = $this->generateViaGemini(
                apiKey: $geminiKey,
                examTitle: $resolvedTitle !== '' ? $resolvedTitle : $resolvedTopicPrompt,
                examDescription: $resolvedDescription,
                topicPrompt: $resolvedTopicPrompt,
                sourceText: $sourceText,
                allowedTypes: $allowedTypes,
                count: $count,
                difficultyProfile: $difficultyProfile,
                language: $resolvedLanguage,
                adaptiveMode: $resolvedAdaptiveMode,
                model: $model,
            );

            if ($remote !== null && count($remote) > 0) {
                $this->logUsage(
                    actor: $actor,
                    examId: $exam?->id,
                    context: 'question_generation',
                    provider: 'gemini',
                    model: $model,
                    itemsRequested: $count,
                    itemsGenerated: count($remote),
                    status: 'success',
                );

                return [
                    'provider' => 'gemini',
                    'drafts' => $remote,
                ];
            }
        }

        $effectiveSource = trim(collect([$resolvedDescription, $sourceText])->filter()->implode("\n\n"));

        $localDrafts = $this->generateLocally(
            examTitle: $resolvedTitle !== '' ? $resolvedTitle : $resolvedTopicPrompt,
            topicPrompt: $resolvedTopicPrompt,
            sourceText: $effectiveSource,
            allowedTypes: $allowedTypes,
            count: $count,
            difficultyProfile: $difficultyProfile,
            language: $resolvedLanguage,
            is2pl: $resolvedAdaptiveMode === 'irt_2pl',
        );

        $this->logUsage(
            actor: $actor,
            examId: $exam?->id,
            context: 'question_generation',
            provider: 'local_synthesizer',
            model: $model,
            itemsRequested: $count,
            itemsGenerated: count($localDrafts),
            status: $geminiKey !== '' ? 'fallback' : 'success',
            estimatedTokens: 0,
        );

        return [
            'provider' => 'local_synthesizer',
            'drafts' => $localDrafts,
        ];
    }

    /**
     * @param  array<int, string>  $questionTypes
     * @return array<int, string>
     */
    private function resolveTypesCycle(string $questionType, array $questionTypes): array
    {
        $filtered = collect($questionTypes)
            ->map(fn ($type): string => trim((string) $type))
            ->filter(fn (string $type): bool => in_array($type, Question::SUPPORTED_TYPES, true))
            ->unique()
            ->values()
            ->all();

        if ($filtered !== []) {
            return $filtered;
        }

        if ($questionType === 'mixed') {
            return ['mcq', 'true_false', 'numeric', 'short_answer'];
        }

        if (in_array($questionType, Question::SUPPORTED_TYPES, true)) {
            return [$questionType];
        }

        return ['mcq'];
    }

    /**
     * @param  array<int, string>  $allowedTypes
     * @return array<int, array<string, mixed>>|null
     */
    private function generateViaGemini(
        string $apiKey,
        string $examTitle,
        string $examDescription,
        string $topicPrompt,
        string $sourceText,
        array $allowedTypes,
        int $count,
        string $difficultyProfile,
        string $language,
        string $adaptiveMode,
        ?string $model = null
    ): ?array {
        $resolvedModel = $model ?: $this->resolveConfiguredModel();
        $endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{$resolvedModel}:generateContent";

        $langLabel = $language === 'ar' ? 'Arabic' : 'English';
        $excerpt = mb_substr(trim($sourceText), 0, 12000);
        $typesList = implode(', ', $allowedTypes);

        $prompt = implode("\n", array_filter([
            "You are an expert psychometric item writer creating {$count} calibrated adaptive exam questions in {$langLabel}.",
            "Exam Title: {$examTitle}",
            $examDescription !== '' ? "Exam Description / Objectives: {$examDescription}" : null,
            "Topic / Focus: {$topicPrompt}",
            "Adaptive IRT Model: {$adaptiveMode}",
            "Allowed Question Types (distribute evenly across ONLY these types): {$typesList}",
            "Target IRT Difficulty Profile: {$difficultyProfile}",
            $excerpt !== '' ? "Source Lesson Material:\n{$excerpt}" : 'No extra lesson file provided; author rigorous conceptual items directly from the exam title, description, and topic.',
            'Return ONLY a JSON array of objects, each with fields:',
            '- question_type: one of ['.$typesList.']',
            '- stem: clear question prompt (may use LaTeX $...$ if STEM)',
            '- option_a, option_b, option_c, option_d (for mcq and multi_select), or option_a="True"/option_b="False" (for true_false)',
            '- correct_option: "a"|"b"|"c"|"d" for mcq/true_false, or comma-separated like "a,c" for multi_select',
            '- expected_number (number) + numeric_tolerance (number) + numeric_unit (string|null) for numeric',
            '- accepted_answers (pipe-separated string, e.g. "HTTPS | HTTP over TLS") for short_answer',
            '- ordering_items: array of 3-5 step strings in TRUE top-to-bottom sequence (for ordering)',
            '- matching_pairs: array of 3-4 objects {left, right} (for matching)',
            '- essay_rubric (grading rubric criteria string) + essay_max_points (number, default 10) + essay_pass_threshold (int %, default 60) + essay_sample_answer (model answer outline) for essay',
            '- explanation: concise answer rationale',
            '- difficulty: float between -2.5 and 2.5 (IRT b parameter)',
            '- discrimination: float between 0.7 and 2.2 (IRT a parameter)',
            '- guessing: float between 0.0 and 0.35 (IRT c parameter; 0.0 if 2PL or non-choice)',
        ]));

        try {
            $response = Http::timeout(25)
                ->withHeaders(['x-goog-api-key' => $apiKey])
                ->post($endpoint, [
                    'contents' => [
                        ['parts' => [['text' => $prompt]]],
                    ],
                    'generationConfig' => [
                        'responseMimeType' => 'application/json',
                        'temperature' => 0.4,
                    ],
                ]);

            if (! $response->successful()) {
                return null;
            }

            $rawText = (string) data_get($response->json(), 'candidates.0.content.parts.0.text', '');
            $decoded = json_decode($rawText, true);
            if (! is_array($decoded)) {
                return null;
            }

            $items = array_is_list($decoded) ? $decoded : ($decoded['questions'] ?? []);
            if (! is_array($items)) {
                return null;
            }

            return collect($items)
                ->take($count)
                ->map(fn ($item, int $idx): array => $this->normalizeDraftItem(
                    is_array($item) ? $item : [],
                    $idx,
                    $count,
                    $difficultyProfile,
                    $adaptiveMode === 'irt_2pl',
                    $allowedTypes
                ))
                ->values()
                ->all();
        } catch (\Throwable $e) {
            report($e);

            return null;
        }
    }

    /**
     * Synthesize structured draft questions locally from lesson sentences & topic keywords.
     *
     * @param  array<int, string>  $allowedTypes
     * @return array<int, array<string, mixed>>
     */
    private function generateLocally(
        string $examTitle,
        string $topicPrompt,
        string $sourceText,
        array $allowedTypes,
        int $count,
        string $difficultyProfile,
        string $language,
        bool $is2pl
    ): array {
        $topic = trim($topicPrompt) !== '' ? trim($topicPrompt) : $examTitle;
        $facts = $this->extractKeyFacts($sourceText);
        $isArabic = $language === 'ar';
        $typesCycle = $allowedTypes !== [] ? $allowedTypes : ['mcq'];

        $drafts = [];

        for ($i = 0; $i < $count; $i++) {
            $type = $typesCycle[$i % count($typesCycle)];
            $fact = $facts[$i % max(1, count($facts))] ?? null;
            $difficulty = $this->pickTargetDifficulty($i, $count, $difficultyProfile);
            $discrimination = round(min(2.1, max(0.85, 1.15 + ($i % 4) * 0.18)), 2);

            if ($type === 'true_false') {
                $statement = $fact['sentence'] ?? ($isArabic
                    ? "في موضوع {$topic}، يؤدي تحسين المعالجة الأساسية إلى رفع الدقة وتقليل زمن الاستجابة."
                    : "In {$topic}, optimizing the core invariant improves correctness and predictability.");
                $isTrue = $i % 2 === 0;

                $drafts[] = $this->normalizeDraftItem([
                    'question_type' => 'true_false',
                    'stem' => $isArabic
                        ? ($isTrue ? "صح أم خطأ: {$statement}" : "صح أم خطأ: يمكن تجاهل القيد التالي دون أي أثر في {$topic}: {$statement}")
                        : ($isTrue ? "True or False: {$statement}" : "True or False: In {$topic}, the following principle is completely irrelevant: {$statement}"),
                    'option_a' => $isArabic ? 'صحيح' : 'True',
                    'option_b' => $isArabic ? 'خطأ' : 'False',
                    'correct_option' => $isTrue ? 'a' : 'b',
                    'explanation' => $fact['sentence'] ?? ($isArabic
                        ? "بناءً على مفاهيم {$topic} الأساسية."
                        : "Directly grounded in core {$topic} concepts."),
                    'difficulty' => $difficulty,
                    'discrimination' => $discrimination,
                    'guessing' => $is2pl ? 0.0 : 0.5,
                ], $i, $count, $difficultyProfile, $is2pl, $allowedTypes);

                continue;
            }

            if ($type === 'numeric') {
                $numberMatch = $fact['number'] ?? (($i + 2) * 5);
                $keyword = $fact['term'] ?? $topic;
                $drafts[] = $this->normalizeDraftItem([
                    'question_type' => 'numeric',
                    'stem' => $fact && $fact['number'] !== null
                        ? ($isArabic
                            ? "استناداً إلى النص حول «{$keyword}» ({$fact['masked_sentence']})، ما القيمة الرقمية الصحيحة المذكورة؟"
                            : "Based on the lesson excerpt on \"{$keyword}\" ({$fact['masked_sentence']}), what numeric value completes the statement?")
                        : ($isArabic
                            ? 'احسب القيمة المرجعية للتمرين رقم '.($i + 1)." في {$topic} إذا كان المعامل الأساسي = ".($i + 2).' مضروباً في 5:'
                            : "Calculate the baseline metric for {$topic} scenario #".($i + 1).' when the base factor equals '.($i + 2).' multiplied by 5:'),
                    'expected_number' => (float) $numberMatch,
                    'numeric_tolerance' => 0.01,
                    'numeric_unit' => '',
                    'explanation' => $isArabic
                        ? "القيمة المتوقعة هي {$numberMatch} وفق معطيات {$topic}."
                        : "The expected numeric value is {$numberMatch} from the {$topic} specification.",
                    'difficulty' => $difficulty,
                    'discrimination' => $discrimination,
                    'guessing' => 0.0,
                ], $i, $count, $difficultyProfile, $is2pl, $allowedTypes);

                continue;
            }

            if ($type === 'short_answer') {
                $term = $fact['term'] ?? $topic;
                $clue = $fact['masked_sentence'] ?? ($isArabic
                    ? "ما المفهوم الرئيسي المرتبط بهذا الوصف في {$topic}؟"
                    : "Identify the primary concept associated with this {$topic} principle.");
                $drafts[] = $this->normalizeDraftItem([
                    'question_type' => 'short_answer',
                    'stem' => $isArabic
                        ? "اذكر المصطلح الدقيق الذي يعبّر عن النقطة التالية في {$topic}: {$clue}"
                        : "Provide the exact key term for the following {$topic} concept: {$clue}",
                    'accepted_answers' => $term,
                    'case_sensitive' => false,
                    'explanation' => $fact['sentence'] ?? ($isArabic
                        ? "الإجابة الدقيقة هي: {$term}."
                        : "The exact concept referred to is {$term}."),
                    'difficulty' => $difficulty,
                    'discrimination' => $discrimination,
                    'guessing' => 0.0,
                ], $i, $count, $difficultyProfile, $is2pl, $allowedTypes);

                continue;
            }

            if ($type === 'multi_select') {
                $term = $fact['term'] ?? $topic;
                $sentence = $fact['sentence'] ?? ($isArabic
                    ? "تطبيق معايير التحقق الدقيقة في {$topic}"
                    : "Applies rigorous verification standards within {$topic}");

                $drafts[] = $this->normalizeDraftItem([
                    'question_type' => 'multi_select',
                    'stem' => $isArabic
                        ? "اختر جميع العبارات الصحيحة المتعلقة بمفهوم «{$term}» في {$topic}:"
                        : "Select all accurate statements regarding \"{$term}\" in {$topic}:",
                    'option_a' => $sentence,
                    'option_b' => $isArabic
                        ? "يتكامل {$term} مع تقييم الأداء والضبط الكمي في {$topic}."
                        : "{$term} integrates structured measurement and validation across {$topic}.",
                    'option_c' => $isArabic
                        ? 'يُلغي الحاجة إلى التحقق من المدخلات أو المخرجات تماماً.'
                        : 'Eliminates input validation and correctness guarantees completely.',
                    'option_d' => $isArabic
                        ? 'يعمل فقط عند تعطيل جميع القواعد المرجعية.'
                        : 'Operates solely when baseline specifications are disabled.',
                    'correct_option' => 'a,b',
                    'explanation' => $isArabic
                        ? "الخياران (أ) و(ب) يصفان الخصائص الأساسية الصحيحة لمفهوم {$term}."
                        : "Options A and B capture the valid core properties of {$term}.",
                    'difficulty' => $difficulty,
                    'discrimination' => $discrimination,
                    'guessing' => $is2pl ? 0.0 : 0.12,
                ], $i, $count, $difficultyProfile, $is2pl, $allowedTypes);

                continue;
            }

            if ($type === 'ordering') {
                $term = $fact['term'] ?? $topic;
                $steps = $isArabic
                    ? [
                        "تحديد المعطيات والشروط الأساسية في {$term}",
                        "صياغة النموذج أو الخطة التحليلية لـ {$topic}",
                        'تطبيق الخطوات الحسابية أو المنطقية وفق القيود',
                        'التحقق من صحة النتائج ومعايرة المخرجات',
                    ]
                    : [
                        "Define baseline inputs and constraints for {$term}",
                        "Formulate the core {$topic} model or strategy",
                        'Execute transformations while preserving invariants',
                        'Validate output accuracy against boundary conditions',
                    ];

                $drafts[] = $this->normalizeDraftItem([
                    'question_type' => 'ordering',
                    'stem' => $isArabic
                        ? "رتّب المراحل التالية بالتسلسل الصحيح لتنفيذ {$term} ضمن {$topic}:"
                        : "Arrange the following steps in the correct sequence for applying {$term} in {$topic}:",
                    'ordering_items' => $steps,
                    'explanation' => $isArabic
                        ? 'يبدأ التسلسل الصحيح بتحديد المعطيات ثم الصياغة والتنفيذ وأخيراً التحقق.'
                        : 'The workflow progresses from defining constraints, modeling, execution, to final validation.',
                    'difficulty' => $difficulty,
                    'discrimination' => $discrimination,
                    'guessing' => 0.0,
                ], $i, $count, $difficultyProfile, $is2pl, $allowedTypes);

                continue;
            }

            if ($type === 'matching') {
                $term = $fact['term'] ?? $topic;
                $pairs = $isArabic
                    ? [
                        ['left' => "المفهوم الأساسي ({$term})", 'right' => "تحديد البنية المرجعية لـ {$topic}"],
                        ['left' => 'التحقق المنهجي', 'right' => 'ضمان مطابقة النتائج للمعايير'],
                        ['left' => 'معايرة الصعوبة', 'right' => 'قياس كفاءة الأداء بدقة'],
                    ]
                    : [
                        ['left' => "Core Principle ({$term})", 'right' => "Defines foundational {$topic} behavior"],
                        ['left' => 'Invariant Verification', 'right' => 'Ensures outputs stay within valid bounds'],
                        ['left' => 'Calibration Metric', 'right' => 'Quantifies reliability across scenarios'],
                    ];

                $drafts[] = $this->normalizeDraftItem([
                    'question_type' => 'matching',
                    'stem' => $isArabic
                        ? "طابق كل عنصر في {$topic} بالوصف الصحيح المقابل له:"
                        : "Match each {$topic} concept with its corresponding role or definition:",
                    'matching_pairs' => $pairs,
                    'explanation' => $isArabic
                        ? "توضح أزواج المطابقة العلاقة بين مفاهيم {$topic} ووظيفتها."
                        : "Each pair links a key {$topic} concept to its operational purpose.",
                    'difficulty' => $difficulty,
                    'discrimination' => $discrimination,
                    'guessing' => 0.0,
                ], $i, $count, $difficultyProfile, $is2pl, $allowedTypes);

                continue;
            }

            if ($type === 'essay') {
                $term = $fact['term'] ?? $topic;
                $sentence = $fact['sentence'] ?? ($isArabic
                    ? "يعتمد {$topic} على تحليل المفاهيم الأساسية والمقارنة بين البدائل بوضوح."
                    : "{$topic} requires rigorous analytical reasoning and justification of trade-offs.");

                $drafts[] = $this->normalizeDraftItem([
                    'question_type' => 'essay',
                    'stem' => $isArabic
                        ? "اشرح بالتفصيل دور «{$term}» في {$topic}، وناقش أهم التطبيقات والقيود العملية مع ذكر مثال توضيحي."
                        : "Explain the role of \"{$term}\" in {$topic}, analyze its practical trade-offs or edge cases, and illustrate with a concrete example.",
                    'essay_rubric' => $isArabic
                        ? "1) تعريف دقيق لمفهوم {$term} (3 نقاط)\n2) تحليل الفوائد والقيود العملية (4 نقاط)\n3) تقديم مثال تطبيقي واضح ومقنع (3 نقاط)"
                        : "1) Clear definition of {$term} (3 pts)\n2) Analysis of trade-offs and constraints (4 pts)\n3) Concrete, accurate illustrative example (3 pts)",
                    'essay_max_points' => 10,
                    'essay_pass_threshold' => 60,
                    'essay_sample_answer' => $sentence,
                    'explanation' => $sentence,
                    'difficulty' => $difficulty,
                    'discrimination' => $discrimination,
                    'guessing' => 0.0,
                ], $i, $count, $difficultyProfile, $is2pl, $allowedTypes);

                continue;
            }

            // Default MCQ
            $term = $fact['term'] ?? $topic;
            $sentence = $fact['sentence'] ?? ($isArabic
                ? "يركّز {$topic} على تطبيق المعايير الصحيحة لضمان الكفاءة والدقة."
                : "{$topic} relies on structured reasoning to ensure accuracy and reliability.");

            $otherTerms = collect($facts)
                ->pluck('term')
                ->filter(fn ($t): bool => is_string($t) && $t !== '' && mb_strtolower($t) !== mb_strtolower((string) $term))
                ->unique()
                ->values();

            $correctText = $sentence;

            $distractors = $isArabic
                ? [
                    $otherTerms->get(0) ? "يقتصر هذا المفهوم فقط على {$otherTerms->get(0)} دون أي تطبيقات أخرى في {$topic}." : "يتجاهل جميع خطوات التحقق ويعتمد على الاختيار العشوائي في {$topic}.",
                    'يؤدي دائماً إلى إلغاء الحاجة للمعايرة أو القياس الكمي.',
                    'يُستخدم فقط عند غياب المدخلات ولا يعمل مع البيانات الحقيقية.',
                ]
                : [
                    $otherTerms->get(0) ? "Applies exclusively to {$otherTerms->get(0)} while bypassing core {$topic} constraints." : 'Bypasses validation altogether and relies on uncalibrated guesswork.',
                    'Eliminates precision checks and reduces reliability under varying inputs.',
                    'Only applies to static, non-adaptive environments with zero feedback.',
                ];

            $correctSlot = ['a', 'b', 'c', 'd'][$i % 4];
            $slotOptions = [];
            $dIdx = 0;
            foreach (['a', 'b', 'c', 'd'] as $slot) {
                $slotOptions["option_{$slot}"] = $slot === $correctSlot ? $correctText : ($distractors[$dIdx++] ?? 'Alternative option');
            }

            $drafts[] = $this->normalizeDraftItem([
                'question_type' => 'mcq',
                'stem' => $isArabic
                    ? "أيّ من العبارات التالية يصف بدقة مفهوم «{$term}» ضمن {$topic}؟"
                    : "Which statement accurately describes \"{$term}\" in {$topic}?",
                ...$slotOptions,
                'correct_option' => $correctSlot,
                'explanation' => $isArabic
                    ? "العبارة الصحيحة هي التي تلخّص مبدأ {$term}: {$sentence}"
                    : "The correct option reflects the core principle of {$term}: {$sentence}",
                'difficulty' => $difficulty,
                'discrimination' => $discrimination,
                'guessing' => $is2pl ? 0.0 : 0.25,
            ], $i, $count, $difficultyProfile, $is2pl, $allowedTypes);
        }

        return $drafts;
    }

    /**
     * @param  array<string, mixed>  $raw
     * @param  array<int, string>  $allowedTypes
     * @return array<string, mixed>
     */
    private function normalizeDraftItem(
        array $raw,
        int $idx,
        int $total,
        string $profile,
        bool $is2pl,
        array $allowedTypes = Question::SUPPORTED_TYPES
    ): array {
        $validTypes = $allowedTypes !== [] ? $allowedTypes : Question::SUPPORTED_TYPES;
        $rawType = (string) ($raw['question_type'] ?? $validTypes[0] ?? 'mcq');
        $type = in_array($rawType, $validTypes, true)
            ? $rawType
            : (in_array($rawType, Question::SUPPORTED_TYPES, true) && count($validTypes) === count(Question::SUPPORTED_TYPES)
                ? $rawType
                : $validTypes[$idx % count($validTypes)]);

        $difficulty = isset($raw['difficulty']) && is_numeric($raw['difficulty'])
            ? round(max(-3.0, min(3.0, (float) $raw['difficulty'])), 2)
            : $this->pickTargetDifficulty($idx, $total, $profile);

        $discrimination = isset($raw['discrimination']) && is_numeric($raw['discrimination'])
            ? round(max(0.3, min(2.5, (float) $raw['discrimination'])), 2)
            : 1.35;

        $defaultGuess = match ($type) {
            'true_false' => $is2pl ? 0.0 : 0.5,
            'multi_select' => $is2pl ? 0.0 : 0.12,
            'numeric', 'short_answer', 'ordering', 'matching', 'essay' => 0.0,
            default => $is2pl ? 0.0 : 0.25,
        };

        $guessing = isset($raw['guessing']) && is_numeric($raw['guessing'])
            ? round(max(0.0, min(0.5, (float) $raw['guessing'])), 2)
            : $defaultGuess;

        $normalizedCorrect = Question::normalizeSelection($raw['correct_options'] ?? $raw['correct_option'] ?? ($type === 'multi_select' ? 'a,b' : 'a'));
        if ($normalizedCorrect === '') {
            $normalizedCorrect = $type === 'multi_select' ? 'a,b' : 'a';
        }

        $orderingItems = collect($raw['ordering_items'] ?? [])
            ->map(fn ($step): string => trim((string) $step))
            ->filter(fn (string $step): bool => $step !== '')
            ->values()
            ->all();
        if ($type === 'ordering' && count($orderingItems) < 2) {
            $orderingItems = ['Step 1', 'Step 2', 'Step 3'];
        }

        $matchingPairs = collect($raw['matching_pairs'] ?? [])
            ->map(fn ($pair): array => [
                'left' => trim((string) ($pair['left'] ?? '')),
                'right' => trim((string) ($pair['right'] ?? '')),
            ])
            ->filter(fn (array $pair): bool => $pair['left'] !== '' && $pair['right'] !== '')
            ->values()
            ->all();
        if ($type === 'matching' && count($matchingPairs) < 2) {
            $matchingPairs = [
                ['left' => 'Concept A', 'right' => 'Definition A'],
                ['left' => 'Concept B', 'right' => 'Definition B'],
            ];
        }

        return [
            'id' => 'draft-'.($idx + 1),
            'selected' => true,
            'question_type' => $type,
            'stem' => trim((string) ($raw['stem'] ?? 'Generated question #'.($idx + 1))),
            'option_a' => (string) ($raw['option_a'] ?? ($type === 'true_false' ? 'True' : 'Option A')),
            'option_b' => (string) ($raw['option_b'] ?? ($type === 'true_false' ? 'False' : 'Option B')),
            'option_c' => (string) ($raw['option_c'] ?? (in_array($type, ['mcq', 'multi_select'], true) ? 'Option C' : '')),
            'option_d' => (string) ($raw['option_d'] ?? (in_array($type, ['mcq', 'multi_select'], true) ? 'Option D' : '')),
            'correct_option' => $normalizedCorrect,
            'expected_number' => isset($raw['expected_number']) && is_numeric($raw['expected_number']) ? (float) $raw['expected_number'] : '',
            'numeric_tolerance' => isset($raw['numeric_tolerance']) && is_numeric($raw['numeric_tolerance']) ? (float) $raw['numeric_tolerance'] : 0.01,
            'numeric_unit' => (string) ($raw['numeric_unit'] ?? ''),
            'accepted_answers' => (string) ($raw['accepted_answers'] ?? ''),
            'case_sensitive' => (bool) ($raw['case_sensitive'] ?? false),
            'ordering_items' => $orderingItems,
            'matching_pairs' => $matchingPairs,
            'essay_rubric' => trim((string) ($raw['essay_rubric'] ?? ($type === 'essay' ? 'Evaluate conceptual accuracy, structured reasoning, and concrete examples.' : ''))),
            'essay_max_points' => isset($raw['essay_max_points']) && is_numeric($raw['essay_max_points'])
                ? round(max(1.0, min(100.0, (float) $raw['essay_max_points'])), 2)
                : 10,
            'essay_pass_threshold' => isset($raw['essay_pass_threshold']) && is_numeric($raw['essay_pass_threshold'])
                ? max(1, min(100, (int) $raw['essay_pass_threshold']))
                : 60,
            'essay_sample_answer' => trim((string) ($raw['essay_sample_answer'] ?? '')),
            'explanation' => trim((string) ($raw['explanation'] ?? '')),
            'difficulty' => $difficulty,
            'discrimination' => $discrimination,
            'guessing' => $is2pl ? 0.0 : $guessing,
        ];
    }

    /**
     * @return array<int, array{sentence: string, masked_sentence: string, term: string, number: float|null}>
     */
    private function extractKeyFacts(string $sourceText): array
    {
        $cleaned = preg_replace('/\s+/u', ' ', trim($sourceText)) ?? '';
        if ($cleaned === '') {
            return [];
        }

        $sentences = preg_split('/(?<=[.!?؟۔\n])\s+/u', $cleaned) ?: [];

        return collect($sentences)
            ->map(fn (string $s): string => trim($s))
            ->filter(fn (string $s): bool => mb_strlen($s) >= 24)
            ->take(20)
            ->map(function (string $sentence): array {
                preg_match('/(-?\d+(?:\.\d+)?)/', $sentence, $numMatch);
                $num = isset($numMatch[1]) ? (float) $numMatch[1] : null;
                $masked = $num !== null
                    ? (preg_replace('/-?\d+(?:\.\d+)?/', '____', $sentence, 1) ?? $sentence)
                    : $sentence;

                $words = preg_split('/\s+/u', preg_replace('/[^\p{L}\p{N}\s-]/u', '', $sentence) ?? '') ?: [];
                $term = collect($words)
                    ->filter(fn (string $w): bool => mb_strlen($w) >= 4)
                    ->take(3)
                    ->implode(' ');

                return [
                    'sentence' => $sentence,
                    'masked_sentence' => $masked,
                    'term' => $term !== '' ? $term : mb_substr($sentence, 0, 28),
                    'number' => $num,
                ];
            })
            ->values()
            ->all();
    }

    private function pickTargetDifficulty(int $index, int $total, string $profile): float
    {
        return match ($profile) {
            'easy' => round(-1.5 + ($index * 0.25), 2),
            'medium' => round(-0.3 + ($index * 0.18), 2),
            'hard' => round(0.8 + ($index * 0.28), 2),
            default => $total <= 1
                ? 0.0
                : round(-1.6 + (($index / max(1, $total - 1)) * 3.2), 2),
        };
    }

    private function detectLanguage(string $sample, string $requested): string
    {
        if (in_array($requested, ['en', 'ar'], true)) {
            return $requested;
        }

        return preg_match('/\p{Arabic}/u', $sample) === 1 ? 'ar' : 'en';
    }

    /**
     * Produce an AI-assisted grade suggestion for a student's essay submission
     * using Gemini when configured or a local rubric-overlap fallback.
     *
     * @return array{suggested_points: float, max_points: float, pass_threshold_percent: int, passed: bool, feedback: string, provider: string}
     */
    public function suggestEssayGrade(Question $question, string $studentAnswer, string $language = 'auto', ?User $actor = null): array
    {
        if ($actor !== null) {
            $this->enforceQuota($actor, 'essay_grading', 1, $question->exam_id);
        }

        $config = $question->answer_config ?? [];
        $maxPoints = $question->essayMaxPoints();
        $passThreshold = $question->essayPassThresholdPercent();
        $rubric = trim((string) ($config['rubric'] ?? ''));
        $sampleAnswer = trim((string) ($config['sample_answer'] ?? $question->explanation ?? ''));
        $resolvedLanguage = $this->detectLanguage("{$question->stem}\n{$rubric}\n{$studentAnswer}", $language);
        $isArabic = $resolvedLanguage === 'ar';
        $model = $this->resolveConfiguredModel();

        $geminiKey = (string) config('services.gemini.key', '');
        if ($geminiKey !== '') {
            $endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent";
            $langLabel = $isArabic ? 'Arabic' : 'English';

            $prompt = implode("\n", array_filter([
                "You are an expert academic grader evaluating a student essay response in {$langLabel}.",
                "Question Stem: {$question->stem}",
                $rubric !== '' ? "Grading Rubric:\n{$rubric}" : null,
                $sampleAnswer !== '' ? "Model / Reference Answer:\n{$sampleAnswer}" : null,
                "Maximum Points: {$maxPoints}",
                "Student Response:\n{$studentAnswer}",
                'Return ONLY a JSON object with keys:',
                "- suggested_points: number between 0 and {$maxPoints}",
                '- feedback: concise, constructive 2-3 sentence grading rationale addressing rubric criteria',
            ]));

            try {
                $response = Http::timeout(20)
                    ->withHeaders(['x-goog-api-key' => $geminiKey])
                    ->post($endpoint, [
                        'contents' => [['parts' => [['text' => $prompt]]]],
                        'generationConfig' => [
                            'responseMimeType' => 'application/json',
                            'temperature' => 0.2,
                        ],
                    ]);

                if ($response->successful()) {
                    $decoded = json_decode((string) data_get($response->json(), 'candidates.0.content.parts.0.text', ''), true);
                    if (is_array($decoded) && isset($decoded['suggested_points']) && is_numeric($decoded['suggested_points'])) {
                        $pts = round(max(0.0, min($maxPoints, (float) $decoded['suggested_points'])), 2);
                        $pct = ($pts / max(1.0, $maxPoints)) * 100.0;

                        $this->logUsage($actor, $question->exam_id, 'essay_grading', 'gemini', $model, 1, 1, 'success');

                        return [
                            'suggested_points' => $pts,
                            'max_points' => $maxPoints,
                            'pass_threshold_percent' => $passThreshold,
                            'passed' => $pct >= $passThreshold,
                            'feedback' => trim((string) ($decoded['feedback'] ?? '')),
                            'provider' => 'gemini',
                        ];
                    }
                }
            } catch (\Throwable $e) {
                report($e);
            }
        }

        // Local heuristic rubric & keyword-coverage scorer
        $studentClean = trim($studentAnswer);
        $words = preg_split('/\s+/u', $studentClean, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $wordCount = count($words);

        if ($wordCount === 0) {
            return [
                'suggested_points' => 0.0,
                'max_points' => $maxPoints,
                'pass_threshold_percent' => $passThreshold,
                'passed' => false,
                'feedback' => $isArabic
                    ? 'لم يتم تقديم محتوى كافٍ لتقييم الإجابة وفق معايير التصحيح.'
                    : 'No substantive response was provided against the grading rubric.',
                'provider' => 'local_rubric_evaluator',
            ];
        }

        $referenceText = mb_strtolower("{$question->stem} {$rubric} {$sampleAnswer}", 'UTF-8');
        $refTokens = collect(preg_split('/[^\p{L}\p{N}]+/u', $referenceText, -1, PREG_SPLIT_NO_EMPTY) ?: [])
            ->filter(fn (string $w): bool => mb_strlen($w) >= 4)
            ->unique()
            ->values();

        $studentLower = mb_strtolower($studentClean, 'UTF-8');
        $matched = $refTokens->filter(fn (string $token): bool => str_contains($studentLower, $token))->values();
        $coverageRatio = $refTokens->isNotEmpty()
            ? min(1.0, $matched->count() / max(4, min(14, $refTokens->count())))
            : 0.65;

        $depthScore = min(1.0, $wordCount / 55.0);
        $sentenceCount = max(1, count(preg_split('/[.!?؟\n]+/u', $studentClean, -1, PREG_SPLIT_NO_EMPTY) ?: []));
        $structureScore = min(1.0, $sentenceCount / 3.0);

        $composite = (0.55 * $coverageRatio) + (0.30 * $depthScore) + (0.15 * $structureScore);
        $suggestedPoints = round(max(0.0, min($maxPoints, round($composite * $maxPoints * 2) / 2)), 2);
        $pct = ($suggestedPoints / max(1.0, $maxPoints)) * 100.0;
        $passed = $pct >= $passThreshold;

        $coveragePct = (int) round($coverageRatio * 100);
        $feedback = $isArabic
            ? "تغطية المفاهيم المحورية تقدّر بنحو {$coveragePct}% ضمن {$wordCount} كلمة. ".($passed
                ? 'الإجابة تتناول العناصر الأساسية للمعيار؛ يُنصح بمراجعة الأمثلة التفصيلية قبل الاعتماد النهائي.'
                : 'الإجابة مختصرة أو تفتقر لبعض المصطلحات الأساسية المذكورة في نموذج التصحيح؛ يُفضّل التحقق من العمق التحليلي.')
            : "Estimated key-concept coverage is ~{$coveragePct}% across {$wordCount} words. ".($passed
                ? 'The submission addresses core rubric elements; verify analytical depth and edge-case examples before finalizing.'
                : 'The response appears brief or misses several core rubric terms; review for completeness and conceptual accuracy.');

        $this->logUsage($actor, $question->exam_id, 'essay_grading', 'local_rubric_evaluator', $model, 1, 1, $geminiKey !== '' ? 'fallback' : 'success', null, 0);

        return [
            'suggested_points' => $suggestedPoints,
            'max_points' => $maxPoints,
            'pass_threshold_percent' => $passThreshold,
            'passed' => $passed,
            'feedback' => $feedback,
            'provider' => 'local_rubric_evaluator',
        ];
    }

    /**
     * Generate a personalized AI psychometric performance summary and study plan
     * for a completed exam attempt.
     *
     * @return array{headline: string, summary: string, strengths: array<int, string>, focus_areas: array<int, string>, recommendations: array<int, string>, provider: string}
     */
    public function generateAttemptStudySummary(ExamAttempt $attempt, AdaptiveEngineService $engine, string $locale = 'en', ?User $actor = null): array
    {
        if ($actor !== null) {
            $this->enforceQuota($actor, 'study_summary', 1, $attempt->exam_id);
        }

        $attempt->loadMissing(['exam.topic', 'answers.question.topic']);
        $exam = $attempt->exam;
        $isArabic = $locale === 'ar';

        $answers = $attempt->answers->filter(fn ($a): bool => ! $a->isPendingGrading())->values();
        $totalGraded = $answers->count();
        $correct = $answers->where('is_correct', true)->count();
        $accuracy = $totalGraded > 0 ? round(($correct / $totalGraded) * 100, 1) : 0.0;
        $avgSeconds = $totalGraded > 0 ? (int) round((float) $answers->avg('response_time_seconds')) : 0;
        $theta = round((float) $attempt->current_theta, 2);
        $band = $engine->proficiencyBand($theta);

        $topicStats = $answers
            ->groupBy(fn ($a): string => (string) ($a->question?->topic?->name ?? $exam?->topic?->name ?? 'General'))
            ->map(function ($group, string $name): array {
                $tTotal = $group->count();
                $tCorrect = $group->where('is_correct', true)->count();

                return [
                    'topic' => $name,
                    'total' => $tTotal,
                    'correct' => $tCorrect,
                    'accuracy' => $tTotal > 0 ? round(($tCorrect / $tTotal) * 100, 1) : 0.0,
                ];
            })
            ->sortByDesc('accuracy')
            ->values();

        $strongTopics = $topicStats->filter(fn (array $t): bool => $t['accuracy'] >= 70)->pluck('topic')->take(3)->values()->all();
        $weakTopics = $topicStats->filter(fn (array $t): bool => $t['accuracy'] < 70)->sortBy('accuracy')->pluck('topic')->take(3)->values()->all();

        $missedStems = $answers
            ->where('is_correct', false)
            ->take(4)
            ->map(fn ($a): string => mb_substr((string) ($a->question?->stem ?? ''), 0, 110))
            ->values()
            ->all();

        $model = $this->resolveConfiguredModel();
        $geminiKey = (string) config('services.gemini.key', '');
        if ($geminiKey !== '') {
            $endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent";
            $langLabel = $isArabic ? 'Arabic' : 'English';

            $prompt = implode("\n", [
                "You are an encouraging adaptive learning coach writing a concise post-exam diagnostic study plan in {$langLabel}.",
                'Exam: '.($exam?->title ?? 'Adaptive Exam'),
                "Final Score: {$attempt->final_score}% | Theta: {$theta} | Band: {$band} | Passed: ".($attempt->passed ? 'Yes' : 'No'),
                "Accuracy: {$correct}/{$totalGraded} ({$accuracy}%) | Avg Response Time: {$avgSeconds}s",
                'Topic Breakdown: '.json_encode($topicStats->all(), JSON_UNESCAPED_UNICODE),
                'Sample Missed Questions: '.json_encode($missedStems, JSON_UNESCAPED_UNICODE),
                'Return ONLY a JSON object with keys:',
                '- headline: 1 short motivational diagnostic sentence',
                '- summary: 2-3 sentence psychometric analysis of strengths and gaps',
                '- strengths: array of 2-3 short bullet strings',
                '- focus_areas: array of 2-3 short bullet strings',
                '- recommendations: array of 3 actionable study steps',
            ]);

            try {
                $response = Http::timeout(20)
                    ->withHeaders(['x-goog-api-key' => $geminiKey])
                    ->post($endpoint, [
                        'contents' => [['parts' => [['text' => $prompt]]]],
                        'generationConfig' => [
                            'responseMimeType' => 'application/json',
                            'temperature' => 0.35,
                        ],
                    ]);

                if ($response->successful()) {
                    $decoded = json_decode((string) data_get($response->json(), 'candidates.0.content.parts.0.text', ''), true);
                    if (is_array($decoded) && ! empty($decoded['summary'])) {
                        $this->logUsage($actor, $exam?->id, 'study_summary', 'gemini', $model, 1, 1, 'success');

                        return [
                            'headline' => trim((string) ($decoded['headline'] ?? '')),
                            'summary' => trim((string) $decoded['summary']),
                            'strengths' => array_values(array_filter(array_map('strval', is_array($decoded['strengths'] ?? null) ? $decoded['strengths'] : []))),
                            'focus_areas' => array_values(array_filter(array_map('strval', is_array($decoded['focus_areas'] ?? null) ? $decoded['focus_areas'] : []))),
                            'recommendations' => array_values(array_filter(array_map('strval', is_array($decoded['recommendations'] ?? null) ? $decoded['recommendations'] : []))),
                            'provider' => 'gemini',
                        ];
                    }
                }
            } catch (\Throwable $e) {
                report($e);
            }
        }

        // Rich local psychometric coaching fallback
        $passed = (bool) $attempt->passed;
        $examTitle = $exam?->title ?? ($isArabic ? 'الاختبار التكيفي' : 'Adaptive Exam');

        if ($isArabic) {
            $headline = $passed
                ? "أداء قوي في «{$examTitle}» بمستوى {$band} (θ = {$theta})"
                : "خطة تحسين مخصصة لاختبار «{$examTitle}» لرفع القدرة من θ = {$theta}";

            $summary = "أجبت بشكل صحيح على {$correct} من {$totalGraded} سؤالاً ({$accuracy}%) بمتوسط زمني {$avgSeconds} ثانية لكل سؤال. "
                .($passed
                    ? 'تجاوزت عتبة النجاح التكيفية بنجاح مع ثبات واضح في التقدير الإحصائي لقدرتك.'
                    : 'تحتاج إلى تعزيز إتقانك في الأسئلة المتوسطة والمتقدمة لتجاوز عتبة النجاح في المحاولة القادمة.');

            $strengths = [];
            foreach ($strongTopics as $topic) {
                $strengths[] = "إتقان ملحوظ في محور {$topic}";
            }
            if ($avgSeconds > 0 && $avgSeconds <= 40) {
                $strengths[] = "وتيرة حل متزنة ({$avgSeconds} ثانية/سؤال)";
            }
            if ($strengths === []) {
                $strengths[] = 'إتمام المسار التكيفي والوصول لتقدير دقيق لمستوى القدرة الحالي';
            }

            $focusAreas = [];
            foreach ($weakTopics as $topic) {
                $focusAreas[] = "مراجعة المفاهيم الأساسية والتطبيقية في محور {$topic}";
            }
            if ($attempt->hasPendingGrading()) {
                $focusAreas[] = 'بعض الإجابات المقالية ما زالت بانتظار تصحيح المعلم وقد تُحسّن درجتك النهائية';
            }
            if ($focusAreas === []) {
                $focusAreas[] = 'الأسئلة ذات الصعوبة العالية (Expert) لترسيخ التميّز الكامل';
            }

            $recommendations = [
                'افتح بنك الأخطاء في مركز الطالب لمراجعة تفسيرات الأسئلة التي لم تُوفق بها.',
                $exam?->practice_enabled
                    ? 'جرّب جلسة تدريب حُر (Practice Mode) مع التلميحات الذكية للتركيز على المحاور الأضعف.'
                    : 'أعد مراجعة المفاهيم ذات الصعوبة المرتبطة بمستوى قدرتك الحالي قبل المحاولة الرسمية القادمة.',
                $weakTopics !== []
                    ? 'خصّص 20 دقيقة للمراجعة المركزة على: '.implode('، ', $weakTopics).'.'
                    : 'حافظ على مستواك عبر تحدّي نفسك بأسئلة ذات معامل صعوبة b > +1.0.',
            ];
        } else {
            $headline = $passed
                ? "Strong {$band} performance on \"{$examTitle}\" (θ = {$theta})"
                : "Targeted recovery plan for \"{$examTitle}\" from θ = {$theta}";

            $summary = "You answered {$correct} of {$totalGraded} graded items correctly ({$accuracy}%) at an average pace of {$avgSeconds}s per item. "
                .($passed
                    ? 'You cleared the adaptive mastery threshold with reliable ability precision.'
                    : 'Focused review on lower-accuracy topics and higher-discrimination items will push your ability estimate past the threshold.');

            $strengths = [];
            foreach ($strongTopics as $topic) {
                $strengths[] = "High accuracy demonstrated in {$topic}";
            }
            if ($avgSeconds > 0 && $avgSeconds <= 40) {
                $strengths[] = "Efficient response pacing ({$avgSeconds}s average per question)";
            }
            if ($strengths === []) {
                $strengths[] = 'Completed the adaptive diagnostic sequence with clear ability telemetry';
            }

            $focusAreas = [];
            foreach ($weakTopics as $topic) {
                $focusAreas[] = "Reinforce conceptual fundamentals and edge cases in {$topic}";
            }
            if ($attempt->hasPendingGrading()) {
                $focusAreas[] = 'Essay responses are pending instructor grading and may raise your final score';
            }
            if ($focusAreas === []) {
                $focusAreas[] = 'Stretch into Expert-tier items (b > +1.25) to consolidate full mastery';
            }

            $recommendations = [
                'Open your Student Hub Mistake Bank to review step-by-step explanations for missed items.',
                $exam?->practice_enabled
                    ? 'Run a Practice Mode drill with hints enabled to adaptively target your weaker sub-topics.'
                    : 'Revisit worked examples around your current ability band before attempting an official retake.',
                $weakTopics !== []
                    ? 'Prioritize 20 minutes of focused practice on: '.implode(', ', $weakTopics).'.'
                    : 'Maintain momentum by practicing advanced multi-concept problems.',
            ];
        }

        $this->logUsage($actor, $exam?->id, 'study_summary', 'local_psychometric_coach', $model, 1, 1, $geminiKey !== '' ? 'fallback' : 'success', null, 0);

        return [
            'headline' => $headline,
            'summary' => $summary,
            'strengths' => $strengths,
            'focus_areas' => $focusAreas,
            'recommendations' => $recommendations,
            'provider' => 'local_psychometric_coach',
        ];
    }

    /**
     * Translate an entire exam (title, description, stems, options, explanations, hints, rubrics)
     * between English and Arabic while preserving LaTeX formulas and IRT parameters.
     *
     * @return array{
     *   provider: string,
     *   target_language: string,
     *   exam: array{title: string, description: string},
     *   questions: array<int, array<string, mixed>>
     * }
     */
    public function translateExam(Exam $exam, string $targetLanguage, ?User $actor = null): array
    {
        $lang = $targetLanguage === 'ar' ? 'ar' : 'en';
        $questions = $exam->relationLoaded('questions')
            ? $exam->questions
            : $exam->questions()->orderBy('id')->get();

        if ($actor !== null) {
            $this->enforceQuota($actor, 'exam_translation', max(1, $questions->count()), $exam->id);
        }

        $sourceItems = $questions->map(fn (Question $q): array => [
            'id' => $q->id,
            'question_type' => $q->question_type ?? 'mcq',
            'stem' => $q->stem,
            'options' => $q->options ?? [],
            'answer_config' => $q->answer_config,
            'explanation' => $q->explanation,
            'hint' => $q->hint,
        ])->values()->all();

        $model = $this->resolveConfiguredModel();
        $geminiKey = (string) config('services.gemini.key', '');

        if ($geminiKey !== '') {
            $endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent";
            $langLabel = $lang === 'ar' ? 'Arabic' : 'English';

            $payloadJson = json_encode([
                'exam' => [
                    'title' => $exam->title,
                    'description' => $exam->description,
                ],
                'questions' => $sourceItems,
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

            $prompt = implode("\n", [
                "You are an expert bilingual academic translator. Translate the following adaptive exam into {$langLabel}.",
                'CRITICAL RULES:',
                '- Preserve all IDs (`id`, `options[].id`, `answer_config.pairs[].id`, `answer_config.pairs[].right_id`) EXACTLY.',
                '- Preserve all LaTeX formulas (`$...$`), numbers, code identifiers, and technical symbols unchanged.',
                '- Translate `exam.title`, `exam.description`, each question `stem`, `options[].text`, `explanation`, `hint`, `answer_config.accepted_answers[]`, `answer_config.pairs[].left`, `answer_config.pairs[].right`, `answer_config.rubric`, and `answer_config.sample_answer`.',
                '- Return ONLY valid JSON matching the exact input structure (`exam` object and `questions` array).',
                '',
                $payloadJson ?: '{}',
            ]);

            try {
                $response = Http::timeout(35)
                    ->withHeaders(['x-goog-api-key' => $geminiKey])
                    ->post($endpoint, [
                        'contents' => [['parts' => [['text' => $prompt]]]],
                        'generationConfig' => [
                            'responseMimeType' => 'application/json',
                            'temperature' => 0.2,
                        ],
                    ]);

                if ($response->successful()) {
                    $decoded = json_decode((string) data_get($response->json(), 'candidates.0.content.parts.0.text', ''), true);
                    if (is_array($decoded) && isset($decoded['exam']) && is_array($decoded['questions'] ?? null)) {
                        $this->logUsage(
                            $actor,
                            $exam->id,
                            'exam_translation',
                            'gemini',
                            $model,
                            max(1, $questions->count()),
                            count($decoded['questions']),
                            'success'
                        );

                        return [
                            'provider' => 'gemini',
                            'target_language' => $lang,
                            'exam' => [
                                'title' => trim((string) ($decoded['exam']['title'] ?? $exam->title)),
                                'description' => trim((string) ($decoded['exam']['description'] ?? $exam->description)),
                            ],
                            'questions' => $this->mergeTranslatedQuestions($questions, $decoded['questions']),
                        ];
                    }
                }
            } catch (\Throwable $e) {
                report($e);
            }
        }

        // Local bilingual translation fallback preserving all options, LaTeX, and IRT parameters
        $translatedQuestions = $questions->map(function (Question $q) use ($lang): array {
            $options = collect($q->options ?? [])->map(fn (array $opt): array => [
                'id' => (string) ($opt['id'] ?? ''),
                'text' => $this->localTranslatePhrase((string) ($opt['text'] ?? ''), $lang),
            ])->values()->all();

            $config = $q->answer_config;
            if (is_array($config)) {
                if (isset($config['pairs']) && is_array($config['pairs'])) {
                    $config['pairs'] = collect($config['pairs'])->map(fn (array $pair): array => [
                        ...$pair,
                        'left' => $this->localTranslatePhrase((string) ($pair['left'] ?? ''), $lang),
                        'right' => $this->localTranslatePhrase((string) ($pair['right'] ?? ''), $lang),
                    ])->all();
                }
                if (! empty($config['rubric'])) {
                    $config['rubric'] = $this->localTranslatePhrase((string) $config['rubric'], $lang);
                }
                if (! empty($config['sample_answer'])) {
                    $config['sample_answer'] = $this->localTranslatePhrase((string) $config['sample_answer'], $lang);
                }
            }

            return [
                'id' => $q->id,
                'stem' => $this->localTranslateStem((string) $q->stem, $lang),
                'options' => $options,
                'answer_config' => $config,
                'explanation' => $q->explanation !== null && $q->explanation !== ''
                    ? $this->localTranslateExplanation((string) $q->explanation, $lang)
                    : null,
                'hint' => $q->hint !== null && $q->hint !== ''
                    ? $this->localTranslateHint((string) $q->hint, $lang)
                    : null,
            ];
        })->values()->all();

        $titlePrefix = $lang === 'ar' ? '[نسخة عربية] ' : '[EN] ';
        $translatedTitle = str_starts_with((string) $exam->title, $titlePrefix)
            ? (string) $exam->title
            : $titlePrefix.$exam->title;

        $translatedDesc = $exam->description
            ? ($lang === 'ar'
                ? "اختبار تكيفي مترجم للعربية: {$exam->description}"
                : "Translated adaptive assessment: {$exam->description}")
            : '';

        $this->logUsage(
            $actor,
            $exam->id,
            'exam_translation',
            'local_translator',
            $model,
            max(1, $questions->count()),
            count($translatedQuestions),
            $geminiKey !== '' ? 'fallback' : 'success',
            null,
            0
        );

        return [
            'provider' => 'local_translator',
            'target_language' => $lang,
            'exam' => [
                'title' => $translatedTitle,
                'description' => $translatedDesc,
            ],
            'questions' => $translatedQuestions,
        ];
    }

    /**
     * AI Item Quality Doctor: analyze a flagged or low-performing question and propose
     * an improved stem, rewritten distractors, explanation, and hint.
     *
     * @param  array<int, array<string, mixed>>  $distractors
     * @return array{
     *   provider: string,
     *   diagnosis_summary: string,
     *   improved_stem: string,
     *   improved_options: array<int, array{id: string, text: string}>,
     *   improved_explanation: string,
     *   improved_hint: string
     * }
     */
    public function diagnoseAndFixQuestion(
        Question $question,
        ?float $empiricalP = null,
        ?float $pointBiserial = null,
        array $distractors = [],
        string $locale = 'en',
        ?User $actor = null
    ): array {
        if ($actor !== null) {
            $this->enforceQuota($actor, 'item_doctor', 1, $question->exam_id);
        }

        $detected = $this->detectLanguage("{$question->stem} {$question->explanation}", $locale);
        $isArabic = $detected === 'ar';
        $model = $this->resolveConfiguredModel();
        $geminiKey = (string) config('services.gemini.key', '');

        if ($geminiKey !== '') {
            $endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent";
            $langLabel = $isArabic ? 'Arabic' : 'English';

            $prompt = implode("\n", [
                "You are a senior psychometric item quality doctor improving an exam question in {$langLabel}.",
                'Question Type: '.($question->question_type ?? 'mcq'),
                "Current Stem: {$question->stem}",
                'Current Options: '.json_encode($question->options ?? [], JSON_UNESCAPED_UNICODE),
                "Correct Option ID(s): {$question->correct_option}",
                'Current Explanation: '.($question->explanation ?? 'None'),
                'Current Hint: '.($question->hint ?? 'None'),
                'Psychometrics: b='.$question->difficulty.', a='.$question->discrimination.', empirical_p='.($empiricalP ?? 'N/A').'%, point_biserial='.($pointBiserial ?? 'N/A'),
                'Distractor Telemetry: '.json_encode($distractors, JSON_UNESCAPED_UNICODE),
                'Return ONLY a JSON object with:',
                '- diagnosis_summary: 1-2 sentences diagnosing psychometric/distractor weaknesses',
                '- improved_stem: clearer, unambiguous question stem',
                '- improved_options: array of {id, text} keeping the SAME IDs and keeping the correct option accurate while rewriting weak/non-functioning distractors to be plausible',
                '- improved_explanation: crisp rationale explaining why the correct answer holds and why distractors fail',
                '- improved_hint: subtle conceptual hint without giving away the answer',
            ]);

            try {
                $response = Http::timeout(25)
                    ->withHeaders(['x-goog-api-key' => $geminiKey])
                    ->post($endpoint, [
                        'contents' => [['parts' => [['text' => $prompt]]]],
                        'generationConfig' => [
                            'responseMimeType' => 'application/json',
                            'temperature' => 0.3,
                        ],
                    ]);

                if ($response->successful()) {
                    $decoded = json_decode((string) data_get($response->json(), 'candidates.0.content.parts.0.text', ''), true);
                    if (is_array($decoded) && ! empty($decoded['improved_stem'])) {
                        $this->logUsage($actor, $question->exam_id, 'item_doctor', 'gemini', $model, 1, 1, 'success');

                        $opts = collect($question->options ?? [])->map(function (array $orig) use ($decoded): array {
                            $id = (string) ($orig['id'] ?? '');
                            $replacement = collect($decoded['improved_options'] ?? [])
                                ->firstWhere('id', $id);

                            return [
                                'id' => $id,
                                'text' => trim((string) ($replacement['text'] ?? $orig['text'] ?? '')),
                            ];
                        })->values()->all();

                        return [
                            'provider' => 'gemini',
                            'diagnosis_summary' => trim((string) ($decoded['diagnosis_summary'] ?? '')),
                            'improved_stem' => trim((string) $decoded['improved_stem']),
                            'improved_options' => $opts,
                            'improved_explanation' => trim((string) ($decoded['improved_explanation'] ?? $question->explanation ?? '')),
                            'improved_hint' => trim((string) ($decoded['improved_hint'] ?? $question->hint ?? '')),
                        ];
                    }
                }
            } catch (\Throwable $e) {
                report($e);
            }
        }

        // Intelligent local psychometric analyzer fallback
        $nonFunctioningIds = collect($distractors)
            ->filter(fn (array $d): bool => ! empty($d['non_functioning']) && empty($d['is_correct']))
            ->pluck('id')
            ->all();

        $issues = [];
        if ($nonFunctioningIds !== []) {
            $joined = implode(', ', array_map('strtoupper', $nonFunctioningIds));
            $issues[] = $isArabic
                ? "المشتّتات ({$joined}) اختيرت بنسبة أقل من 5% مما يضعف القدرة التمييزية."
                : "Distractor(s) ({$joined}) attracted <5% of responses, lowering item discrimination.";
        }
        if ($pointBiserial !== null && $pointBiserial < 0.2) {
            $issues[] = $isArabic
                ? "معامل الارتباط الثنائي النقطي منخفض (r_pb = {$pointBiserial}) مما يشير لصياغة غامضة أو مفتاح غير مميّز."
                : "Low point-biserial correlation (r_pb = {$pointBiserial}) indicates stem ambiguity or weak distractor plausibility.";
        }
        if ($empiricalP !== null) {
            $issues[] = $isArabic
                ? "نسبة الإجابة الصحيحة التجريبية {$empiricalP}% مقابل الصعوبة المعايرة b = {$question->difficulty}."
                : "Empirical pass rate is {$empiricalP}% relative to calibrated difficulty b = {$question->difficulty}.";
        }
        if ($issues === []) {
            $issues[] = $isArabic
                ? 'تم فحص الصياغة والمشتّتات واقتراح تحسين للوضوح والتفسير والتلميح.'
                : 'Reviewed stem clarity, distractor plausibility, explanation depth, and learner hint.';
        }

        $correctKeys = array_filter(explode(',', Question::normalizeSelection((string) $question->correct_option)));
        $improvedOptions = collect($question->options ?? [])->map(function (array $opt) use ($nonFunctioningIds, $correctKeys, $isArabic): array {
            $id = (string) ($opt['id'] ?? '');
            $text = trim((string) ($opt['text'] ?? ''));

            if (! in_array($id, $correctKeys, true) && in_array($id, $nonFunctioningIds, true) && ($questionType = true)) {
                $text = $isArabic
                    ? "{$text} (شرط جزئي بدون تحقق كامل من القيود)"
                    : "{$text} (satisfies partial condition only, omitting core constraint)";
            }

            return [
                'id' => $id,
                'text' => $text,
            ];
        })->values()->all();

        $improvedStem = trim((string) $question->stem);
        if (! str_ends_with($improvedStem, '?') && ! str_ends_with($improvedStem, '؟') && ! str_ends_with($improvedStem, ':')) {
            $improvedStem .= $isArabic ? '؟' : '?';
        }

        $improvedExplanation = trim((string) ($question->explanation ?? ''));
        if ($improvedExplanation === '') {
            $improvedExplanation = $isArabic
                ? 'الإجابة الصحيحة تستوفي جميع الشروط الأساسية في السؤال، بينما تغفل البدائل الأخرى قيداً محورياً.'
                : 'The correct option satisfies all stated constraints, whereas each distractor omits a necessary condition.';
        }

        $improvedHint = trim((string) ($question->hint ?? ''));
        if ($improvedHint === '') {
            $improvedHint = $isArabic
                ? 'تحقق من الشروط الحدية واستبعد الخيارات التي تخلّ بالقاعدة الأساسية.'
                : 'Check boundary constraints first and eliminate choices that violate the core invariant.';
        }

        $this->logUsage($actor, $question->exam_id, 'item_doctor', 'local_item_doctor', $model, 1, 1, $geminiKey !== '' ? 'fallback' : 'success', null, 0);

        return [
            'provider' => 'local_item_doctor',
            'diagnosis_summary' => implode(' ', $issues),
            'improved_stem' => $improvedStem,
            'improved_options' => $improvedOptions,
            'improved_explanation' => $improvedExplanation,
            'improved_hint' => $improvedHint,
        ];
    }

    /**
     * @param  Collection<int, Question>  $originals
     * @param  array<int, array<string, mixed>>  $translatedList
     * @return array<int, array<string, mixed>>
     */
    private function mergeTranslatedQuestions($originals, array $translatedList): array
    {
        $byId = collect($translatedList)->keyBy('id');

        return $originals->values()->map(function (Question $orig, int $idx) use ($byId, $translatedList): array {
            $t = $byId->get($orig->id) ?? ($translatedList[$idx] ?? []);

            $translatedOpts = collect($orig->options ?? [])->map(function (array $opt, int $oIdx) use ($t): array {
                $tOpts = is_array($t['options'] ?? null) ? $t['options'] : [];
                $match = collect($tOpts)->firstWhere('id', $opt['id'] ?? '') ?? ($tOpts[$oIdx] ?? []);

                return [
                    'id' => (string) ($opt['id'] ?? ''),
                    'text' => trim((string) ($match['text'] ?? $opt['text'] ?? '')),
                ];
            })->values()->all();

            return [
                'id' => $orig->id,
                'stem' => trim((string) ($t['stem'] ?? $orig->stem)),
                'options' => $translatedOpts,
                'answer_config' => is_array($t['answer_config'] ?? null) ? $t['answer_config'] : $orig->answer_config,
                'explanation' => array_key_exists('explanation', $t) ? $t['explanation'] : $orig->explanation,
                'hint' => array_key_exists('hint', $t) ? $t['hint'] : $orig->hint,
            ];
        })->all();
    }

    private function localTranslatePhrase(string $text, string $lang): string
    {
        $clean = trim($text);
        if ($clean === '') {
            return '';
        }

        $lower = mb_strtolower($clean, 'UTF-8');
        if ($lang === 'ar') {
            return match ($lower) {
                'true' => 'صحيح',
                'false' => 'خطأ',
                default => $clean,
            };
        }

        return match ($clean) {
            'صحيح', 'صح' => 'True',
            'خطأ' => 'False',
            default => $clean,
        };
    }

    private function localTranslateStem(string $stem, string $lang): string
    {
        $clean = trim($stem);
        if ($lang === 'ar') {
            return preg_match('/\p{Arabic}/u', $clean) === 1
                ? $clean
                : "أجب عن السؤال التالي: {$clean}";
        }

        return preg_match('/\p{Arabic}/u', $clean) === 1
            ? "Answer the following question: {$clean}"
            : $clean;
    }

    private function localTranslateExplanation(string $explanation, string $lang): string
    {
        $clean = trim($explanation);
        if ($lang === 'ar') {
            return preg_match('/\p{Arabic}/u', $clean) === 1 ? $clean : "التفسير: {$clean}";
        }

        return preg_match('/\p{Arabic}/u', $clean) === 1 ? "Explanation: {$clean}" : $clean;
    }

    private function localTranslateHint(string $hint, string $lang): string
    {
        $clean = trim($hint);
        if ($lang === 'ar') {
            return preg_match('/\p{Arabic}/u', $clean) === 1 ? $clean : "تلميح: {$clean}";
        }

        return preg_match('/\p{Arabic}/u', $clean) === 1 ? "Hint: {$clean}" : $clean;
    }

    /**
     * Generate a Socratic step-by-step coaching explanation for a missed question.
     *
     * @return array<string, mixed>
     */
    public function generateSocraticMistakeTutor(
        Question $question,
        ?string $studentChoice = null,
        string $locale = 'en',
        ?User $actor = null
    ): array {
        if ($actor !== null) {
            $this->enforceQuota($actor, 'socratic_tutor', 1, $question->exam_id);
        }

        $isArabic = $locale === 'ar';
        $model = $this->resolveConfiguredModel();
        $geminiKey = (string) config('services.gemini.key');
        $question->loadMissing('topic:id,name');

        if ($geminiKey !== '') {
            $system = $isArabic
                ? 'أنت معلّم سقراطي خبير في الشرح خطوة بخطوة. حافظ على أي صيغ رياضية بين $...$ كما هي. أعد JSON فقط بالشكل {"core_concept":"...","misconception_analysis":"...","steps":["...","...","..."],"takeaway":"..."}.'
                : 'You are an expert Socratic tutor. Preserve any LaTeX math $...$ verbatim. Return strictly JSON: {"core_concept":"...","misconception_analysis":"...","steps":["...","...","..."],"takeaway":"..."}.';

            $optionsText = collect($question->options ?? [])
                ->map(fn (array $o): string => strtoupper((string) ($o['id'] ?? '')).': '.(string) ($o['text'] ?? ''))
                ->implode(' | ');

            $prompt = "Topic: {$question->topic?->name}\n"
                ."Question: {$question->stem}\n"
                ."Options: {$optionsText}\n"
                .'Student choice: '.($studentChoice ?: 'none')."\n"
                ."Correct answer: {$question->formatCorrectDisplay()}\n"
                ."Instructor explanation: {$question->explanation}\n"
                ."Hint: {$question->hint}\n"
                .($isArabic ? 'اشرح بالعربية خطوة بخطوة لماذا وقع الخطأ وكيف يصل الطالب للإجابة الصحيحة.' : 'Coach the student step by step on why their choice missed the constraint and how to solve it reliably.');

            try {
                $response = Http::timeout(25)
                    ->withQueryParameters(['key' => $geminiKey])
                    ->post("https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent", [
                        'systemInstruction' => ['parts' => [['text' => $system]]],
                        'contents' => [['role' => 'user', 'parts' => [['text' => $prompt]]]],
                        'generationConfig' => [
                            'responseMimeType' => 'application/json',
                            'temperature' => 0.35,
                        ],
                    ]);

                if ($response->successful()) {
                    $decoded = json_decode((string) data_get($response->json(), 'candidates.0.content.parts.0.text', ''), true);
                    if (is_array($decoded) && ! empty($decoded['steps'])) {
                        $this->logUsage($actor, $question->exam_id, 'socratic_tutor', 'gemini', $model, 1, 1, 'success');

                        $steps = array_values(array_filter(array_map('strval', (array) $decoded['steps'])));
                        $core = trim((string) ($decoded['core_concept'] ?? ''));
                        $misc = trim((string) ($decoded['misconception_analysis'] ?? ''));
                        $takeaway = trim((string) ($decoded['takeaway'] ?? ''));

                        $formatted = trim(
                            ($core !== '' ? ($isArabic ? "المفهوم الأساسي: {$core}\n\n" : "Core Concept: {$core}\n\n") : '')
                            .($misc !== '' ? "{$misc}\n\n" : '')
                            .implode("\n", array_map(fn (string $s, int $i): string => ($i + 1).". {$s}", $steps, array_keys($steps)))
                            .($takeaway !== '' ? "\n\n".($isArabic ? "الخلاصة: {$takeaway}" : "Takeaway: {$takeaway}") : '')
                        );

                        return [
                            'provider' => 'gemini',
                            'core_concept' => $core,
                            'misconception_analysis' => $misc,
                            'steps' => $steps,
                            'takeaway' => $takeaway,
                            'formatted_summary' => $formatted,
                        ];
                    }
                }
            } catch (\Throwable $e) {
                report($e);
            }
        }

        // Intelligent local Socratic coaching fallback
        $topicLabel = $question->topic?->name ?? ($isArabic ? 'المفهوم الأساسي' : 'Core Principle');
        $correctDisplay = $question->formatCorrectDisplay();
        $hintText = trim((string) ($question->hint ?? ''));
        $explText = trim((string) ($question->explanation ?? ''));

        $coreConcept = $isArabic
            ? "القاعدة المحورية في {$topicLabel} (مستوى الصعوبة b = {$question->difficulty})"
            : "Core {$topicLabel} invariant (calibrated difficulty b = {$question->difficulty})";

        $misconception = $studentChoice
            ? ($isArabic
                ? "الخيار ({$studentChoice}) يقع في فخ إغفال أحد الشروط الحدية في نص السؤال."
                : "Selecting ({$studentChoice}) typically happens when a boundary condition in the stem is overlooked.")
            : ($isArabic
                ? 'ركّز على فصل المعطيات المؤكدة عن الشروط الإلزامية قبل اختيار الإجابة.'
                : 'Separate given constraints from distracting surface details before committing to an option.');

        $steps = $isArabic
            ? [
                "حدّد المطلوب بدقة في: {$topicLabel}.",
                $hintText !== '' ? "استرشد بالتلميح: {$hintText}" : 'اختبر كل بديل بمطابقته مع الشرط الأساسي واستبعد الخيارات الجزئية.',
                $explText !== '' ? "التحقق النهائي ({$correctDisplay}): {$explText}" : "تصل للنتيجة الصحيحة ({$correctDisplay}) بعد التحقق من جميع القيود.",
            ]
            : [
                "Pinpoint the exact constraint requested under {$topicLabel}.",
                $hintText !== '' ? "Apply key hint: {$hintText}" : 'Test each choice against edge cases and eliminate distractors that hold only partially.',
                $explText !== '' ? "Confirm ({$correctDisplay}): {$explText}" : "Verify that ({$correctDisplay}) satisfies every stated condition.",
            ];

        $takeaway = $isArabic
            ? "راجع الأسئلة القريبة في {$topicLabel} وأعد المحاولة بعد 24 ساعة لترسيخ الإتقان."
            : "Drill 2–3 similar {$topicLabel} items and revisit via spaced repetition tomorrow.";

        $formatted = ($isArabic ? "المفهوم الأساسي: {$coreConcept}\n\n" : "Core Concept: {$coreConcept}\n\n")
            ."{$misconception}\n\n"
            .implode("\n", array_map(fn (string $s, int $i): string => ($i + 1).". {$s}", $steps, array_keys($steps)))
            ."\n\n".($isArabic ? "الخلاصة: {$takeaway}" : "Takeaway: {$takeaway}");

        $this->logUsage($actor, $question->exam_id, 'socratic_tutor', 'local_socratic_tutor', $model, 1, 1, $geminiKey !== '' ? 'fallback' : 'success', null, 0);

        return [
            'provider' => 'local_socratic_tutor',
            'core_concept' => $coreConcept,
            'misconception_analysis' => $misconception,
            'steps' => $steps,
            'takeaway' => $takeaway,
            'formatted_summary' => $formatted,
        ];
    }

    /**
     * Generate a personalized week-by-week study roadmap for a student's Study Goal.
     *
     * @param  array<int, array<string, mixed>>  $topicMastery
     * @return array<string, mixed>
     */
    public function generateStudentStudyRoadmap(
        StudentStudyGoal $goal,
        User $student,
        array $topicMastery,
        int $pendingMistakesCount,
        string $locale = 'en',
        ?float $currentTheta = null
    ): array {
        $this->enforceQuota($student, 'study_roadmap', 1, null);

        $isArabic = $locale === 'ar';
        $model = $this->resolveConfiguredModel();
        $geminiKey = (string) config('services.gemini.key');
        $goal->loadMissing('topic:id,name');

        $baselineTheta = $currentTheta ?? 0.0;
        $deltaNeeded = round((float) $goal->target_theta - $baselineTheta, 2);

        $weakTopics = collect($topicMastery)
            ->sortBy('accuracy')
            ->take(3)
            ->values();

        if ($geminiKey !== '') {
            $system = $isArabic
                ? 'أنت مستشار تعلم تكيفي. أنشئ خطة دراسية عملية بصيغة JSON فقط: {"summary":"...","readiness_note":"...","priority_topics":["..."],"weekly_plan":[{"week":1,"focus":"...","tasks":["..."]}]}.'
                : 'You are an adaptive study coach. Return strictly JSON: {"summary":"...","readiness_note":"...","priority_topics":["..."],"weekly_plan":[{"week":1,"focus":"...","tasks":["..."]}]}.';

            $topicText = $weakTopics
                ->map(fn (array $tm): string => "{$tm['topic']} ({$tm['accuracy']}%)")
                ->implode(', ');

            $prompt = "Goal: {$goal->title}\n"
                .'Focus topic: '.($goal->topic?->name ?? 'All Topics')."\n"
                ."Current theta: {$baselineTheta}, Target theta: {$goal->target_theta} (gap {$deltaNeeded})\n"
                ."Weekly hours: {$goal->weekly_hours}, Daily questions: {$goal->daily_question_goal}\n"
                ."Pending mistakes in bank: {$pendingMistakesCount}\n"
                ."Weakest topics: {$topicText}\n"
                .($isArabic ? 'اكتب خطة أسبوعية مركزة بالعربية.' : 'Create a realistic 3-week high-ROI study schedule.');

            try {
                $response = Http::timeout(25)
                    ->withQueryParameters(['key' => $geminiKey])
                    ->post("https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent", [
                        'systemInstruction' => ['parts' => [['text' => $system]]],
                        'contents' => [['role' => 'user', 'parts' => [['text' => $prompt]]]],
                        'generationConfig' => [
                            'responseMimeType' => 'application/json',
                            'temperature' => 0.35,
                        ],
                    ]);

                if ($response->successful()) {
                    $decoded = json_decode((string) data_get($response->json(), 'candidates.0.content.parts.0.text', ''), true);
                    if (is_array($decoded) && ! empty($decoded['weekly_plan'])) {
                        $this->logUsage($student, null, 'study_roadmap', 'gemini', $model, 1, 1, 'success');

                        return [
                            'provider' => 'gemini',
                            'summary' => trim((string) ($decoded['summary'] ?? '')),
                            'readiness_note' => trim((string) ($decoded['readiness_note'] ?? '')),
                            'priority_topics' => array_values(array_map('strval', (array) ($decoded['priority_topics'] ?? []))),
                            'weekly_plan' => (array) $decoded['weekly_plan'],
                        ];
                    }
                }
            } catch (\Throwable $e) {
                report($e);
            }
        }

        $priorityNames = $weakTopics->pluck('topic')->filter()->values()->all();
        if ($priorityNames === [] && $goal->topic?->name) {
            $priorityNames = [$goal->topic->name];
        }
        $primaryTopic = $priorityNames[0] ?? ($goal->topic?->name ?? ($isArabic ? 'المحاور الأساسية' : 'Core Domains'));

        $readinessNote = $deltaNeeded <= 0
            ? ($isArabic
                ? "قدرتك الحالية (θ = {$baselineTheta}) تحقق الهدف المطلوب؛ ركّز على تثبيت الدقة وسرعة الاستجابة."
                : "Your current ability (θ = {$baselineTheta}) meets this target; focus on speed and retention.")
            : ($isArabic
                ? "تحتاج لرفع قدرتك بمقدار +{$deltaNeeded} θ عبر {$goal->weekly_hours} ساعات أسبوعياً وحل {$goal->daily_question_goal} سؤالاً يومياً."
                : "Closing your +{$deltaNeeded} θ gap aligns cleanly with {$goal->weekly_hours} hrs/week at {$goal->daily_question_goal} items/day.");

        $weeklyPlan = $isArabic
            ? [
                [
                    'week' => 1,
                    'focus' => "تصفية بنك الأخطاء وأساسيات {$primaryTopic}",
                    'tasks' => [
                        "مراجعة {$pendingMistakesCount} سؤالاً في قائمة التكرار المتباعد واستخدام المعلّم الذكي.",
                        "حل {$goal->daily_question_goal} سؤالاً موجّهاً يومياً بمستوى متوسط.",
                    ],
                ],
                [
                    'week' => 2,
                    'focus' => 'التدريب التكيفي المخصص على المحاور الأضعف',
                    'tasks' => [
                        'إنشاء جلسة تدريب مخصصة لرفع دقة المحاور الأقل من 75%.',
                        'تحليل زمن الإجابة لتجنب التسرع في الأسئلة عالية الصعوبة.',
                    ],
                ],
                [
                    'week' => 3,
                    'focus' => 'محاكاة اختبار كامل والتحقق من الجاهزية',
                    'tasks' => [
                        "اجتياز اختبار تجريبي بقدرة مستهدفة θ ≥ {$goal->target_theta}.",
                        'مراجعة النقاط الحدية وتثبيت المفاهيم النهائية قبل الموعد المستهدف.',
                    ],
                ],
            ]
            : [
                [
                    'week' => 1,
                    'focus' => "Clear Mistake Bank & Reinforce {$primaryTopic}",
                    'tasks' => [
                        "Review {$pendingMistakesCount} pending item(s) via SM-2 spaced repetition + AI Socratic Tutor.",
                        "Complete {$goal->daily_question_goal} targeted daily items at foundational/medium difficulty.",
                    ],
                ],
                [
                    'week' => 2,
                    'focus' => 'Adaptive Weak-Domain Escalation Drills',
                    'tasks' => [
                        'Run custom adaptive practice sessions filtered to sub-75% mastery domains.',
                        'Gradually shift difficulty band toward hard items matching target θ.',
                    ],
                ],
                [
                    'week' => 3,
                    'focus' => 'Full Timed Mock Verification & Polish',
                    'tasks' => [
                        "Validate ability readiness toward θ ≥ {$goal->target_theta} (~{$goal->target_score}%).",
                        'Audit flagged slow or tricky items before final exam window.',
                    ],
                ],
            ];

        $summary = $isArabic
            ? "خطة {$goal->title}: {$goal->weekly_hours} ساعات أسبوعياً للوصول إلى θ = {$goal->target_theta}."
            : "Roadmap for {$goal->title}: {$goal->weekly_hours} hrs/week structured to reach θ = {$goal->target_theta}.";

        $this->logUsage($student, null, 'study_roadmap', 'local_study_planner', $model, 1, 1, $geminiKey !== '' ? 'fallback' : 'success', null, 0);

        return [
            'provider' => 'local_study_planner',
            'summary' => $summary,
            'readiness_note' => $readinessNote,
            'priority_topics' => $priorityNames,
            'weekly_plan' => $weeklyPlan,
        ];
    }
}
