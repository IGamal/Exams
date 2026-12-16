import { usePage } from '@inertiajs/react';
import {
    AlertCircle,
    Check,
    CheckCircle2,
    FileUp,
    Loader2,
    Sparkles,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import { useAutoDismiss } from '../../hooks/useAutoDismiss';
import { getCsrfHeaders } from '../../utils/csrf';
import ProFeatureGate from '../ProFeatureGate';

export const AI_QUESTION_TYPES = [
    'mcq',
    'true_false',
    'multi_select',
    'numeric',
    'short_answer',
    'ordering',
    'matching',
    'essay',
];

export function formatAiDraftSummaryAnswer(draft) {
    const type = draft.question_type || 'mcq';
    if (type === 'essay') {
        return `Rubric (${draft.essay_max_points ?? 10} pts)`;
    }
    if (type === 'numeric') {
        return String(draft.expected_number ?? '');
    }
    if (type === 'short_answer') {
        return String(draft.accepted_answers ?? '');
    }
    if (type === 'ordering') {
        return (draft.ordering_items ?? []).filter((s) => String(s).trim() !== '').join(' → ');
    }
    if (type === 'matching') {
        return (draft.matching_pairs ?? [])
            .filter((p) => String(p.left ?? '').trim() !== '' && String(p.right ?? '').trim() !== '')
            .map((p) => `${p.left}→${p.right}`)
            .join(', ');
    }
    if (type === 'multi_select') {
        const picked = Array.isArray(draft.correct_options) && draft.correct_options.length > 0
            ? draft.correct_options
            : String(draft.correct_option || 'a,b').split(',').filter(Boolean);
        return picked.map((v) => v.toUpperCase()).join(', ');
    }
    return String(draft.correct_option || 'a').toUpperCase();
}

export function mapAiDraftToNewQuestion(draft, topicId = null, adaptiveMode = 'irt_3pl') {
    const type = draft.question_type || 'mcq';
    const is2pl = adaptiveMode === 'irt_2pl';
    const normalizedCorrect =
        type === 'multi_select'
            ? (Array.isArray(draft.correct_options) && draft.correct_options.length > 0
                ? draft.correct_options
                : String(draft.correct_option || 'a,b').split(',').filter(Boolean)
            ).join(',')
            : String(draft.correct_option || 'a');

    return {
        topic_id: topicId || null,
        question_type: type,
        stem: String(draft.stem || '').trim(),
        code_snippet: '',
        option_a: draft.option_a ?? '',
        option_b: draft.option_b ?? '',
        option_c: draft.option_c ?? '',
        option_d: draft.option_d ?? '',
        correct_option: normalizedCorrect,
        expected_number: draft.expected_number === '' ? null : Number(draft.expected_number),
        numeric_tolerance: draft.numeric_tolerance === '' ? 0 : Number(draft.numeric_tolerance),
        numeric_unit: draft.numeric_unit || '',
        accepted_answers: draft.accepted_answers || '',
        case_sensitive: Boolean(draft.case_sensitive),
        ordering_items: Array.isArray(draft.ordering_items) ? draft.ordering_items : [],
        matching_pairs: Array.isArray(draft.matching_pairs) ? draft.matching_pairs : [],
        essay_rubric: draft.essay_rubric || '',
        essay_max_points: draft.essay_max_points ? Number(draft.essay_max_points) : 10,
        essay_pass_threshold: draft.essay_pass_threshold ? Number(draft.essay_pass_threshold) : 60,
        essay_sample_answer: draft.essay_sample_answer || '',
        explanation: draft.explanation || '',
        summary_answer: formatAiDraftSummaryAnswer(draft),
        difficulty: Number(draft.difficulty ?? 0),
        discrimination: Number(draft.discrimination ?? 1.35),
        guessing: is2pl ? 0.0 : Number(draft.guessing ?? 0.25),
        is_active: true,
        is_shared: Boolean(draft.is_shared),
    };
}

export default function AiQuestionGeneratorPanel({
    endpoint,
    variant = 'boxed',
    initialTopic = '',
    examContext = null,
    requireTopic = false,
    defaultCount = 5,
    drafts: controlledDrafts = null,
    onDraftsChange = null,
    onApprove,
    approving = false,
    approveLabel,
    onCancel = null,
}) {
    const { t } = usePreferences();
    const { auth } = usePage().props;
    const canDocExtract = auth?.user?.subscription?.features?.ai_document_extraction !== false;

    const [topic, setTopic] = useState(initialTopic);
    const [sourceText, setSourceText] = useState('');
    const [sourceFile, setSourceFile] = useState(null);
    const [selectedTypes, setSelectedTypes] = useState(['mcq', 'true_false']);
    const [count, setCount] = useState(() =>
        examContext?.max_questions
            ? Math.min(20, Math.max(1, Number(examContext.max_questions) || defaultCount))
            : defaultCount
    );
    const [difficultyProfile, setDifficultyProfile] = useState('adaptive_mix');
    const [language, setLanguage] = useState('auto');

    const [generating, setGenerating] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [provider, setProvider] = useState(null);
    const [internalDrafts, setInternalDrafts] = useState([]);

    const drafts = controlledDrafts !== null ? controlledDrafts : internalDrafts;
    const setDrafts = (updater) => {
        if (onDraftsChange) {
            onDraftsChange(updater);
        } else {
            setInternalDrafts(updater);
        }
    };

    useAutoDismiss(Boolean(errorMsg), () => setErrorMsg(''));

    const toggleType = (typeKey) => {
        setSelectedTypes((prev) => {
            if (prev.includes(typeKey)) {
                if (prev.length === 1) {
                    return prev;
                }
                return prev.filter((item) => item !== typeKey);
            }
            return [...prev, typeKey];
        });
    };

    const selectAllTypes = () => {
        setSelectedTypes([...AI_QUESTION_TYPES]);
    };

    const hasExamContextData = Boolean(
        examContext &&
            (String(examContext.title || '').trim() !== '' ||
                String(examContext.description || '').trim() !== '' ||
                String(examContext.topicName || '').trim() !== '')
    );

    const handleGenerate = async () => {
        if (generating) return;

        const cleanCount = Math.min(20, Math.max(1, Number(count) || 5));
        setCount(cleanCount);

        if (requireTopic && !topic.trim()) {
            setErrorMsg(t('ai.generate_failed'));
            return;
        }

        if (!requireTopic && !hasExamContextData && !topic.trim() && !sourceText.trim() && !sourceFile) {
            setErrorMsg(t('ai.fill_exam_first_hint'));
            return;
        }

        setGenerating(true);
        setErrorMsg('');

        try {
            const csrfHeaders = getCsrfHeaders();
            delete csrfHeaders['Content-Type'];

            const body = new FormData();
            if (examContext) {
                body.append('title', String(examContext.title ?? ''));
                body.append('description', String(examContext.description ?? ''));
                if (examContext.topic_id) {
                    body.append('topic_id', String(examContext.topic_id));
                }
                body.append('adaptive_mode', String(examContext.adaptive_mode ?? 'irt_3pl'));
            }
            body.append('topic', topic.trim());
            body.append('source_text', sourceText);
            if (sourceFile) {
                body.append('source_file', sourceFile);
            }
            selectedTypes.forEach((typeKey) => {
                body.append('question_types[]', typeKey);
            });
            body.append('question_type', selectedTypes.length === 1 ? selectedTypes[0] : 'mixed');
            body.append('count', String(cleanCount));
            body.append('difficulty_profile', difficultyProfile);
            body.append('language', language);

            const res = await fetch(endpoint, {
                method: 'POST',
                credentials: 'same-origin',
                headers: csrfHeaders,
                body,
            });

            if (!res.ok) {
                const errPayload = await res.json().catch(() => ({}));
                setErrorMsg(errPayload.message || t('ai.generate_failed'));
                return;
            }

            const payload = await res.json();
            setProvider(payload.provider || 'local_synthesizer');
            setDrafts(
                (payload.drafts || []).map((d) => ({
                    ...d,
                    selected: true,
                    is_shared: Boolean(d.is_shared),
                }))
            );
        } catch {
            setErrorMsg(t('ai.generate_failed'));
        } finally {
            setGenerating(false);
        }
    };

    const updateDraft = (idx, patch) => {
        setDrafts((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
    };

    const removeDraft = (idx) => {
        setDrafts((prev) => prev.filter((_, i) => i !== idx));
    };

    const toggleMultiSelectOption = (idx, key) => {
        const draft = drafts[idx];
        const current = Array.isArray(draft.correct_options) && draft.correct_options.length > 0
            ? draft.correct_options
            : String(draft.correct_option || 'a,b').split(',').filter(Boolean);
        const exists = current.includes(key);
        const next = exists
            ? (current.length > 1 ? current.filter((k) => k !== key) : current)
            : [...current, key].sort();
        updateDraft(idx, {
            correct_options: next,
            correct_option: next.join(','),
        });
    };

    const selectedDrafts = drafts.filter((d) => d.selected);
    const selectedCount = selectedDrafts.length;

    const controlClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    const formWrapperClass =
        variant === 'flat'
            ? 'space-y-5'
            : 'space-y-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/35 p-4 sm:p-5';

    const resolvedCount = Math.min(20, Math.max(1, Number(count) || 5));
    const maxExamCount = examContext?.max_questions
        ? Math.min(20, Math.max(1, Number(examContext.max_questions) || 5))
        : null;

    return (
        <div className="space-y-6">
            <div className={formWrapperClass}>
                {examContext && (
                    <div
                        className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center gap-2 ${
                            hasExamContextData
                                ? 'border-indigo-200/70 dark:border-indigo-800/50 bg-indigo-50/60 dark:bg-indigo-950/30 text-indigo-800 dark:text-indigo-200'
                                : 'border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
                        }`}
                    >
                        {hasExamContextData ? (
                            <>
                                <span className="inline-flex items-center gap-1.5 font-semibold shrink-0">
                                    <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                    {t('ai.using_exam_context')}:
                                </span>
                                {examContext.title && (
                                    <span className="rounded-lg bg-white dark:bg-slate-900 border border-indigo-200/60 dark:border-indigo-800/50 px-2.5 py-0.5 font-semibold truncate max-w-[240px]">
                                        {examContext.title}
                                    </span>
                                )}
                                {examContext.topicName && (
                                    <span className="rounded-lg bg-white dark:bg-slate-900 border border-indigo-200/60 dark:border-indigo-800/50 px-2.5 py-0.5 font-medium">
                                        {examContext.topicName}
                                    </span>
                                )}
                                {String(examContext.description || '').trim() !== '' && (
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/50 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                                        <Check className="h-3 w-3" />
                                        {t('ai.description_included')}
                                    </span>
                                )}
                                <span
                                    dir="ltr"
                                    className="rounded-lg bg-indigo-100/80 dark:bg-indigo-900/60 px-2 py-0.5 font-mono text-[11px] font-bold"
                                >
                                    {examContext.adaptive_mode === 'irt_2pl' ? '2PL IRT' : '3PL IRT'}
                                </span>
                            </>
                        ) : (
                            <div className="flex items-center gap-2">
                                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                <span>{t('ai.fill_exam_first_hint')}</span>
                            </div>
                        )}
                    </div>
                )}

                {/* Question Types Multi-Select */}
                <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                        <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {t('ai.types_label')}
                        </label>
                        <button
                            type="button"
                            onClick={selectAllTypes}
                            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                        >
                            {t('ai.select_all_types')}
                        </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {AI_QUESTION_TYPES.map((typeKey) => {
                            const active = selectedTypes.includes(typeKey);
                            return (
                                <button
                                    key={typeKey}
                                    type="button"
                                    onClick={() => toggleType(typeKey)}
                                    aria-pressed={active}
                                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                        active
                                            ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                                            : 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:border-indigo-400 dark:hover:border-indigo-500'
                                    }`}
                                >
                                    {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                                    <span>{t(`qtype.${typeKey}`)}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Count, Difficulty, Language, Optional Topic Focus */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                {t('ai.count_label_20')}
                            </label>
                            {maxExamCount && (
                                <button
                                    type="button"
                                    onClick={() => setCount(maxExamCount)}
                                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                                >
                                    {t('ai.match_max_btn', { count: maxExamCount })}
                                </button>
                            )}
                        </div>
                        <input
                            type="number"
                            min={1}
                            max={20}
                            value={count}
                            onChange={(e) => setCount(e.target.value)}
                            className={controlClass}
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                            {t('ai.difficulty_profile')}
                        </label>
                        <select
                            value={difficultyProfile}
                            onChange={(e) => setDifficultyProfile(e.target.value)}
                            className={controlClass}
                        >
                            <option value="adaptive_mix">{t('ai.profile_adaptive')}</option>
                            <option value="easy">{t('ai.profile_easy')}</option>
                            <option value="medium">{t('ai.profile_medium')}</option>
                            <option value="hard">{t('ai.profile_hard')}</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                            {t('ai.language_label')}
                        </label>
                        <select
                            value={language}
                            onChange={(e) => setLanguage(e.target.value)}
                            className={controlClass}
                        >
                            <option value="auto">{t('ai.lang_auto')}</option>
                            <option value="en">English</option>
                            <option value="ar">العربية</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                            {requireTopic ? t('ai.topic_label') : t('ai.focus_optional_label')}
                        </label>
                        <input
                            type="text"
                            value={topic}
                            onChange={(e) => setTopic(e.target.value)}
                            className={controlClass}
                            placeholder={t('ai.topic_placeholder')}
                        />
                    </div>
                </div>

                {/* Source notes or file */}
                <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {t('ai.source_text_label')}
                        </label>
                        <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer hover:bg-indigo-50 dark:hover:bg-slate-700 shrink-0">
                            <FileUp className="h-3.5 w-3.5" />
                            <span>{sourceFile ? sourceFile.name : t('ai.upload_file')}</span>
                            <input
                                type="file"
                                accept={canDocExtract ? '.txt,.md,.csv,.json,.pdf,.docx' : '.txt,.md,.csv,.json'}
                                className="hidden"
                                onChange={(e) => setSourceFile(e.target.files?.[0] ?? null)}
                            />
                        </label>
                    </div>
                    {!canDocExtract && (
                        <ProFeatureGate
                            compact
                            allowed={false}
                            title="PDF & DOCX AI Extraction"
                            description={t('pro.locked_doc_extract')}
                            planLabel="Teacher Pro"
                            className="mb-2"
                        >
                            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
                                Upload lesson .PDF or .DOCX textbooks to synthesize calibrated IRT items automatically.
                            </div>
                        </ProFeatureGate>
                    )}
                    <textarea
                        rows={2}
                        value={sourceText}
                        onChange={(e) => setSourceText(e.target.value)}
                        className={controlClass}
                        placeholder={t('ai.source_placeholder')}
                    />
                </div>

                {errorMsg && (
                    <div
                        role="alert"
                        className="flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
                    >
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{errorMsg}</span>
                    </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        {t('ai.ready_summary', {
                            count: resolvedCount,
                            types: selectedTypes.length,
                        })}
                    </span>

                    <div className="flex items-center gap-2.5">
                        {onCancel && (
                            <button
                                type="button"
                                onClick={onCancel}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                {t('teacher.cancel')}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleGenerate}
                            disabled={generating}
                            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
                        >
                            {generating ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Sparkles className="h-4 w-4" />
                            )}
                            {generating ? t('ai.generating') : t('ai.generate_btn')}
                        </button>
                    </div>
                </div>
            </div>

            {drafts.length > 0 && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('ai.drafts_heading', { count: drafts.length })}
                            </h4>
                            <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                {provider === 'gemini' ? t('ai.provider_gemini') : t('ai.provider_local')}
                            </span>
                        </div>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                            {t('ai.selected_count', { count: selectedCount })}
                        </span>
                    </div>

                    <div className="space-y-3">
                        {drafts.map((draft, idx) => (
                            <div
                                key={draft.id || idx}
                                className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                                    draft.selected
                                        ? 'border-indigo-200 dark:border-indigo-800/70 bg-white dark:bg-slate-900'
                                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 opacity-65'
                                }`}
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(draft.selected)}
                                            onChange={(e) => updateDraft(idx, { selected: e.target.checked })}
                                            className="rounded border-slate-300 text-indigo-600"
                                        />
                                        <span>
                                            #{idx + 1} · {t(`qtype.${draft.question_type}`)}
                                        </span>
                                    </label>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <label className="flex items-center gap-1 text-[11px] font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                                            <span>b=</span>
                                            <input
                                                type="number"
                                                step="0.05"
                                                min="-3"
                                                max="3"
                                                value={draft.difficulty}
                                                onChange={(e) => updateDraft(idx, { difficulty: e.target.value })}
                                                className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-[11px]"
                                            />
                                        </label>
                                        <label className="flex items-center gap-1 text-[11px] font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                                            <span>a=</span>
                                            <input
                                                type="number"
                                                step="0.05"
                                                min="0.3"
                                                max="2.5"
                                                value={draft.discrimination}
                                                onChange={(e) => updateDraft(idx, { discrimination: e.target.value })}
                                                className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-[11px]"
                                            />
                                        </label>
                                        <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(draft.is_shared)}
                                                onChange={(e) => updateDraft(idx, { is_shared: e.target.checked })}
                                                className="rounded border-slate-300 text-indigo-600"
                                            />
                                            <span>{t('collab.share_bank_short')}</span>
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => removeDraft(idx)}
                                            className="rounded-lg p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>

                                <textarea
                                    rows={2}
                                    value={draft.stem}
                                    onChange={(e) => updateDraft(idx, { stem: e.target.value })}
                                    className={inputClass}
                                />

                                {(draft.question_type === 'mcq' || draft.question_type === 'true_false') && (
                                    <div className="grid sm:grid-cols-2 gap-2">
                                        {(draft.question_type === 'true_false' ? ['a', 'b'] : ['a', 'b', 'c', 'd']).map((key) => (
                                            <div key={key} className="flex items-center gap-1.5">
                                                <input
                                                    type="radio"
                                                    name={`ai-correct-${idx}-${draft.id || idx}`}
                                                    checked={draft.correct_option === key}
                                                    onChange={() => updateDraft(idx, { correct_option: key })}
                                                />
                                                <span className="text-[11px] font-bold uppercase text-slate-400 w-4">
                                                    {key}
                                                </span>
                                                <input
                                                    type="text"
                                                    value={draft[`option_${key}`] ?? ''}
                                                    onChange={(e) =>
                                                        updateDraft(idx, { [`option_${key}`]: e.target.value })
                                                    }
                                                    className={inputClass}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {draft.question_type === 'multi_select' && (
                                    <div className="grid sm:grid-cols-2 gap-2">
                                        {['a', 'b', 'c', 'd'].map((key) => {
                                            const picked = Array.isArray(draft.correct_options) && draft.correct_options.length > 0
                                                ? draft.correct_options
                                                : String(draft.correct_option || 'a,b').split(',').filter(Boolean);
                                            return (
                                                <div key={key} className="flex items-center gap-1.5">
                                                    <input
                                                        type="checkbox"
                                                        checked={picked.includes(key)}
                                                        onChange={() => toggleMultiSelectOption(idx, key)}
                                                        className="rounded border-slate-300 text-indigo-600"
                                                    />
                                                    <span className="text-[11px] font-bold uppercase text-slate-400 w-4">
                                                        {key}
                                                    </span>
                                                    <input
                                                        type="text"
                                                        value={draft[`option_${key}`] ?? ''}
                                                        onChange={(e) =>
                                                            updateDraft(idx, { [`option_${key}`]: e.target.value })
                                                        }
                                                        className={inputClass}
                                                    />
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {draft.question_type === 'numeric' && (
                                    <div className="grid grid-cols-3 gap-2">
                                        <input
                                            type="number"
                                            step="any"
                                            value={draft.expected_number ?? ''}
                                            onChange={(e) => updateDraft(idx, { expected_number: e.target.value })}
                                            className={inputClass}
                                            placeholder={t('qtype.expected_number')}
                                        />
                                        <input
                                            type="number"
                                            step="any"
                                            value={draft.numeric_tolerance ?? ''}
                                            onChange={(e) => updateDraft(idx, { numeric_tolerance: e.target.value })}
                                            className={inputClass}
                                            placeholder={t('qtype.tolerance')}
                                        />
                                        <input
                                            type="text"
                                            value={draft.numeric_unit ?? ''}
                                            onChange={(e) => updateDraft(idx, { numeric_unit: e.target.value })}
                                            className={inputClass}
                                            placeholder={t('qtype.unit_optional')}
                                        />
                                    </div>
                                )}

                                {draft.question_type === 'short_answer' && (
                                    <input
                                        type="text"
                                        value={draft.accepted_answers ?? ''}
                                        onChange={(e) => updateDraft(idx, { accepted_answers: e.target.value })}
                                        className={inputClass}
                                        placeholder={t('qtype.accepted_answers_placeholder')}
                                    />
                                )}

                                {draft.question_type === 'ordering' && (
                                    <div className="space-y-1.5">
                                        {(draft.ordering_items || []).map((step, stepIdx) => (
                                            <div key={stepIdx} className="flex items-center gap-2">
                                                <span className="text-[11px] font-mono text-slate-400 w-5">
                                                    {stepIdx + 1}.
                                                </span>
                                                <input
                                                    type="text"
                                                    value={step ?? ''}
                                                    onChange={(e) => {
                                                        const nextSteps = [...(draft.ordering_items || [])];
                                                        nextSteps[stepIdx] = e.target.value;
                                                        updateDraft(idx, { ordering_items: nextSteps });
                                                    }}
                                                    className={inputClass}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {draft.question_type === 'matching' && (
                                    <div className="space-y-1.5">
                                        {(draft.matching_pairs || []).map((pair, pIdx) => (
                                            <div key={pIdx} className="grid grid-cols-2 gap-2">
                                                <input
                                                    type="text"
                                                    value={pair?.left ?? ''}
                                                    onChange={(e) => {
                                                        const nextPairs = (draft.matching_pairs || []).map((item, k) =>
                                                            k === pIdx ? { ...item, left: e.target.value } : item
                                                        );
                                                        updateDraft(idx, { matching_pairs: nextPairs });
                                                    }}
                                                    className={inputClass}
                                                    placeholder={t('qtype.left_prompt', { n: pIdx + 1 })}
                                                />
                                                <input
                                                    type="text"
                                                    value={pair?.right ?? ''}
                                                    onChange={(e) => {
                                                        const nextPairs = (draft.matching_pairs || []).map((item, k) =>
                                                            k === pIdx ? { ...item, right: e.target.value } : item
                                                        );
                                                        updateDraft(idx, { matching_pairs: nextPairs });
                                                    }}
                                                    className={inputClass}
                                                    placeholder={t('qtype.right_match', { n: pIdx + 1 })}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {draft.question_type === 'essay' && (
                                    <div className="space-y-2">
                                        <div className="grid grid-cols-2 gap-2">
                                            <input
                                                type="number"
                                                min="1"
                                                max="100"
                                                value={draft.essay_max_points ?? 10}
                                                onChange={(e) => updateDraft(idx, { essay_max_points: e.target.value })}
                                                className={inputClass}
                                                placeholder={t('qtype.essay_max_points')}
                                            />
                                            <input
                                                type="number"
                                                min="1"
                                                max="100"
                                                value={draft.essay_pass_threshold ?? 60}
                                                onChange={(e) => updateDraft(idx, { essay_pass_threshold: e.target.value })}
                                                className={inputClass}
                                                placeholder={t('qtype.essay_pass_threshold')}
                                            />
                                        </div>
                                        <textarea
                                            rows={2}
                                            value={draft.essay_rubric ?? ''}
                                            onChange={(e) => updateDraft(idx, { essay_rubric: e.target.value })}
                                            className={inputClass}
                                            placeholder={t('qtype.essay_rubric_placeholder')}
                                        />
                                    </div>
                                )}

                                <input
                                    type="text"
                                    value={draft.explanation ?? ''}
                                    onChange={(e) => updateDraft(idx, { explanation: e.target.value })}
                                    className={inputClass}
                                    placeholder={t('detail.explanation_placeholder')}
                                />
                            </div>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                        <button
                            type="button"
                            disabled={selectedCount === 0 || approving}
                            onClick={() => onApprove(selectedDrafts)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                        >
                            <CheckCircle2 className="h-4 w-4" />
                            {approveLabel ? approveLabel(selectedCount) : t('ai.approve_btn', { count: selectedCount })}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
