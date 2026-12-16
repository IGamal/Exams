<?php

namespace App\Services;

use App\Models\Question;
use Illuminate\Support\Str;

class QuestionImportParserService
{
    /**
     * Parse Moodle XML, IMS QTI XML (1.2 / 2.1), JSON, or CSV content into normalized question payloads.
     *
     * @return array<int, array<string, mixed>>
     */
    public function parse(string $format, string $rawContent, string $adaptiveMode = 'irt_3pl'): array
    {
        $trimmed = trim($rawContent);
        if ($trimmed === '') {
            return [];
        }

        $normalizedFormat = strtolower(trim($format));
        if ($normalizedFormat === 'auto') {
            $normalizedFormat = $this->detectFormat($trimmed);
        }

        return match ($normalizedFormat) {
            'moodle_xml' => $this->parseMoodleXml($trimmed, $adaptiveMode),
            'qti_xml' => $this->parseQtiXml($trimmed, $adaptiveMode),
            'json' => $this->parseJson($trimmed, $adaptiveMode),
            'csv' => $this->parseCsv($trimmed, $adaptiveMode),
            default => [],
        };
    }

    public function detectFormat(string $content): string
    {
        $head = ltrim($content);
        if (str_starts_with($head, '[') || str_starts_with($head, '{')) {
            return 'json';
        }
        if (str_starts_with($head, '<')) {
            if (stripos($head, '<quiz') !== false) {
                return 'moodle_xml';
            }

            return 'qti_xml';
        }

        return 'csv';
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function parseMoodleXml(string $xmlContent, string $adaptiveMode = 'irt_3pl'): array
    {
        $xml = $this->loadSafeXml($xmlContent);
        if (! $xml) {
            return [];
        }

        $items = [];
        $defaultGuess = $adaptiveMode === 'irt_2pl' ? 0.0 : 0.25;

        foreach ($xml->xpath('//question') ?: [] as $qNode) {
            $typeAttr = strtolower(trim((string) ($qNode['type'] ?? 'multichoice')));
            if ($typeAttr === 'category') {
                continue;
            }

            $stem = $this->cleanText((string) ($qNode->questiontext->text ?? $qNode->name->text ?? ''));
            if ($stem === '') {
                continue;
            }

            $explanation = $this->cleanText((string) ($qNode->generalfeedback->text ?? ''));

            if ($typeAttr === 'truefalse') {
                $answers = $qNode->answer ?? [];
                $correct = 'a';
                $idx = 0;
                $optA = 'True';
                $optB = 'False';

                foreach ($answers as $ans) {
                    $txt = $this->cleanText((string) ($ans->text ?? ''));
                    $fraction = (float) ($ans['fraction'] ?? 0);
                    if ($idx === 0) {
                        $optA = $txt !== '' ? $txt : 'True';
                        if ($fraction > 0) {
                            $correct = 'a';
                        }
                    } elseif ($idx === 1) {
                        $optB = $txt !== '' ? $txt : 'False';
                        if ($fraction > 0) {
                            $correct = 'b';
                        }
                    }
                    $idx++;
                }

                $items[] = [
                    'question_type' => 'true_false',
                    'stem' => $stem,
                    'option_a' => $optA,
                    'option_b' => $optB,
                    'correct_option' => $correct,
                    'explanation' => $explanation,
                    'difficulty' => 0.0,
                    'discrimination' => 1.25,
                    'guessing' => $adaptiveMode === 'irt_2pl' ? 0.0 : 0.5,
                    'is_active' => true,
                ];

                continue;
            }

            if ($typeAttr === 'shortanswer') {
                $accepted = [];
                foreach ($qNode->answer ?? [] as $ans) {
                    $fraction = (float) ($ans['fraction'] ?? 0);
                    $txt = $this->cleanText((string) ($ans->text ?? ''));
                    if ($txt !== '' && $fraction > 0) {
                        $accepted[] = $txt;
                    }
                }
                if ($accepted === []) {
                    continue;
                }

                $items[] = [
                    'question_type' => 'short_answer',
                    'stem' => $stem,
                    'accepted_answers' => implode(' | ', $accepted),
                    'case_sensitive' => false,
                    'explanation' => $explanation,
                    'difficulty' => 0.1,
                    'discrimination' => 1.35,
                    'guessing' => 0.0,
                    'is_active' => true,
                ];

                continue;
            }

            if ($typeAttr === 'numerical') {
                $firstAns = $qNode->answer[0] ?? null;
                $expectedRaw = $this->cleanText((string) ($firstAns->text ?? ''));
                if (! is_numeric($expectedRaw)) {
                    continue;
                }
                $tolerance = is_numeric((string) ($firstAns->tolerance ?? '')) ? (float) $firstAns->tolerance : 0.01;

                $items[] = [
                    'question_type' => 'numeric',
                    'stem' => $stem,
                    'expected_number' => (float) $expectedRaw,
                    'numeric_tolerance' => max(0.0, $tolerance),
                    'explanation' => $explanation,
                    'difficulty' => 0.2,
                    'discrimination' => 1.4,
                    'guessing' => 0.0,
                    'is_active' => true,
                ];

                continue;
            }

            if ($typeAttr === 'essay') {
                $rubric = $this->cleanText((string) ($qNode->graderinfo->text ?? ''));
                $items[] = [
                    'question_type' => 'essay',
                    'stem' => $stem,
                    'essay_rubric' => $rubric !== '' ? $rubric : 'Evaluate conceptual completeness and accuracy.',
                    'essay_max_points' => 10,
                    'essay_pass_threshold' => 60,
                    'explanation' => $explanation,
                    'difficulty' => 0.3,
                    'discrimination' => 1.35,
                    'guessing' => 0.0,
                    'is_active' => true,
                ];

                continue;
            }

            // Default Moodle multichoice -> MCQ or multi_select
            $choices = [];
            $correctSlots = [];
            $slots = ['a', 'b', 'c', 'd'];
            $idx = 0;

            foreach ($qNode->answer ?? [] as $ans) {
                if ($idx >= 4) {
                    break;
                }
                $slot = $slots[$idx];
                $text = $this->cleanText((string) ($ans->text ?? ''));
                $fraction = (float) ($ans['fraction'] ?? 0);
                $choices["option_{$slot}"] = $text !== '' ? $text : 'Option '.strtoupper($slot);
                if ($fraction > 0) {
                    $correctSlots[] = $slot;
                }
                $idx++;
            }

            if (count($choices) < 2) {
                continue;
            }

            $isSingle = strtolower((string) ($qNode->single ?? 'true')) !== 'false' && count($correctSlots) <= 1;
            foreach ($slots as $slot) {
                if (! isset($choices["option_{$slot}"])) {
                    $choices["option_{$slot}"] = 'N/A';
                }
            }

            if ($correctSlots === []) {
                $correctSlots = ['a'];
            }

            $items[] = [
                'question_type' => $isSingle ? 'mcq' : 'multi_select',
                'stem' => $stem,
                ...$choices,
                'correct_option' => $isSingle ? $correctSlots[0] : implode(',', $correctSlots),
                'explanation' => $explanation,
                'difficulty' => 0.0,
                'discrimination' => 1.3,
                'guessing' => $defaultGuess,
                'is_active' => true,
            ];
        }

        return $items;
    }

    /**
     * Parse IMS QTI 1.2 (<item>) and QTI 2.1 (<assessmentItem>) XML payloads.
     *
     * @return array<int, array<string, mixed>>
     */
    public function parseQtiXml(string $xmlContent, string $adaptiveMode = 'irt_3pl'): array
    {
        $xml = $this->loadSafeXml($xmlContent);
        if (! $xml) {
            return [];
        }

        $items = [];
        $defaultGuess = $adaptiveMode === 'irt_2pl' ? 0.0 : 0.25;
        $slots = ['a', 'b', 'c', 'd'];

        // QTI 2.1 <assessmentItem>
        $qti21Nodes = $xml->xpath('//*[local-name()="assessmentItem"]') ?: [];
        foreach ($qti21Nodes as $node) {
            $promptNodes = $node->xpath('.//*[local-name()="itemBody"]//*[local-name()="prompt"] | .//*[local-name()="itemBody"]//*[local-name()="p"]') ?: [];
            $stem = $this->cleanText(implode(' ', array_map(fn ($p): string => (string) $p, array_slice($promptNodes, 0, 2))));
            if ($stem === '') {
                $stem = $this->cleanText((string) ($node['title'] ?? ''));
            }
            if ($stem === '') {
                continue;
            }

            $correctIdMap = [];
            foreach ($node->xpath('.//*[local-name()="correctResponse"]/*[local-name()="value"]') ?: [] as $val) {
                $correctIdMap[trim((string) $val)] = true;
            }

            $choiceNodes = $node->xpath('.//*[local-name()="simpleChoice"]') ?: [];
            if ($choiceNodes !== []) {
                $choices = [];
                $correctSlots = [];
                $idx = 0;

                foreach ($choiceNodes as $choice) {
                    if ($idx >= 4) {
                        break;
                    }
                    $slot = $slots[$idx];
                    $ident = trim((string) ($choice['identifier'] ?? $slot));
                    $choices["option_{$slot}"] = $this->cleanText((string) $choice) ?: 'Option '.strtoupper($slot);
                    if (isset($correctIdMap[$ident])) {
                        $correctSlots[] = $slot;
                    }
                    $idx++;
                }

                if (count($choices) >= 2) {
                    $isTf = count($choices) === 2 && count($correctSlots) <= 1;
                    if (! $isTf) {
                        foreach ($slots as $slot) {
                            $choices["option_{$slot}"] ??= 'N/A';
                        }
                    }

                    $isMulti = count($correctSlots) > 1;
                    $items[] = [
                        'question_type' => $isTf ? 'true_false' : ($isMulti ? 'multi_select' : 'mcq'),
                        'stem' => $stem,
                        ...$choices,
                        'correct_option' => $correctSlots !== [] ? implode(',', $correctSlots) : 'a',
                        'difficulty' => 0.0,
                        'discrimination' => 1.3,
                        'guessing' => $isTf ? ($adaptiveMode === 'irt_2pl' ? 0.0 : 0.5) : $defaultGuess,
                        'is_active' => true,
                    ];
                }
            }
        }

        if ($items !== []) {
            return $items;
        }

        // QTI 1.2 <item>
        $qti12Nodes = $xml->xpath('//*[local-name()="item"]') ?: [];
        foreach ($qti12Nodes as $itemNode) {
            $matTexts = $itemNode->xpath('.//*[local-name()="presentation"]//*[local-name()="material"]/*[local-name()="mattext"]') ?: [];
            $stem = $this->cleanText((string) ($matTexts[0] ?? $itemNode['title'] ?? ''));
            if ($stem === '') {
                continue;
            }

            $correctIdents = [];
            foreach ($itemNode->xpath('.//*[local-name()="respcondition"]//*[local-name()="varequal"]') ?: [] as $ve) {
                $correctIdents[trim((string) $ve)] = true;
            }

            $labels = $itemNode->xpath('.//*[local-name()="response_label"]') ?: [];
            if ($labels === []) {
                continue;
            }

            $choices = [];
            $correctSlots = [];
            $idx = 0;
            foreach ($labels as $lbl) {
                if ($idx >= 4) {
                    break;
                }
                $slot = $slots[$idx];
                $ident = trim((string) ($lbl['ident'] ?? $slot));
                $textNode = $lbl->xpath('.//*[local-name()="mattext"]') ?: [];
                $text = $this->cleanText((string) ($textNode[0] ?? $lbl));
                $choices["option_{$slot}"] = $text !== '' ? $text : 'Option '.strtoupper($slot);
                if (isset($correctIdents[$ident])) {
                    $correctSlots[] = $slot;
                }
                $idx++;
            }

            $isTf = count($choices) === 2 && count($correctSlots) <= 1;
            if (! $isTf) {
                foreach ($slots as $slot) {
                    $choices["option_{$slot}"] ??= 'N/A';
                }
            }

            $items[] = [
                'question_type' => $isTf ? 'true_false' : (count($correctSlots) > 1 ? 'multi_select' : 'mcq'),
                'stem' => $stem,
                ...$choices,
                'correct_option' => $correctSlots !== [] ? implode(',', $correctSlots) : 'a',
                'difficulty' => 0.0,
                'discrimination' => 1.3,
                'guessing' => $isTf ? ($adaptiveMode === 'irt_2pl' ? 0.0 : 0.5) : $defaultGuess,
                'is_active' => true,
            ];
        }

        return $items;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function parseJson(string $jsonContent, string $adaptiveMode = 'irt_3pl'): array
    {
        $decoded = json_decode($jsonContent, true);
        if (! is_array($decoded)) {
            return [];
        }

        $rows = array_is_list($decoded) ? $decoded : ($decoded['questions'] ?? []);
        if (! is_array($rows)) {
            return [];
        }

        $defaultGuess = $adaptiveMode === 'irt_2pl' ? 0.0 : 0.25;

        return collect($rows)
            ->filter(fn ($row): bool => is_array($row) && trim((string) ($row['stem'] ?? '')) !== '')
            ->map(function (array $row) use ($defaultGuess): array {
                $type = (string) ($row['question_type'] ?? 'mcq');
                if (! in_array($type, Question::SUPPORTED_TYPES, true)) {
                    $type = 'mcq';
                }

                $options = $row['options'] ?? null;
                if (is_array($options)) {
                    if ($type === 'ordering' && empty($row['ordering_items'])) {
                        $row['ordering_items'] = array_values(array_filter(array_map(
                            fn ($opt): string => is_array($opt) ? trim((string) ($opt['text'] ?? '')) : trim((string) $opt),
                            $options
                        ), fn (string $v): bool => $v !== ''));
                    } elseif (! isset($row['option_a'])) {
                        $byId = [];
                        foreach ($options as $idx => $opt) {
                            $id = is_array($opt) ? strtolower((string) ($opt['id'] ?? '')) : '';
                            $text = is_array($opt) ? (string) ($opt['text'] ?? '') : (string) $opt;
                            if ($id !== '') {
                                $byId[$id] = $text;
                            }
                            $slotFallback = ['a', 'b', 'c', 'd'][$idx] ?? null;
                            if ($slotFallback !== null && ! isset($byId[$slotFallback]) && $id === '') {
                                $byId[$slotFallback] = $text;
                            }
                        }
                        foreach (['a', 'b', 'c', 'd'] as $idx => $slot) {
                            $row["option_{$slot}"] = (string) ($byId[$slot] ?? ($options[$idx]['text'] ?? ''));
                        }
                    }
                }

                $config = is_array($row['answer_config'] ?? null) ? $row['answer_config'] : [];

                $acceptedAnswers = $row['accepted_answers'] ?? ($config['accepted_answers'] ?? null);
                if (is_array($acceptedAnswers)) {
                    $acceptedAnswers = implode("\n", array_map('strval', $acceptedAnswers));
                }

                $matchingPairs = $row['matching_pairs'] ?? ($config['pairs'] ?? null);
                if (is_array($matchingPairs)) {
                    $matchingPairs = array_values(array_map(fn ($pair): array => [
                        'left' => trim((string) ($pair['left'] ?? '')),
                        'right' => trim((string) ($pair['right'] ?? '')),
                    ], $matchingPairs));
                }

                return [
                    ...$row,
                    'question_type' => $type,
                    'stem' => trim((string) $row['stem']),
                    'expected_number' => $row['expected_number'] ?? ($config['expected_number'] ?? null),
                    'numeric_tolerance' => $row['numeric_tolerance'] ?? ($config['tolerance'] ?? 0),
                    'numeric_unit' => $row['numeric_unit'] ?? ($config['unit'] ?? null),
                    'accepted_answers' => $acceptedAnswers !== null ? (string) $acceptedAnswers : null,
                    'case_sensitive' => array_key_exists('case_sensitive', $row)
                        ? (bool) $row['case_sensitive']
                        : (bool) ($config['case_sensitive'] ?? false),
                    'matching_pairs' => is_array($matchingPairs) ? $matchingPairs : null,
                    'essay_rubric' => $row['essay_rubric'] ?? ($config['rubric'] ?? null),
                    'essay_max_points' => $row['essay_max_points'] ?? ($config['max_points'] ?? null),
                    'essay_pass_threshold' => $row['essay_pass_threshold'] ?? ($config['pass_threshold_percent'] ?? null),
                    'essay_sample_answer' => $row['essay_sample_answer'] ?? ($config['sample_answer'] ?? null),
                    'difficulty' => is_numeric($row['difficulty'] ?? null) ? (float) $row['difficulty'] : 0.0,
                    'discrimination' => is_numeric($row['discrimination'] ?? null) ? (float) $row['discrimination'] : 1.3,
                    'guessing' => is_numeric($row['guessing'] ?? null) ? (float) $row['guessing'] : $defaultGuess,
                    'is_active' => array_key_exists('is_active', $row) ? (bool) $row['is_active'] : true,
                ];
            })
            ->values()
            ->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function parseCsv(string $csvContent, string $adaptiveMode = 'irt_3pl'): array
    {
        $lines = preg_split('/\r?\n/', trim($csvContent)) ?: [];
        if (count($lines) < 2) {
            return [];
        }

        $headers = array_map(fn ($h): string => strtolower(trim((string) $h)), str_getcsv($lines[0]));
        $defaultGuess = $adaptiveMode === 'irt_2pl' ? 0.0 : 0.25;
        $items = [];

        for ($i = 1; $i < count($lines); $i++) {
            $line = trim($lines[$i]);
            if ($line === '') {
                continue;
            }
            $cols = str_getcsv($line);
            $row = [];
            foreach ($headers as $idx => $header) {
                $row[$header] = trim((string) ($cols[$idx] ?? ''));
            }
            if (empty($row['stem'])) {
                continue;
            }

            $type = (string) ($row['question_type'] ?? 'mcq');
            if (! in_array($type, Question::SUPPORTED_TYPES, true)) {
                $type = 'mcq';
            }

            $orderingItems = null;
            if (! empty($row['ordering_items'])) {
                $decodedOrder = json_decode($row['ordering_items'], true);
                $orderingItems = is_array($decodedOrder)
                    ? array_values(array_map('strval', $decodedOrder))
                    : array_values(array_filter(array_map('trim', explode('|', $row['ordering_items'])), fn (string $v): bool => $v !== ''));
            }

            $matchingPairs = null;
            if (! empty($row['matching_pairs'])) {
                $decodedPairs = json_decode($row['matching_pairs'], true);
                if (is_array($decodedPairs)) {
                    $matchingPairs = array_values(array_map(fn ($p): array => [
                        'left' => trim((string) ($p['left'] ?? '')),
                        'right' => trim((string) ($p['right'] ?? '')),
                    ], $decodedPairs));
                } else {
                    $matchingPairs = array_values(array_filter(array_map(function (string $chunk): ?array {
                        $parts = preg_split('/=>|->|:/', $chunk, 2) ?: [];
                        if (count($parts) !== 2) {
                            return null;
                        }

                        return ['left' => trim($parts[0]), 'right' => trim($parts[1])];
                    }, explode('|', $row['matching_pairs']))));
                }
            }

            $items[] = [
                'question_type' => $type,
                'stem' => $row['stem'],
                'option_a' => $row['option_a'] ?? '',
                'option_b' => $row['option_b'] ?? '',
                'option_c' => $row['option_c'] ?? '',
                'option_d' => $row['option_d'] ?? '',
                'correct_option' => strtolower($row['correct_option'] ?? 'a'),
                'expected_number' => is_numeric($row['expected_number'] ?? null) ? (float) $row['expected_number'] : null,
                'numeric_tolerance' => is_numeric($row['numeric_tolerance'] ?? null) ? (float) $row['numeric_tolerance'] : 0.0,
                'numeric_unit' => ($row['numeric_unit'] ?? '') !== '' ? $row['numeric_unit'] : null,
                'accepted_answers' => ($row['accepted_answers'] ?? '') !== '' ? $row['accepted_answers'] : null,
                'case_sensitive' => in_array(strtolower((string) ($row['case_sensitive'] ?? '')), ['1', 'true', 'yes'], true),
                'ordering_items' => $orderingItems,
                'matching_pairs' => $matchingPairs,
                'essay_rubric' => ($row['essay_rubric'] ?? '') !== '' ? $row['essay_rubric'] : null,
                'essay_max_points' => is_numeric($row['essay_max_points'] ?? null) ? (float) $row['essay_max_points'] : null,
                'essay_pass_threshold' => is_numeric($row['essay_pass_threshold'] ?? null) ? (int) $row['essay_pass_threshold'] : null,
                'essay_sample_answer' => ($row['essay_sample_answer'] ?? '') !== '' ? $row['essay_sample_answer'] : null,
                'explanation' => $row['explanation'] ?? '',
                'difficulty' => is_numeric($row['difficulty'] ?? null) ? (float) $row['difficulty'] : 0.0,
                'discrimination' => is_numeric($row['discrimination'] ?? null) ? (float) $row['discrimination'] : 1.3,
                'guessing' => is_numeric($row['guessing'] ?? null) ? (float) $row['guessing'] : $defaultGuess,
                'is_active' => true,
            ];
        }

        return $items;
    }

    private function loadSafeXml(string $xmlContent): ?\SimpleXMLElement
    {
        $prev = libxml_use_internal_errors(true);
        try {
            $xml = simplexml_load_string($xmlContent, \SimpleXMLElement::class, LIBXML_NONET | LIBXML_NOCDATA);

            return $xml instanceof \SimpleXMLElement ? $xml : null;
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($prev);
        }
    }

    private function cleanText(string $html): string
    {
        $decoded = html_entity_decode($html, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $stripped = strip_tags($decoded);
        $normalized = preg_replace('/\s+/u', ' ', $stripped) ?? $stripped;

        return Str::limit(trim($normalized), 2950, '');
    }
}
