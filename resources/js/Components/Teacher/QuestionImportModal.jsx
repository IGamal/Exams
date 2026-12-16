import { router, usePage } from '@inertiajs/react';
import { AlertCircle, CheckCircle2, FileCode2, FileJson, FileSpreadsheet, Upload, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import ProFeatureGate from '../ProFeatureGate';

const SAMPLE_JSON = `[
  {
    "stem": "What is the time complexity of inserting an element into a balanced binary search tree?",
    "option_a": "O(1)",
    "option_b": "O(log n)",
    "option_c": "O(n)",
    "option_d": "O(n log n)",
    "correct_option": "b",
    "difficulty": -0.4,
    "discrimination": 1.35,
    "guessing": 0.25,
    "explanation": "Balanced BST height stays logarithmic in the number of nodes."
  }
]`;

const SAMPLE_CSV = `stem,option_a,option_b,option_c,option_d,correct_option,difficulty,discrimination,guessing,explanation
"Which HTTP status code indicates unprocessable validation failure?","401","404","422","500","c",-0.8,1.3,0.25,"422 Unprocessable Content signals semantic validation errors."`;

const SAMPLE_MOODLE_XML = `<quiz>
  <question type="multichoice">
    <questiontext format="html"><text>Which protocol provides encrypted HTTP transport?</text></questiontext>
    <answer fraction="0"><text>FTP</text></answer>
    <answer fraction="100"><text>TLS / HTTPS</text></answer>
    <answer fraction="0"><text>Telnet</text></answer>
    <answer fraction="0"><text>ICMP</text></answer>
    <generalfeedback><text>TLS encrypts HTTP traffic over HTTPS.</text></generalfeedback>
  </question>
</quiz>`;

const SAMPLE_QTI_XML = `<questestinterop>
  <item title="Adaptive CAT">
    <presentation>
      <material><mattext>In Item Response Theory, which parameter represents item difficulty?</mattext></material>
      <response_lid ident="resp1">
        <render_choice>
          <response_label ident="a"><material><mattext>Parameter a (discrimination)</mattext></material></response_label>
          <response_label ident="b"><material><mattext>Parameter b (threshold)</mattext></material></response_label>
          <response_label ident="c"><material><mattext>Parameter c (guessing)</mattext></material></response_label>
          <response_label ident="d"><material><mattext>Standard Error (SE)</mattext></material></response_label>
        </render_choice>
      </response_lid>
    </presentation>
    <resprocessing>
      <respcondition><conditionvar><varequal respident="resp1">b</varequal></conditionvar><setvar>1</setvar></respcondition>
    </resprocessing>
  </item>
</questestinterop>`;

function parseCsvLine(line) {
    const cells = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i += 1;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === ',' && !inQuotes) {
            cells.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    cells.push(current.trim());
    return cells;
}

export default function QuestionImportModal({ exams = [], initialExamId = '', onClose }) {
    const { t } = usePreferences();
    const { auth } = usePage().props;
    const canXmlImport = auth?.user?.subscription?.features?.bulk_import_export_printable !== false;
    const [targetExamId, setTargetExamId] = useState(String(initialExamId || exams[0]?.id || ''));
    const [format, setFormat] = useState('json');
    const [rawText, setRawText] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const parsed = useMemo(() => {
        const trimmed = rawText.trim();
        if (!trimmed) {
            return { items: [], xmlCount: 0, previewTitle: '', error: null };
        }

        try {
            if (format === 'moodle_xml' || format === 'qti_xml') {
                if (!trimmed.startsWith('<')) {
                    return { items: [], xmlCount: 0, previewTitle: '', error: t('teacher.import_err_parse') };
                }
                const matches =
                    format === 'moodle_xml'
                        ? trimmed.match(/<question\b[^>]*type=["']?(?!category)[^"'>\s]+/gi) ||
                          trimmed.match(/<question\b/gi) ||
                          []
                        : trimmed.match(/<(?:item|assessmentItem)\b/gi) || [];
                const xmlCount = matches.length;
                if (xmlCount === 0) {
                    return { items: [], xmlCount: 0, previewTitle: '', error: t('teacher.import_err_invalid_rows') };
                }
                return {
                    items: [],
                    xmlCount,
                    previewTitle: `${format === 'moodle_xml' ? 'Moodle XML' : 'IMS QTI XML'} (${xmlCount})`,
                    error: null,
                };
            }

            if (format === 'json') {
                const decoded = JSON.parse(trimmed);
                const rows = Array.isArray(decoded)
                    ? decoded
                    : Array.isArray(decoded?.questions)
                      ? decoded.questions
                      : null;
                if (!rows) {
                    return { items: [], xmlCount: 0, previewTitle: '', error: t('teacher.import_err_json_array') };
                }
                const normalizeJsonRow = (row) => {
                    const type = String(row.question_type ?? 'mcq').trim() || 'mcq';
                    const cfg = row.answer_config && typeof row.answer_config === 'object' ? row.answer_config : {};
                    let optA = String(row.option_a ?? '').trim();
                    let optB = String(row.option_b ?? '').trim();
                    let optC = String(row.option_c ?? '').trim();
                    let optD = String(row.option_d ?? '').trim();
                    let orderingItems = Array.isArray(row.ordering_items) ? row.ordering_items.map((v) => String(v ?? '').trim()).filter(Boolean) : [];

                    if (Array.isArray(row.options)) {
                        if (type === 'ordering' && orderingItems.length === 0) {
                            orderingItems = row.options
                                .map((o) => String(typeof o === 'object' ? (o?.text ?? '') : (o ?? '')).trim())
                                .filter(Boolean);
                        } else if (!optA && !optB) {
                            const byId = {};
                            row.options.forEach((o, idx) => {
                                const id = typeof o === 'object' ? String(o?.id ?? '').toLowerCase() : '';
                                const txt = String(typeof o === 'object' ? (o?.text ?? '') : (o ?? '')).trim();
                                if (id) byId[id] = txt;
                                else byId[['a', 'b', 'c', 'd'][idx]] = txt;
                            });
                            optA = byId.a ?? String(row.options[0]?.text ?? '').trim();
                            optB = byId.b ?? String(row.options[1]?.text ?? '').trim();
                            optC = byId.c ?? String(row.options[2]?.text ?? '').trim();
                            optD = byId.d ?? String(row.options[3]?.text ?? '').trim();
                        }
                    }

                    const rawAccepted = row.accepted_answers ?? cfg.accepted_answers ?? '';
                    const acceptedStr = Array.isArray(rawAccepted)
                        ? rawAccepted.map((v) => String(v ?? '').trim()).filter(Boolean).join('\n')
                        : String(rawAccepted ?? '').trim();

                    const rawPairs = Array.isArray(row.matching_pairs)
                        ? row.matching_pairs
                        : Array.isArray(cfg.pairs)
                          ? cfg.pairs
                          : [];
                    const matchingPairs = rawPairs
                        .map((p) => ({ left: String(p?.left ?? '').trim(), right: String(p?.right ?? '').trim() }))
                        .filter((p) => p.left && p.right);

                    const rawCorrect = String(row.correct_option ?? 'a').toLowerCase().trim();
                    const correctOpts = Array.isArray(row.correct_options)
                        ? row.correct_options.map((v) => String(v).toLowerCase().trim()).filter(Boolean)
                        : rawCorrect.split(',').map((s) => s.trim()).filter(Boolean);

                    return {
                        question_type: type,
                        stem: String(row.stem ?? '').trim(),
                        code_snippet: row.code_snippet ? String(row.code_snippet) : null,
                        option_a: optA,
                        option_b: optB,
                        option_c: optC,
                        option_d: optD,
                        correct_option: rawCorrect,
                        correct_options: correctOpts,
                        expected_number: row.expected_number ?? cfg.expected_number ?? null,
                        numeric_tolerance: Number(row.numeric_tolerance ?? cfg.tolerance ?? 0),
                        numeric_unit: row.numeric_unit ?? cfg.unit ?? null,
                        accepted_answers: acceptedStr || null,
                        case_sensitive: row.case_sensitive !== undefined ? Boolean(row.case_sensitive) : Boolean(cfg.case_sensitive),
                        ordering_items: orderingItems,
                        matching_pairs: matchingPairs,
                        essay_rubric: row.essay_rubric ?? cfg.rubric ?? null,
                        essay_max_points: row.essay_max_points ?? cfg.max_points ?? null,
                        essay_pass_threshold: row.essay_pass_threshold ?? cfg.pass_threshold_percent ?? null,
                        essay_sample_answer: row.essay_sample_answer ?? cfg.sample_answer ?? null,
                        difficulty: Number(row.difficulty ?? 0),
                        discrimination: Number(row.discrimination ?? 1.2),
                        guessing: row.guessing !== undefined ? Number(row.guessing) : 0.25,
                        explanation: row.explanation ? String(row.explanation).trim() : '',
                        hint: row.hint ? String(row.hint).trim() : '',
                        is_active: row.is_active !== undefined ? Boolean(row.is_active) : true,
                    };
                };

                const isValidImportedItem = (it) => {
                    if (!it.stem) return false;
                    if (it.question_type === 'true_false') {
                        return Boolean(it.option_a && it.option_b && ['a', 'b'].includes(it.correct_option));
                    }
                    if (it.question_type === 'multi_select') {
                        return Boolean(
                            it.option_a &&
                            it.option_b &&
                            it.option_c &&
                            it.option_d &&
                            it.correct_options.length > 0 &&
                            it.correct_options.every((k) => ['a', 'b', 'c', 'd'].includes(k))
                        );
                    }
                    if (it.question_type === 'numeric') {
                        const num = it.expected_number ?? it.correct_option;
                        return num !== null && num !== '' && !Number.isNaN(Number(num));
                    }
                    if (it.question_type === 'short_answer') {
                        return Boolean(it.accepted_answers || it.correct_option);
                    }
                    if (it.question_type === 'ordering') {
                        return it.ordering_items.length >= 2;
                    }
                    if (it.question_type === 'matching') {
                        return it.matching_pairs.length >= 2;
                    }
                    if (it.question_type === 'essay') {
                        return true;
                    }
                    return Boolean(
                        it.option_a &&
                        it.option_b &&
                        it.option_c &&
                        it.option_d &&
                        ['a', 'b', 'c', 'd'].includes(it.correct_option)
                    );
                };

                const valid = rows.map(normalizeJsonRow).filter(isValidImportedItem);
                if (valid.length === 0) {
                    return { items: [], xmlCount: 0, previewTitle: '', error: t('teacher.import_err_invalid_rows') };
                }
                return { items: valid, xmlCount: 0, previewTitle: valid[0].stem, error: null };
            }

            const lines = trimmed
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter(Boolean);
            if (lines.length < 2) {
                return { items: [], xmlCount: 0, previewTitle: '', error: t('teacher.import_err_csv_rows') };
            }
            const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
            const items = [];
            for (let i = 1; i < lines.length; i += 1) {
                const cols = parseCsvLine(lines[i]);
                const row = {};
                headers.forEach((h, idx) => {
                    row[h] = cols[idx] ?? '';
                });
                const type = String(row.question_type ?? 'mcq').trim() || 'mcq';
                const orderingItems = row.ordering_items
                    ? String(row.ordering_items).split('|').map((s) => s.trim()).filter(Boolean)
                    : [];
                const matchingPairs = row.matching_pairs
                    ? String(row.matching_pairs)
                          .split('|')
                          .map((chunk) => {
                              const parts = chunk.split(/=>|->|:/);
                              return parts.length >= 2
                                  ? { left: parts[0].trim(), right: parts.slice(1).join(':').trim() }
                                  : null;
                          })
                          .filter((p) => p && p.left && p.right)
                    : [];
                const rawCorrect = String(row.correct_option ?? 'a').toLowerCase().trim();
                const correctOpts = rawCorrect.split(',').map((s) => s.trim()).filter(Boolean);

                const item = {
                    question_type: type,
                    stem: String(row.stem ?? '').trim(),
                    option_a: String(row.option_a ?? '').trim(),
                    option_b: String(row.option_b ?? '').trim(),
                    option_c: String(row.option_c ?? '').trim(),
                    option_d: String(row.option_d ?? '').trim(),
                    correct_option: rawCorrect,
                    correct_options: correctOpts,
                    expected_number: row.expected_number !== undefined && row.expected_number !== '' ? Number(row.expected_number) : null,
                    numeric_tolerance: row.numeric_tolerance !== undefined && row.numeric_tolerance !== '' ? Number(row.numeric_tolerance) : 0,
                    numeric_unit: row.numeric_unit ? String(row.numeric_unit).trim() : null,
                    accepted_answers: row.accepted_answers ? String(row.accepted_answers).trim() : null,
                    case_sensitive: ['1', 'true', 'yes'].includes(String(row.case_sensitive ?? '').toLowerCase()),
                    ordering_items: orderingItems,
                    matching_pairs: matchingPairs,
                    essay_rubric: row.essay_rubric ? String(row.essay_rubric).trim() : null,
                    essay_max_points: row.essay_max_points !== undefined && row.essay_max_points !== '' ? Number(row.essay_max_points) : null,
                    essay_pass_threshold: row.essay_pass_threshold !== undefined && row.essay_pass_threshold !== '' ? Number(row.essay_pass_threshold) : null,
                    essay_sample_answer: row.essay_sample_answer ? String(row.essay_sample_answer).trim() : null,
                    difficulty: Number(row.difficulty || 0),
                    discrimination: Number(row.discrimination || 1.2),
                    guessing: row.guessing !== '' && row.guessing !== undefined ? Number(row.guessing) : 0.25,
                    explanation: String(row.explanation ?? '').trim(),
                    is_active: true,
                };
                const isRowValid =
                    Boolean(item.stem) &&
                    (type === 'essay' ||
                        (type === 'numeric' && item.expected_number !== null && !Number.isNaN(item.expected_number)) ||
                        (type === 'short_answer' && Boolean(item.accepted_answers || item.correct_option)) ||
                        (type === 'ordering' && item.ordering_items.length >= 2) ||
                        (type === 'matching' && item.matching_pairs.length >= 2) ||
                        (type === 'true_false' && Boolean(item.option_a && item.option_b && ['a', 'b'].includes(item.correct_option))) ||
                        (type === 'multi_select' &&
                            Boolean(item.option_a && item.option_b && item.option_c && item.option_d && item.correct_options.length > 0 && item.correct_options.every((k) => ['a', 'b', 'c', 'd'].includes(k)))) ||
                        (Boolean(item.option_a && item.option_b && item.option_c && item.option_d) &&
                            ['a', 'b', 'c', 'd'].includes(item.correct_option)));
                if (isRowValid) {
                    items.push(item);
                }
            }
            if (items.length === 0) {
                return { items: [], xmlCount: 0, previewTitle: '', error: t('teacher.import_err_invalid_rows') };
            }
            return { items, xmlCount: 0, previewTitle: items[0].stem, error: null };
        } catch {
            return { items: [], xmlCount: 0, previewTitle: '', error: t('teacher.import_err_parse') };
        }
    }, [rawText, format, t]);

    const handleFileUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            const content = String(ev.target?.result ?? '');
            const lower = file.name.toLowerCase();
            if (lower.endsWith('.csv')) {
                setFormat('csv');
            } else if (lower.endsWith('.json')) {
                setFormat('json');
            } else if (lower.endsWith('.xml') || lower.endsWith('.qti')) {
                setFormat(
                    /<questestinterop\b|<assessmentItem\b/i.test(content) ? 'qti_xml' : 'moodle_xml'
                );
            }
            setRawText(content);
        };
        reader.readAsText(file);
    };

    const readyCount = format === 'moodle_xml' || format === 'qti_xml' ? parsed.xmlCount : parsed.items.length;

    const submitImport = (e) => {
        e.preventDefault();
        if (!targetExamId || readyCount === 0) return;
        setSubmitting(true);
        const payload =
            format === 'moodle_xml' || format === 'qti_xml'
                ? { format, raw_content: rawText }
                : { items: parsed.items };
        router.post(
            `/studio/exams/${targetExamId}/questions/import`,
            payload,
            {
                preserveScroll: true,
                onFinish: () => setSubmitting(false),
                onSuccess: () => onClose?.(),
            }
        );
    };

    return (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Upload className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        {t('teacher.import_title')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('teacher.import_sub')}</p>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>

            <form onSubmit={submitImport} className="space-y-4">
                <div className="grid sm:grid-cols-3 gap-3 items-end">
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('teacher.import_target_exam')}
                        </label>
                        <select
                            value={targetExamId}
                            onChange={(e) => setTargetExamId(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
                            required
                        >
                            {exams.map((ex) => (
                                <option key={ex.id} value={ex.id}>
                                    {ex.title}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setFormat('json')}
                            className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold border cursor-pointer ${
                                format === 'json'
                                    ? 'bg-indigo-600 border-indigo-600 text-white'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                        >
                            <FileJson className="h-3.5 w-3.5" />
                            JSON
                        </button>
                        <button
                            type="button"
                            onClick={() => setFormat('csv')}
                            className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold border cursor-pointer ${
                                format === 'csv'
                                    ? 'bg-indigo-600 border-indigo-600 text-white'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                        >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            CSV
                        </button>
                        <button
                            type="button"
                            disabled={!canXmlImport}
                            onClick={() => setFormat('moodle_xml')}
                            className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold border disabled:opacity-45 cursor-pointer ${
                                format === 'moodle_xml'
                                    ? 'bg-indigo-600 border-indigo-600 text-white'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                        >
                            <FileCode2 className="h-3.5 w-3.5" />
                            Moodle
                        </button>
                        <button
                            type="button"
                            disabled={!canXmlImport}
                            onClick={() => setFormat('qti_xml')}
                            className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold border disabled:opacity-45 cursor-pointer ${
                                format === 'qti_xml'
                                    ? 'bg-indigo-600 border-indigo-600 text-white'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                        >
                            <FileCode2 className="h-3.5 w-3.5" />
                            QTI
                        </button>
                    </div>

                    {!canXmlImport && (
                        <ProFeatureGate
                            compact
                            allowed={false}
                            title="Moodle XML & QTI XML"
                            description={t('pro.locked_xml_import')}
                            planLabel="Teacher Pro"
                        >
                            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs font-mono text-slate-600 dark:text-slate-300">
                                &lt;quiz&gt; Moodle XML &amp; QTI 1.2 / 2.1 bulk item bank ingestion
                            </div>
                        </ProFeatureGate>
                    )}

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() =>
                                setRawText(
                                    format === 'json'
                                        ? SAMPLE_JSON
                                        : format === 'csv'
                                          ? SAMPLE_CSV
                                          : format === 'moodle_xml'
                                            ? SAMPLE_MOODLE_XML
                                            : SAMPLE_QTI_XML
                                )
                            }
                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                            {t('teacher.import_load_sample')}
                        </button>
                        <label className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer">
                            {t('teacher.import_choose_file')}
                            <input type="file" accept=".json,.csv,.txt,.xml,.qti" onChange={handleFileUpload} className="hidden" />
                        </label>
                    </div>
                </div>

                <div>
                    <textarea
                        rows={7}
                        dir="ltr"
                        value={rawText}
                        onChange={(e) => setRawText(e.target.value)}
                        placeholder={
                            format === 'json'
                                ? SAMPLE_JSON
                                : format === 'csv'
                                  ? SAMPLE_CSV
                                  : format === 'moodle_xml'
                                    ? SAMPLE_MOODLE_XML
                                    : SAMPLE_QTI_XML
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                </div>

                {parsed.error && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{parsed.error}</span>
                    </div>
                )}

                {readyCount > 0 && (
                    <div className="flex items-center justify-between rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                        <span className="inline-flex items-center gap-2 font-semibold">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            {t('teacher.import_ready_count', { count: readyCount })}
                        </span>
                        <span className="font-mono text-[11px] opacity-80">
                            {parsed.previewTitle.slice(0, 60)}...
                        </span>
                    </div>
                )}

                <div className="flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                        {t('teacher.cancel')}
                    </button>
                    <button
                        type="submit"
                        disabled={submitting || !targetExamId || readyCount === 0}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                    >
                        <Upload className="h-3.5 w-3.5" />
                        {t('teacher.import_submit', { count: readyCount })}
                    </button>
                </div>
            </form>
        </div>
    );
}
