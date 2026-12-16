import { Head, Link, useForm, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    BookOpen,
    CheckCircle2,
    CheckSquare,
    ChevronDown,
    ChevronUp,
    Layers,
    Plus,
    Save,
    Search,
    Sparkles,
    Square,
    Trash2,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import IccCurvePreview from '../../Components/IccCurvePreview';
import QuestionAuthorFields, { buildEmptyQuestionData } from '../../Components/QuestionAuthorFields';
import RichTextRenderer from '../../Components/RichTextRenderer';
import AiQuestionGeneratorPanel, { mapAiDraftToNewQuestion } from '../../Components/Teacher/AiQuestionGeneratorPanel';
import ContentBlueprintEditor from '../../Components/Teacher/ContentBlueprintEditor';
import ExamIntegritySettingsFields from '../../Components/Teacher/ExamIntegritySettingsFields';
import ExamPresetsBar from '../../Components/Teacher/ExamPresetsBar';
import TeacherSidebar from '../../Components/Teacher/TeacherSidebar';
import { usePreferences } from '../../Contexts/PreferencesContext';
import { useAutoDismiss } from '../../hooks/useAutoDismiss';
import AppLayout from '../../Layouts/AppLayout';

export default function StudioExamCreate({
    topics = [],
    questionBank = [],
    bankExams = [],
    sidebarCounts = {},
}) {
    const { t } = usePreferences();
    const { siteSettings } = usePage().props;

    const { data, setData, post, transform, processing, errors } = useForm({
        title: '',
        topic_id: topics[0]?.id ?? '',
        description: '',
        status: 'published',
        visibility: 'public',
        adaptive_mode: siteSettings?.default_adaptive_mode ?? 'irt_3pl',
        selection_strategy: 'deterministic',
        randomesque_k: 3,
        content_blueprint: [],
        min_questions: 5,
        max_questions: 10,
        target_se: 0.55,
        initial_theta: 0.0,
        passing_theta: 0.25,
        time_limit_minutes: siteSettings?.default_time_limit_minutes ?? 15,
        starts_at: '',
        closes_at: '',
        max_attempts: '',
        show_feedback_immediately: true,
        practice_enabled: false,
        shuffle_options: false,
        proctoring_enabled: Boolean(siteSettings?.default_proctoring_enabled),
        require_fullscreen: Boolean(siteSettings?.default_require_fullscreen),
        max_violations: siteSettings?.default_max_violations ?? '',
        access_pin: '',
        hide_results_until_close: false,
        require_webcam: false,
        webcam_interval_seconds: 60,
        requires_voucher: false,
        access_price: '',
        access_currency: 'USD',
        auto_reminders_enabled: true,
        bank_question_ids: [],
        new_questions: [],
    });

    // Question Bank filters
    const [bankSearch, setBankSearch] = useState('');
    const [bankExamFilter, setBankExamFilter] = useState('all');
    const [bankTopicFilter, setBankTopicFilter] = useState('all');
    const [bankDiffFilter, setBankDiffFilter] = useState('all');

    // Inline new question composer
    const [showComposer, setShowComposer] = useState(false);
    const [draftError, setDraftError] = useState('');
    const [draftQ, setDraftQ] = useState(() =>
        buildEmptyQuestionData(topics[0]?.id ? String(topics[0].id) : '', 'irt_3pl')
    );

    // AI Question Generator panel state
    const [showAiPanel, setShowAiPanel] = useState(false);
    const [pendingAiDrafts, setPendingAiDrafts] = useState([]);
    const [aiAddedNotice, setAiAddedNotice] = useState('');

    // Collapsible Exam Settings sections
    const [openEssentials, setOpenEssentials] = useState(true);
    const [openAdaptive, setOpenAdaptive] = useState(false);
    const [openAccess, setOpenAccess] = useState(false);

    useAutoDismiss(Boolean(aiAddedNotice), () => setAiAddedNotice(''));

    const selectedTopicObj = useMemo(
        () => topics.find((item) => String(item.id) === String(data.topic_id)) ?? null,
        [topics, data.topic_id]
    );

    const filteredBank = useMemo(() => {
        const q = bankSearch.trim().toLowerCase();
        return questionBank.filter((item) => {
            const matchesExam = bankExamFilter === 'all' || String(item.exam_id) === bankExamFilter;
            const matchesTopic = bankTopicFilter === 'all' || String(item.topic_id ?? '') === bankTopicFilter;
            const matchesDiff = bankDiffFilter === 'all' || item.difficulty_label === bankDiffFilter;
            const matchesSearch =
                !q ||
                item.stem.toLowerCase().includes(q) ||
                (item.topic?.name ?? '').toLowerCase().includes(q) ||
                (item.exam?.title ?? '').toLowerCase().includes(q);
            return matchesExam && matchesTopic && matchesDiff && matchesSearch;
        });
    }, [questionBank, bankSearch, bankExamFilter, bankTopicFilter, bankDiffFilter]);

    const selectedBankSet = useMemo(() => new Set(data.bank_question_ids), [data.bank_question_ids]);

    const toggleBankQuestion = (id) => {
        if (selectedBankSet.has(id)) {
            setData(
                'bank_question_ids',
                data.bank_question_ids.filter((qid) => qid !== id)
            );
        } else {
            setData('bank_question_ids', [...data.bank_question_ids, id]);
        }
    };

    const selectAllFiltered = () => {
        const merged = new Set(data.bank_question_ids);
        filteredBank.forEach((item) => merged.add(item.id));
        setData('bank_question_ids', Array.from(merged));
    };

    const clearBankSelection = () => {
        setData('bank_question_ids', []);
    };

    const resetDraftQuestion = (mode = data.adaptive_mode) => {
        setDraftError('');
        setDraftQ(buildEmptyQuestionData(data.topic_id ? String(data.topic_id) : '', mode));
    };

    const addDraftQuestion = () => {
        const qType = draftQ.question_type || 'mcq';
        if (!draftQ.stem.trim()) {
            setDraftError(t('teacher.import_err_invalid_rows'));
            return;
        }

        let summaryAnswer = String(draftQ.correct_option || '').toUpperCase();

        if (qType === 'numeric') {
            if (String(draftQ.expected_number ?? '').trim() === '') {
                setDraftError(t('teacher.import_err_invalid_rows'));
                return;
            }
            summaryAnswer = String(draftQ.expected_number);
        } else if (qType === 'short_answer') {
            if (!String(draftQ.accepted_answers ?? '').trim()) {
                setDraftError(t('teacher.import_err_invalid_rows'));
                return;
            }
            summaryAnswer = String(draftQ.accepted_answers);
        } else if (qType === 'ordering') {
            const validSteps = (draftQ.ordering_items ?? []).filter((s) => s.trim() !== '');
            if (validSteps.length < 2) {
                setDraftError(t('teacher.import_err_invalid_rows'));
                return;
            }
            summaryAnswer = validSteps.join(' → ');
        } else if (qType === 'matching') {
            const validPairs = (draftQ.matching_pairs ?? []).filter((p) => p.left.trim() !== '' && p.right.trim() !== '');
            if (validPairs.length < 2) {
                setDraftError(t('teacher.import_err_invalid_rows'));
                return;
            }
            summaryAnswer = validPairs.map((p) => `${p.left}→${p.right}`).join(', ');
        } else if (qType === 'essay') {
            summaryAnswer = `Rubric (${draftQ.essay_max_points || 10} pts)`;
        } else {
            const isTf = qType === 'true_false';
            if (
                !draftQ.option_a.trim() ||
                !draftQ.option_b.trim() ||
                (!isTf && (!draftQ.option_c.trim() || !draftQ.option_d.trim()))
            ) {
                setDraftError(t('teacher.import_err_invalid_rows'));
                return;
            }
        }

        const payload = {
            ...draftQ,
            topic_id: draftQ.topic_id || null,
            correct_option: qType === 'multi_select' ? (draftQ.correct_options || ['a']).join(',') : draftQ.correct_option,
            summary_answer: summaryAnswer,
            guessing: data.adaptive_mode === 'irt_2pl' ? 0.0 : Number(draftQ.guessing),
            difficulty: Number(draftQ.difficulty),
            discrimination: Number(draftQ.discrimination),
        };

        setData('new_questions', [...data.new_questions, payload]);
        resetDraftQuestion();
        setShowComposer(false);
    };

    const removeStagedQuestion = (index) => {
        setData(
            'new_questions',
            data.new_questions.filter((_, idx) => idx !== index)
        );
    };

    const handleApproveAiDrafts = (selectedDrafts) => {
        if (!selectedDrafts.length) return;
        const mapped = selectedDrafts.map((draft) =>
            mapAiDraftToNewQuestion(draft, data.topic_id || null, data.adaptive_mode)
        );
        setData('new_questions', [...data.new_questions, ...mapped]);
        setPendingAiDrafts([]);
        setAiAddedNotice(t('ai.added_to_exam_toast', { count: mapped.length }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        const pendingSelected = pendingAiDrafts
            .filter((d) => d.selected)
            .map((d) => mapAiDraftToNewQuestion(d, data.topic_id || null, data.adaptive_mode));

        if (pendingSelected.length > 0) {
            transform((formData) => ({
                ...formData,
                new_questions: [...formData.new_questions, ...pendingSelected],
            }));
        } else {
            transform((formData) => formData);
        }

        post('/studio/exams');
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';
    const compactInputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none';

    const bankCount = data.bank_question_ids.length;
    const aiSelectedCount = pendingAiDrafts.filter((d) => d.selected).length;
    const addedCount = data.new_questions.length + aiSelectedCount;
    const totalSelected = bankCount + addedCount;

    const hasAdaptiveErrors = Boolean(
        errors.adaptive_mode ||
            errors.min_questions ||
            errors.max_questions ||
            errors.target_se ||
            errors.initial_theta ||
            errors.passing_theta ||
            errors.selection_strategy ||
            errors.randomesque_k ||
            errors.content_blueprint
    );
    const hasAccessErrors = Boolean(
        errors.starts_at ||
            errors.closes_at ||
            errors.max_attempts ||
            errors.access_pin ||
            errors.max_violations ||
            errors.access_price
    );

    return (
        <AppLayout>
            <Head title={`${t('teacher.title')} · ${t('teacher.create_heading')}`} />

            <TeacherSidebar activeSection="exams" counts={sidebarCounts}>
                {/* Back & Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-5 shadow-sm">
                    <div className="space-y-1">
                        <Link
                            href="/teacher/exams"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                            {t('detail.back_teacher')}
                        </Link>
                        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                            {t('teacher.create_heading')}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                            {t('create_exam.sub')}
                        </p>
                    </div>

                    <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/50 px-4 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                        {t('create_exam.summary_counts', {
                            bank: bankCount,
                            added: addedCount,
                            total: totalSelected,
                        })}
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    {/* 1. Exam Settings Card */}
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
                        <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                            <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                            <span>{t('detail.tab_settings')}</span>
                        </div>

                        <ExamPresetsBar
                            onApply={(values) => {
                                setData((prev) => ({
                                    ...prev,
                                    ...values,
                                }));
                                if (values.adaptive_mode) {
                                    setDraftQ((prev) => ({
                                        ...prev,
                                        guessing: values.adaptive_mode === 'irt_2pl' ? 0.0 : 0.25,
                                    }));
                                }
                            }}
                        />

                        {/* Section 1: Essentials & Timing */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setOpenEssentials((v) => !v)}
                                className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-slate-50/70 dark:bg-slate-800/50 text-start text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <span>{t('studio.section_essentials')}</span>
                                {openEssentials ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </button>
                            {openEssentials && (
                                <div className="p-4 space-y-4">
                                    <div className="grid sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.exam_title')}
                                            </label>
                                            <input
                                                type="text"
                                                value={data.title}
                                                onChange={(e) => setData('title', e.target.value)}
                                                className={inputClass}
                                                placeholder={t('teacher.exam_title_placeholder')}
                                                required
                                            />
                                            {errors.title && <p className="text-xs text-rose-600 mt-1">{errors.title}</p>}
                                        </div>

                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.primary_domain')}
                                            </label>
                                            <select
                                                value={data.topic_id}
                                                onChange={(e) => setData('topic_id', e.target.value)}
                                                className={inputClass}
                                            >
                                                <option value="">{t('dash.general')}</option>
                                                {topics.map((topic) => (
                                                    <option key={topic.id} value={topic.id}>
                                                        {topic.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('teacher.description')}
                                        </label>
                                        <textarea
                                            rows={2}
                                            value={data.description}
                                            onChange={(e) => setData('description', e.target.value)}
                                            className={inputClass}
                                            placeholder={t('teacher.description_placeholder')}
                                            required
                                        />
                                        {errors.description && (
                                            <p className="text-xs text-rose-600 mt-1">{errors.description}</p>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.status')}
                                            </label>
                                            <select
                                                value={data.status}
                                                onChange={(e) => setData('status', e.target.value)}
                                                className={compactInputClass}
                                            >
                                                <option value="published">{t('status.published')}</option>
                                                <option value="draft">{t('status.draft')}</option>
                                                <option value="archived">{t('status.archived')}</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('visibility.label')}
                                            </label>
                                            <select
                                                value={data.visibility}
                                                onChange={(e) => setData('visibility', e.target.value)}
                                                className={compactInputClass}
                                            >
                                                <option value="public">{t('visibility.public')}</option>
                                                <option value="groups_only">{t('visibility.groups_only')}</option>
                                                <option value="unlisted">{t('visibility.unlisted')}</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.minutes')}
                                            </label>
                                            <input
                                                type="number"
                                                value={data.time_limit_minutes}
                                                onChange={(e) => setData('time_limit_minutes', e.target.value)}
                                                className={compactInputClass}
                                                min={1}
                                                max={240}
                                            />
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-6 pt-1">
                                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={data.show_feedback_immediately}
                                                onChange={(e) => setData('show_feedback_immediately', e.target.checked)}
                                                className="rounded border-slate-300 text-indigo-600"
                                            />
                                            {t('teacher.diagnostic_mode')}
                                        </label>

                                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={data.practice_enabled}
                                                onChange={(e) => setData('practice_enabled', e.target.checked)}
                                                className="rounded border-slate-300 text-violet-600"
                                            />
                                            {t('practice.setting_label')}
                                        </label>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Section 2: Adaptive Engine (IRT) & Blueprint */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setOpenAdaptive((v) => !v)}
                                className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-slate-50/70 dark:bg-slate-800/50 text-start text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <span>{t('studio.section_adaptive')}</span>
                                <span className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                                    <span>
                                        {data.adaptive_mode === 'irt_2pl' ? '2PL' : '3PL'} · {data.min_questions}–{data.max_questions} · SE {data.target_se}
                                    </span>
                                    {openAdaptive || hasAdaptiveErrors ? (
                                        <ChevronUp className="h-4 w-4" />
                                    ) : (
                                        <ChevronDown className="h-4 w-4" />
                                    )}
                                </span>
                            </button>
                            {(openAdaptive || hasAdaptiveErrors) && (
                                <div className="p-4 space-y-4">
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.irt_model')}
                                            </label>
                                            <select
                                                value={data.adaptive_mode}
                                                onChange={(e) => {
                                                    const mode = e.target.value;
                                                    setData('adaptive_mode', mode);
                                                    setDraftQ((prev) => ({
                                                        ...prev,
                                                        guessing: mode === 'irt_2pl' ? 0.0 : 0.25,
                                                    }));
                                                }}
                                                className={compactInputClass}
                                            >
                                                <option value="irt_3pl">3PL IRT</option>
                                                <option value="irt_2pl">2PL IRT</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.min_items')}
                                            </label>
                                            <input
                                                type="number"
                                                value={data.min_questions}
                                                onChange={(e) => setData('min_questions', e.target.value)}
                                                className={compactInputClass}
                                                min={1}
                                                max={50}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.max_items')}
                                            </label>
                                            <input
                                                type="number"
                                                value={data.max_questions}
                                                onChange={(e) => setData('max_questions', e.target.value)}
                                                className={compactInputClass}
                                                min={1}
                                                max={80}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.target_se')}
                                            </label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={data.target_se}
                                                onChange={(e) => setData('target_se', e.target.value)}
                                                className={compactInputClass}
                                                min={0.15}
                                                max={0.85}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.initial_theta')}
                                            </label>
                                            <input
                                                type="number"
                                                step="0.05"
                                                value={data.initial_theta}
                                                onChange={(e) => setData('initial_theta', e.target.value)}
                                                className={compactInputClass}
                                                min={-2.5}
                                                max={2.5}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.pass_theta')}
                                            </label>
                                            <input
                                                type="number"
                                                step="0.05"
                                                value={data.passing_theta}
                                                onChange={(e) => setData('passing_theta', e.target.value)}
                                                className={compactInputClass}
                                                min={-2.5}
                                                max={2.5}
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                    {t('strategy.label')}
                                                </label>
                                                <select
                                                    value={data.selection_strategy}
                                                    onChange={(e) => setData('selection_strategy', e.target.value)}
                                                    className={compactInputClass}
                                                >
                                                    <option value="deterministic">{t('strategy.deterministic')}</option>
                                                    <option value="randomesque">{t('strategy.randomesque')}</option>
                                                    <option value="random">{t('strategy.random')}</option>
                                                </select>
                                                <p className="text-[11px] text-slate-400 mt-1">
                                                    {t(`strategy.hint_${data.selection_strategy}`)}
                                                </p>
                                            </div>

                                            {data.selection_strategy === 'randomesque' && (
                                                <div>
                                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                        {t('strategy.randomesque_k')}
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min={2}
                                                        max={10}
                                                        value={data.randomesque_k}
                                                        onChange={(e) => setData('randomesque_k', e.target.value)}
                                                        className={compactInputClass}
                                                    />
                                                    <p className="text-[11px] text-slate-400 mt-1">
                                                        {t('strategy.randomesque_k_hint')}
                                                    </p>
                                                </div>
                                            )}
                                        </div>

                                        <ContentBlueprintEditor
                                            value={data.content_blueprint}
                                            onChange={(next) => setData('content_blueprint', next)}
                                            topics={topics}
                                            maxQuestions={data.max_questions}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Section 3: Schedule, Access & Proctoring */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setOpenAccess((v) => !v)}
                                className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-slate-50/70 dark:bg-slate-800/50 text-start text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <span>{t('studio.section_security')}</span>
                                {openAccess || hasAccessErrors ? (
                                    <ChevronUp className="h-4 w-4" />
                                ) : (
                                    <ChevronDown className="h-4 w-4" />
                                )}
                            </button>
                            {(openAccess || hasAccessErrors) && (
                                <div className="p-4 space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('exam_policy.starts_at')}
                                            </label>
                                            <input
                                                type="datetime-local"
                                                value={data.starts_at}
                                                onChange={(e) => setData('starts_at', e.target.value)}
                                                className={compactInputClass}
                                            />
                                            {errors.starts_at && (
                                                <p className="text-[11px] text-rose-500 mt-1">{errors.starts_at}</p>
                                            )}
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('exam_policy.closes_at')}
                                            </label>
                                            <input
                                                type="datetime-local"
                                                value={data.closes_at}
                                                onChange={(e) => setData('closes_at', e.target.value)}
                                                className={compactInputClass}
                                            />
                                            {errors.closes_at && (
                                                <p className="text-[11px] text-rose-500 mt-1">{errors.closes_at}</p>
                                            )}
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('exam_policy.max_attempts')}
                                            </label>
                                            <input
                                                type="number"
                                                value={data.max_attempts}
                                                onChange={(e) => setData('max_attempts', e.target.value)}
                                                className={compactInputClass}
                                                min={1}
                                                max={50}
                                                placeholder={t('exam_policy.unlimited')}
                                            />
                                            {errors.max_attempts && (
                                                <p className="text-[11px] text-rose-500 mt-1">{errors.max_attempts}</p>
                                            )}
                                        </div>
                                    </div>

                                    <ExamIntegritySettingsFields data={data} setData={setData} errors={errors} />
                                </div>
                            )}
                        </div>
                    </section>

                    {/* 2. AI Question Generator (from Exam Fields) */}
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
                        <div className="flex items-start justify-between gap-4">
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                                <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                                    <Sparkles className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                        {t('ai.exam_create_title')}
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {t('ai.exam_create_sub')}
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowAiPanel((v) => !v)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 whitespace-nowrap"
                            >
                                {showAiPanel ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                <span>{t('ai.trigger_btn')}</span>
                            </button>
                        </div>

                        {aiAddedNotice && (
                            <div
                                role="alert"
                                className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
                            >
                                <div className="flex items-center gap-2">
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    <span>{aiAddedNotice}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setAiAddedNotice('')}
                                    aria-label={t('teacher.close_form')}
                                    className="text-emerald-600/80 hover:text-emerald-800 dark:text-emerald-400/80 dark:hover:text-emerald-200 cursor-pointer"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        )}

                        {showAiPanel && (
                            <div className="border-t border-slate-100 dark:border-slate-800 pt-5">
                                <AiQuestionGeneratorPanel
                                    endpoint="/studio/exams/ai-generate"
                                    variant="flat"
                                    examContext={{
                                        title: data.title,
                                        description: data.description,
                                        topic_id: data.topic_id,
                                        topicName: selectedTopicObj?.name ?? '',
                                        adaptive_mode: data.adaptive_mode,
                                        max_questions: data.max_questions,
                                    }}
                                    drafts={pendingAiDrafts}
                                    onDraftsChange={setPendingAiDrafts}
                                    onApprove={handleApproveAiDrafts}
                                    approveLabel={(count) => t('ai.add_to_draft_exam_btn', { count })}
                                />
                            </div>
                        )}
                    </section>

                    {/* 3. Choose from Question Bank */}
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                    {t('create_exam.choose_bank_title')}
                                </h2>
                                <span className="rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-0.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                                    {t('create_exam.selected_count', { count: bankCount })}
                                </span>
                            </div>

                            <div className="flex items-center gap-2">
                                {filteredBank.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={selectAllFiltered}
                                        className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                    >
                                        {t('create_exam.select_filtered')}
                                    </button>
                                )}
                                {bankCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={clearBankSelection}
                                        className="rounded-xl border border-rose-200 dark:border-rose-800/60 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                    >
                                        {t('create_exam.clear_selection')}
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Bank Filters */}
                        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="relative">
                                <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                                <input
                                    type="text"
                                    value={bankSearch}
                                    onChange={(e) => setBankSearch(e.target.value)}
                                    placeholder={t('teacher.qbank_search')}
                                    className={`${inputClass} ps-9`}
                                />
                            </div>
                            <select
                                value={bankExamFilter}
                                onChange={(e) => setBankExamFilter(e.target.value)}
                                className={inputClass}
                            >
                                <option value="all">{t('teacher.filter_all_exams')}</option>
                                {bankExams.map((ex) => (
                                    <option key={ex.id} value={String(ex.id)}>
                                        {ex.title}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={bankTopicFilter}
                                onChange={(e) => setBankTopicFilter(e.target.value)}
                                className={inputClass}
                            >
                                <option value="all">{t('teacher.filter_all_topics')}</option>
                                {topics.map((tp) => (
                                    <option key={tp.id} value={String(tp.id)}>
                                        {tp.name}
                                    </option>
                                ))}
                            </select>
                            <select
                                value={bankDiffFilter}
                                onChange={(e) => setBankDiffFilter(e.target.value)}
                                className={inputClass}
                            >
                                <option value="all">{t('teacher.filter_all_difficulties')}</option>
                                <option value="Foundational">{t('teacher.bucket_very_low')}</option>
                                <option value="Intermediate">{t('teacher.bucket_low')}</option>
                                <option value="Advanced">{t('teacher.bucket_high')}</option>
                                <option value="Expert">{t('teacher.bucket_very_high')}</option>
                            </select>
                        </div>

                        {filteredBank.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                                {t('teacher.qbank_empty')}
                            </div>
                        ) : (
                            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                                {filteredBank.map((item) => {
                                    const checked = selectedBankSet.has(item.id);
                                    return (
                                        <div
                                            key={item.id}
                                            onClick={() => toggleBankQuestion(item.id)}
                                            className={`p-4 flex items-start gap-3 cursor-pointer transition-colors ${
                                                checked
                                                    ? 'bg-indigo-50/50 dark:bg-indigo-950/30'
                                                    : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                                            }`}
                                        >
                                            <div className="pt-0.5 text-indigo-600 dark:text-indigo-400 shrink-0">
                                                {checked ? (
                                                    <CheckSquare className="h-4 w-4" />
                                                ) : (
                                                    <Square className="h-4 w-4 text-slate-400" />
                                                )}
                                            </div>
                                            <div className="min-w-0 flex-1 space-y-1.5">
                                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                                    {item.topic && (
                                                        <span
                                                            className="rounded-full px-2 py-0.5 font-semibold"
                                                            style={{
                                                                backgroundColor: `${item.topic.color}18`,
                                                                color: item.topic.color,
                                                            }}
                                                        >
                                                            {item.topic.name}
                                                        </span>
                                                    )}
                                                    {item.exam && (
                                                        <span className="text-slate-500 dark:text-slate-400 truncate">
                                                            {item.exam.title}
                                                        </span>
                                                    )}
                                                    <span className="font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                                                        b={item.difficulty} · a={item.discrimination} · c={item.guessing}
                                                    </span>
                                                    {!item.is_active && (
                                                        <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                                            {t('detail.inactive')}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                                    <RichTextRenderer text={item.stem} inline />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </section>

                    {/* 3. Add New Questions */}
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <Plus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                {t('create_exam.add_questions_title', { count: addedCount })}
                            </h2>
                            <button
                                type="button"
                                onClick={() => {
                                    if (!showComposer) resetDraftQuestion();
                                    setShowComposer((v) => !v);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 cursor-pointer"
                            >
                                {showComposer ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                                {showComposer ? t('teacher.cancel') : t('detail.add_item')}
                            </button>
                        </div>

                        {showComposer && (
                            <div className="grid lg:grid-cols-12 gap-6 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-slate-50/60 dark:bg-slate-800/40 p-5">
                                <div className="lg:col-span-8 space-y-4">
                                    {draftError && (
                                        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                                            {draftError}
                                        </div>
                                    )}

                                    <QuestionAuthorFields
                                        data={draftQ}
                                        onChange={setDraftQ}
                                        topics={topics}
                                        adaptiveMode={data.adaptive_mode}
                                        showMediaUploads={false}
                                        idPrefix="create_draft"
                                    />

                                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={draftQ.is_active}
                                                onChange={(e) =>
                                                    setDraftQ((p) => ({ ...p, is_active: e.target.checked }))
                                                }
                                                className="rounded border-slate-300 text-indigo-600"
                                            />
                                            {t('detail.is_active')}
                                        </label>

                                        <button
                                            type="button"
                                            onClick={addDraftQuestion}
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            {t('create_exam.add_to_exam_btn')}
                                        </button>
                                    </div>
                                </div>

                                {/* IRT Parameters & Live ICC Curve */}
                                <div className="lg:col-span-4 space-y-4">
                                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-3">
                                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                            {t('detail.irt_calibration')}
                                        </h3>

                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('detail.difficulty_b')}
                                            </label>
                                            <input
                                                type="number"
                                                step="0.1"
                                                min={-3.0}
                                                max={3.0}
                                                value={draftQ.difficulty}
                                                onChange={(e) =>
                                                    setDraftQ((p) => ({ ...p, difficulty: e.target.value }))
                                                }
                                                className={compactInputClass}
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('detail.discrimination_a')}
                                            </label>
                                            <input
                                                type="number"
                                                step="0.05"
                                                min={0.3}
                                                max={2.5}
                                                value={draftQ.discrimination}
                                                onChange={(e) =>
                                                    setDraftQ((p) => ({ ...p, discrimination: e.target.value }))
                                                }
                                                className={compactInputClass}
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('detail.guessing_c')}
                                            </label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min={0.0}
                                                max={0.4}
                                                value={data.adaptive_mode === 'irt_2pl' ? 0 : draftQ.guessing}
                                                disabled={data.adaptive_mode === 'irt_2pl'}
                                                onChange={(e) =>
                                                    setDraftQ((p) => ({ ...p, guessing: e.target.value }))
                                                }
                                                className={`${compactInputClass} disabled:opacity-60`}
                                            />
                                        </div>
                                    </div>

                                    <IccCurvePreview
                                        difficulty={Number(draftQ.difficulty) || 0}
                                        discrimination={Number(draftQ.discrimination) || 1.4}
                                        guessing={
                                            data.adaptive_mode === 'irt_2pl'
                                                ? 0
                                                : Number(draftQ.guessing) || 0
                                        }
                                    />
                                </div>
                            </div>
                        )}

                        {data.new_questions.length > 0 && (
                            <div className="space-y-2.5 pt-1">
                                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                                    {t('create_exam.staged_list_title', { count: addedCount })}
                                </div>
                                {data.new_questions.map((nq, idx) => (
                                    <div
                                        key={idx}
                                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-start justify-between gap-3"
                                    >
                                        <div className="min-w-0 space-y-1">
                                            <div className="text-sm font-semibold text-slate-900 dark:text-white">
                                                {nq.stem}
                                            </div>
                                            <div className="text-xs font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                                                [{t(`qtype.${nq.question_type || 'mcq'}`)}] {t('detail.correct_option')}:{' '}
                                                {nq.summary_answer || String(nq.correct_option || '').toUpperCase()} · b=
                                                {nq.difficulty} · a={nq.discrimination} · c={nq.guessing}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => removeStagedQuestion(idx)}
                                            aria-label={t('teacher.delete')}
                                            title={t('teacher.delete')}
                                            className="inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-800/60 min-h-[34px] min-w-[34px] p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer shrink-0"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Submit Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-4 shadow-sm">
                        <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                            {t('create_exam.summary_counts', {
                                bank: bankCount,
                                added: addedCount,
                                total: totalSelected,
                            })}
                        </div>

                        <div className="flex items-center gap-3">
                            <Link
                                href="/teacher/exams"
                                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                                {t('teacher.cancel')}
                            </Link>
                            <button
                                type="submit"
                                disabled={processing}
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                            >
                                <Save className="h-4 w-4" />
                                {t('create_exam.submit_btn')}
                            </button>
                        </div>
                    </div>
                </form>
            </TeacherSidebar>
        </AppLayout>
    );
}
