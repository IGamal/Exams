import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    ArrowLeft,
    Award,
    BarChart2,
    Calendar,
    Camera,
    Check,
    CheckCircle2,
    CheckSquare,
    ChevronDown,
    ChevronUp,
    Clock,
    Compass,
    Copy,
    Crown,
    Download,
    Edit3,
    FileText,
    FlaskConical,
    FolderKanban,
    HelpCircle,
    Languages,
    Layers,
    Library,
    Lock,
    Mail,
    Plus,
    Printer,
    Save,
    Search,
    Settings,
    Share2,
    ShieldCheck,
    Sparkles,
    Square,
    Ticket,
    Trash2,
    Upload,
    UserPlus,
    Users,
    X,
    XCircle,
    Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import IccCurvePreview from '../../Components/IccCurvePreview';
import PrintReportShell, {
    PrintKpiGrid,
    PrintSectionHeading,
    PrintStatusBadge,
} from '../../Components/PrintReportShell';
import ProFeatureGate from '../../Components/ProFeatureGate';
import QuestionAuthorFields, {
    buildEmptyQuestionData,
    mapQuestionToFormData,
} from '../../Components/QuestionAuthorFields';
import QuestionRichContent from '../../Components/QuestionRichContent';
import RichTextRenderer from '../../Components/RichTextRenderer';
import AccommodationsCard from '../../Components/Teacher/AccommodationsCard';
import AiQuestionGeneratorModal from '../../Components/Teacher/AiQuestionGeneratorModal';
import ContentBlueprintEditor from '../../Components/Teacher/ContentBlueprintEditor';
import ExamIntegritySettingsFields from '../../Components/Teacher/ExamIntegritySettingsFields';
import ExamPresetsBar from '../../Components/Teacher/ExamPresetsBar';
import GroupComparisonCard from '../../Components/Teacher/GroupComparisonCard';
import QuestionImportModal from '../../Components/Teacher/QuestionImportModal';
import TeacherSidebar from '../../Components/Teacher/TeacherSidebar';
import TestInformationChart from '../../Components/Teacher/TestInformationChart';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';
import { copyTextToClipboard } from '../../utils/clipboard';

export default function StudioExamDetail({
    exam,
    vouchers = [],
    teacherBranding = null,
    collaborators = [],
    availableTeachers = [],
    accommodations = [],
    availableStudents = [],
    tifProfile = null,
    examStats = {},
    groupResults = [],
    questions = [],
    bankQuestions = [],
    recentAttempts = [],
    topics = [],
    sidebarCounts = {},
}) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();
    const { auth } = usePage().props;
    const subFeatures = auth?.user?.subscription?.features ?? {};
    const canTranslate = subFeatures.ai_exam_translator !== false;
    const canVouchers = subFeatures.paid_exam_vouchers !== false;
    const toDatetimeLocal = (iso) => {
        if (!iso) {
            return '';
        }
        const date = new Date(iso);
        if (Number.isNaN(date.getTime())) {
            return '';
        }
        const pad = (n) => String(n).padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    };
    const [tab, setTab] = useState('overview');
    const [editingQuestion, setEditingQuestion] = useState(null);
    const [showImport, setShowImport] = useState(false);
    const [showAiModal, setShowAiModal] = useState(false);
    const [showTranslateModal, setShowTranslateModal] = useState(false);
    const [translateLang, setTranslateLang] = useState(locale === 'ar' ? 'en' : 'ar');
    const [translateMode, setTranslateMode] = useState('duplicate');
    const [translating, setTranslating] = useState(false);
    const [showBankPicker, setShowBankPicker] = useState(false);
    const [bankSearch, setBankSearch] = useState('');
    const [bankTopicFilter, setBankTopicFilter] = useState('all');
    const [bankSharedOnly, setBankSharedOnly] = useState(false);
    const [selectedBankIds, setSelectedBankIds] = useState([]);
    const [attachingBank, setAttachingBank] = useState(false);
    const [imagePreview, setImagePreview] = useState(null);
    const [audioPreview, setAudioPreview] = useState(null);
    const [expandedGroups, setExpandedGroups] = useState({});
    const [copiedTakeUrl, setCopiedTakeUrl] = useState(false);
    const [openSettingsEssentials, setOpenSettingsEssentials] = useState(true);
    const [openSettingsAdaptive, setOpenSettingsAdaptive] = useState(false);
    const [openSettingsAccess, setOpenSettingsAccess] = useState(false);

    const copyTakeUrl = async () => {
        const ok = await copyTextToClipboard(exam.take_url);
        if (ok) {
            setCopiedTakeUrl(true);
            setTimeout(() => setCopiedTakeUrl(false), 2000);
        }
    };

    const collaboratorForm = useForm({
        user_id: '',
        email: '',
    });

    const filteredBankQuestions = useMemo(() => {
        const q = bankSearch.trim().toLowerCase();
        return bankQuestions.filter((item) => {
            const matchesTopic = bankTopicFilter === 'all' || String(item.topic_id ?? '') === bankTopicFilter;
            const matchesShared = !bankSharedOnly || Boolean(item.is_shared);
            const matchesSearch =
                !q ||
                item.stem.toLowerCase().includes(q) ||
                (item.exam?.title ?? '').toLowerCase().includes(q) ||
                (item.topic?.name ?? '').toLowerCase().includes(q);
            return matchesTopic && matchesShared && matchesSearch;
        });
    }, [bankQuestions, bankSearch, bankTopicFilter, bankSharedOnly]);

    const toggleBankId = (id) => {
        setSelectedBankIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
    };

    const submitAttachBank = () => {
        if (selectedBankIds.length === 0 || attachingBank) return;
        setAttachingBank(true);
        router.post(
            `/studio/exams/${exam.id}/questions/attach-bank`,
            { bank_question_ids: selectedBankIds },
            {
                preserveScroll: true,
                onFinish: () => setAttachingBank(false),
                onSuccess: () => {
                    setSelectedBankIds([]);
                    setShowBankPicker(false);
                    setTab('questions');
                },
            }
        );
    };

    const toggleGroupDropdown = (groupId) => {
        setExpandedGroups((prev) => ({
            ...prev,
            [groupId]: !prev[groupId],
        }));
    };

    const examForm = useForm({
        title: exam.title ?? '',
        topic_id: exam.topic_id ?? '',
        description: exam.description ?? '',
        status: exam.status,
        visibility: exam.visibility ?? 'public',
        adaptive_mode: exam.adaptive_mode,
        selection_strategy: exam.selection_strategy ?? 'deterministic',
        randomesque_k: exam.randomesque_k ?? 3,
        content_blueprint: Array.isArray(exam.content_blueprint) ? exam.content_blueprint : [],
        min_questions: exam.min_questions,
        max_questions: exam.max_questions,
        target_se: exam.target_se,
        initial_theta: exam.initial_theta,
        passing_theta: exam.passing_theta,
        time_limit_minutes: exam.time_limit_minutes ?? '',
        starts_at: toDatetimeLocal(exam.starts_at),
        closes_at: toDatetimeLocal(exam.closes_at),
        max_attempts: exam.max_attempts ?? '',
        show_feedback_immediately: exam.show_feedback_immediately,
        practice_enabled: Boolean(exam.practice_enabled),
        shuffle_options: Boolean(exam.shuffle_options),
        proctoring_enabled: Boolean(exam.proctoring_enabled),
        require_fullscreen: Boolean(exam.require_fullscreen),
        max_violations: exam.max_violations ?? '',
        access_pin: exam.access_pin ?? '',
        hide_results_until_close: Boolean(exam.hide_results_until_close),
        require_webcam: Boolean(exam.require_webcam),
        webcam_interval_seconds: exam.webcam_interval_seconds ?? 60,
        requires_voucher: Boolean(exam.requires_voucher),
        access_price: exam.access_price ?? '',
        access_currency: exam.access_currency ?? 'USD',
        auto_reminders_enabled: exam.auto_reminders_enabled !== false,
    });

    const voucherForm = useForm({
        quantity: 5,
        max_uses: 1,
        prefix: 'EXM',
        label: '',
        price: exam.access_price ?? '',
        currency: exam.access_currency ?? 'USD',
        expires_at: '',
    });

    const submitTranslateExam = async (e) => {
        e.preventDefault();
        if (!canTranslate || translating) return;
        if (translateMode === 'in_place') {
            const ok = await confirm({
                title: t('confirm.action_title'),
                message: t('pro.translate_inplace_confirm'),
                tone: 'warning',
            });
            if (!ok) return;
        }
        setTranslating(true);
        router.post(
            `/studio/exams/${exam.id}/translate`,
            {
                target_language: translateLang,
                mode: translateMode,
            },
            {
                preserveScroll: true,
                onFinish: () => setTranslating(false),
                onSuccess: () => setShowTranslateModal(false),
            }
        );
    };

    const submitGenerateVouchers = (e) => {
        e.preventDefault();
        if (!canVouchers) return;
        voucherForm.post(`/studio/exams/${exam.id}/vouchers`, {
            preserveScroll: true,
            onSuccess: () => voucherForm.setData('label', ''),
        });
    };

    const qForm = useForm(
        buildEmptyQuestionData(exam.topic_id ?? '', exam.adaptive_mode ?? 'irt_3pl')
    );

    const saveExamSettings = (e) => {
        e.preventDefault();
        examForm.put(`/studio/exams/${exam.id}`, { preserveScroll: true });
    };

    const settingErrs = examForm.errors || {};
    const hasAdaptiveErrors = Boolean(
        settingErrs.adaptive_mode ||
            settingErrs.min_questions ||
            settingErrs.max_questions ||
            settingErrs.target_se ||
            settingErrs.initial_theta ||
            settingErrs.passing_theta ||
            settingErrs.selection_strategy ||
            settingErrs.randomesque_k ||
            settingErrs.content_blueprint
    );
    const hasAccessErrors = Boolean(
        settingErrs.starts_at ||
            settingErrs.closes_at ||
            settingErrs.max_attempts ||
            settingErrs.access_pin ||
            settingErrs.max_violations ||
            settingErrs.access_price
    );

    const startEditingQuestion = (q) => {
        setEditingQuestion(q);
        setImagePreview(q.image_url ?? null);
        setAudioPreview(q.audio_url ?? null);
        qForm.setData(mapQuestionToFormData(q));
        setTab('author');
    };

    const resetQuestionForm = () => {
        setEditingQuestion(null);
        setImagePreview(null);
        setAudioPreview(null);
        qForm.setData(buildEmptyQuestionData(exam.topic_id ?? '', exam.adaptive_mode ?? 'irt_3pl'));
    };

    const submitQuestion = (e) => {
        e.preventDefault();
        if (editingQuestion) {
            qForm.transform((formData) => ({
                ...formData,
                _method: 'put',
            }));
            qForm.post(`/studio/exams/${exam.id}/questions/${editingQuestion.id}`, {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    resetQuestionForm();
                    setTab('questions');
                },
            });
        } else {
            qForm.transform((formData) => formData);
            qForm.post(`/studio/exams/${exam.id}/questions`, {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    resetQuestionForm();
                    setTab('questions');
                },
            });
        }
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none';

    const renderGroupedStudentResults = () => (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                {t('detail.groups_results_title', { count: groupResults.length })}
            </h2>

            {groupResults.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('detail.no_groups_results')}</p>
            ) : (
                <div className="space-y-3">
                    {groupResults.map((grp) => {
                        const pct =
                            grp.total_students > 0
                                ? Math.round((grp.completed_students / grp.total_students) * 100)
                                : 0;
                        const isExpanded = Boolean(expandedGroups[grp.id]);
                        const studentResults = grp.student_results ?? [];

                        return (
                            <div
                                key={grp.id}
                                className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                            >
                                <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900">
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span
                                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                                style={{ backgroundColor: grp.color || '#4f46e5' }}
                                            />
                                            {grp.is_ungrouped ? (
                                                <span className="font-semibold text-sm text-slate-800 dark:text-slate-100">
                                                    {t('detail.ungrouped_students')}
                                                </span>
                                            ) : (
                                                <Link
                                                    href={`/teacher/groups/${grp.id}`}
                                                    className="font-semibold text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
                                                >
                                                    {grp.name}
                                                </Link>
                                            )}
                                            {grp.code && (
                                                <span
                                                    dir="ltr"
                                                    className="font-mono text-[10px] rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-600 dark:text-slate-300"
                                                >
                                                    {grp.code}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                                            <span>{t('groups.students_count', { count: grp.total_students })}</span>
                                            <span>
                                                {t('teacher.completion_ratio', {
                                                    done: grp.completed_students,
                                                    total: grp.total_students,
                                                    pct,
                                                })}
                                            </span>
                                            {grp.avg_score !== null && grp.avg_score !== undefined && (
                                                <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400" dir="ltr">
                                                    {t('detail.group_avg_score', { score: grp.avg_score })}
                                                </span>
                                            )}
                                            {grp.due_at && (
                                                <span className="inline-flex items-center gap-1" dir="ltr">
                                                    <Calendar className="h-3.5 w-3.5" />
                                                    {new Date(grp.due_at).toLocaleDateString(
                                                        locale === 'ar' ? 'ar-EG' : 'en-US'
                                                    )}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        {!grp.is_ungrouped &&
                                            grp.is_assigned &&
                                            grp.assignment_id &&
                                            studentResults.some((sr) => sr.status === 'not_started') && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.post(
                                                            `/studio/groups/${grp.id}/assignments/${grp.assignment_id}/remind`,
                                                            {},
                                                            { preserveScroll: true }
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 cursor-pointer"
                                                >
                                                    <Mail className="h-3.5 w-3.5" />
                                                    {t('groups.remind_pending')}
                                                </button>
                                            )}
                                        <button
                                            type="button"
                                            onClick={() => toggleGroupDropdown(grp.id)}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                                        >
                                            {isExpanded ? (
                                                <ChevronUp className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                            ) : (
                                                <ChevronDown className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                            )}
                                            {isExpanded
                                                ? t('groups.hide_student_tests')
                                                : t('groups.show_student_tests')}
                                        </button>
                                    </div>
                                </div>

                                {isExpanded && (
                                    <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30">
                                        {studentResults.length === 0 ? (
                                            <div className="px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                                                {t('groups.no_students_for_exam')}
                                            </div>
                                        ) : (
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-xs">
                                                    <thead className="bg-slate-100/80 dark:bg-slate-800/70 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                        <tr>
                                                            <th className="text-start px-4 py-2.5">
                                                                {t('detail.candidate')}
                                                            </th>
                                                            <th className="text-start px-3 py-2.5">
                                                                {t('dash.col_status')}
                                                            </th>
                                                            <th className="text-start px-3 py-2.5">
                                                                {t('dash.col_score')}
                                                            </th>
                                                            <th className="text-start px-3 py-2.5">
                                                                {t('dash.col_theta')}
                                                            </th>
                                                            <th className="text-start px-3 py-2.5">
                                                                {t('dash.col_items')}
                                                            </th>
                                                            <th className="text-end px-4 py-2.5">
                                                                {t('dash.col_action')}
                                                            </th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                        {studentResults.map((sr) => (
                                                            <tr
                                                                key={sr.student_id}
                                                                className="hover:bg-white dark:hover:bg-slate-900/60"
                                                            >
                                                                <td className="px-4 py-2.5">
                                                                    <Link
                                                                        href={`/teacher/students/${sr.student_id}`}
                                                                        className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
                                                                    >
                                                                        {sr.name}
                                                                    </Link>
                                                                    <div
                                                                        className="text-[11px] text-slate-400 truncate"
                                                                        dir="ltr"
                                                                    >
                                                                        {sr.email}
                                                                    </div>
                                                                </td>
                                                                <td className="px-3 py-2.5">
                                                                    {sr.status === 'not_started' ? (
                                                                        <span className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                                                            {t('student_detail.not_started')}
                                                                        </span>
                                                                    ) : sr.status === 'in_progress' ? (
                                                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                                                            <Clock className="h-3 w-3" />
                                                                            {t('status.in_progress')}
                                                                        </span>
                                                                    ) : sr.passed ? (
                                                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                                            <CheckCircle2 className="h-3 w-3" />
                                                                            {t('dash.passed_badge')}
                                                                        </span>
                                                                    ) : (
                                                                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                                                            <XCircle className="h-3 w-3" />
                                                                            {t('results.failed')}
                                                                        </span>
                                                                    )}
                                                                </td>
                                                                <td
                                                                    className="px-3 py-2.5 font-bold text-slate-800 dark:text-slate-100"
                                                                    dir="ltr"
                                                                >
                                                                    {sr.final_score !== null &&
                                                                    sr.final_score !== undefined
                                                                        ? `${sr.final_score}/100`
                                                                        : '—'}
                                                                </td>
                                                                <td
                                                                    className="px-3 py-2.5 font-mono text-slate-600 dark:text-slate-300"
                                                                    dir="ltr"
                                                                >
                                                                    {sr.current_theta !== null &&
                                                                    sr.current_theta !== undefined
                                                                        ? `${sr.current_theta} ± ${sr.current_se}`
                                                                        : '—'}
                                                                </td>
                                                                <td
                                                                    className="px-3 py-2.5 text-slate-600 dark:text-slate-300"
                                                                    dir="ltr"
                                                                >
                                                                    {sr.questions_answered !== null &&
                                                                    sr.questions_answered !== undefined
                                                                        ? `${sr.correct_count}/${sr.questions_answered}`
                                                                        : '—'}
                                                                </td>
                                                                <td className="px-4 py-2.5 text-end">
                                                                    {sr.latest_attempt_id &&
                                                                    sr.status !== 'in_progress' ? (
                                                                        <Link
                                                                            href={`/attempts/${sr.latest_attempt_id}/results`}
                                                                            className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                                                        >
                                                                            <Activity className="h-3.5 w-3.5" />
                                                                            {t('dash.view_report')}
                                                                        </Link>
                                                                    ) : (
                                                                        <span className="text-slate-400">—</span>
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );

    return (
        <AppLayout>
            <Head title={`${t('teacher.title')} · ${exam.title}`} />

            <TeacherSidebar
                counts={sidebarCounts}
                examContext={{
                    title: exam.title,
                    questionsCount: questions.length,
                    attemptsCount: recentAttempts.length,
                    isEditingQuestion: Boolean(editingQuestion),
                }}
                activeExamTab={tab}
                onSelectExamTab={setTab}
            >
                <div className="space-y-6 print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-5 shadow-sm">
                    <div className="space-y-1.5 min-w-0">
                        <Link
                            href="/teacher/exams"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        >
                            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                            {t('detail.back_teacher')}
                        </Link>
                        <div className="flex flex-wrap items-center gap-2.5">
                            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                                {exam.title}
                            </h1>
                            <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                                    exam.status === 'published'
                                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : exam.status === 'draft'
                                          ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                            >
                                {t(`status.${exam.status}`)}
                            </span>
                            <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                                {exam.adaptive_mode === 'irt_2pl' ? '2PL IRT' : '3PL IRT'}
                            </span>
                            {exam.selection_strategy && exam.selection_strategy !== 'deterministic' && (
                                <span className="rounded-md bg-cyan-50 dark:bg-cyan-500/15 px-2 py-0.5 text-[11px] font-bold text-cyan-700 dark:text-cyan-300">
                                    {t(`strategy.badge_${exam.selection_strategy}`)}
                                    {exam.selection_strategy === 'randomesque' ? ` (K=${exam.randomesque_k ?? 3})` : ''}
                                </span>
                            )}
                            {exam.visibility && exam.visibility !== 'public' && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                                    <Lock className="h-3 w-3" />
                                    {t(`visibility.${exam.visibility}`)}
                                </span>
                            )}
                            {exam.practice_enabled && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 dark:bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-bold text-violet-700 dark:text-violet-300">
                                    <Sparkles className="h-3 w-3" />
                                    {t('practice.badge')}
                                </span>
                            )}
                            {exam.topic && (
                                <span
                                    className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                                    style={{
                                        backgroundColor: `${exam.topic.color}18`,
                                        color: exam.topic.color,
                                    }}
                                >
                                    {exam.topic.name}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {exam.take_url && (
                            <button
                                type="button"
                                onClick={copyTakeUrl}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                {copiedTakeUrl ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                ) : (
                                    <Copy className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                )}
                                {copiedTakeUrl ? t('visibility.link_copied') : t('visibility.copy_link')}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                            <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            {t('report.print_pdf')}
                        </button>
                        <Link
                            href={`/studio/exams/${exam.id}/printable`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                            <FileText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            {t('printable.paper_exam_btn')}
                        </Link>
                        <a
                            href={`/studio/exams/${exam.id}/export-json`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                            <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            {t('printable.export_json')}
                        </a>
                        <Link
                            href={`/studio/exams/${exam.id}/preview`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700/60 bg-indigo-50/70 dark:bg-indigo-500/15 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25"
                        >
                            <FlaskConical className="h-3.5 w-3.5" />
                            {t('preview.btn')}
                        </Link>
                        <button
                            type="button"
                            onClick={() => {
                                setShowImport(false);
                                setShowBankPicker((prev) => !prev);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                            <Library className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            {t('detail.attach_bank_btn')}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setShowBankPicker(false);
                                setShowImport((prev) => !prev);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                            <Upload className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                            {t('teacher.bulk_import_btn')}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setShowImport(false);
                                setShowBankPicker(false);
                                setShowAiModal(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 dark:border-violet-700/60 bg-violet-50/80 dark:bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25 cursor-pointer"
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            {t('ai.trigger_btn')}
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowTranslateModal((prev) => !prev)}
                            title={!canTranslate ? t('pro.feature_locked_hint') : undefined}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 cursor-pointer"
                        >
                            {!canTranslate ? <Lock className="h-3.5 w-3.5" /> : <Languages className="h-3.5 w-3.5" />}
                            {t('pro.translate_btn')}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setShowImport(false);
                                setShowBankPicker(false);
                                resetQuestionForm();
                                setTab('author');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            {t('detail.add_item')}
                        </button>
                    </div>
                </div>

                {/* Inline Exam Tabs Bar (always accessible on mobile & desktop) */}
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-sm">
                    {[
                        { id: 'overview', label: t('detail.tab_overview'), icon: Activity },
                        { id: 'questions', label: t('detail.tab_questions', { count: questions.length }), icon: Layers },
                        {
                            id: 'author',
                            label: editingQuestion ? t('detail.tab_author_edit') : t('detail.tab_author_new'),
                            icon: Plus,
                        },
                        { id: 'attempts', label: t('detail.tab_attempts', { count: recentAttempts.length }), icon: Users },
                        { id: 'settings', label: t('detail.tab_settings'), icon: Settings },
                    ].map((item) => {
                        const Icon = item.icon;
                        const active = tab === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setTab(item.id)}
                                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                    active
                                        ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-sm'
                                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                            >
                                <Icon className="h-3.5 w-3.5 shrink-0" />
                                <span>{item.label}</span>
                            </button>
                        );
                    })}
                </div>

                {showImport && (
                    <QuestionImportModal
                        exams={[exam]}
                        initialExamId={exam.id}
                        onClose={() => setShowImport(false)}
                    />
                )}

                {showAiModal && (
                    <AiQuestionGeneratorModal
                        examId={exam.id}
                        examTitle={exam.title}
                        onClose={() => setShowAiModal(false)}
                    />
                )}

                {showTranslateModal && (
                    <section className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <Languages className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                    {t('pro.translate_modal_title')}
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t('pro.translate_modal_sub')}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowTranslateModal(false)}
                                aria-label={t('teacher.cancel')}
                                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <ProFeatureGate
                            allowed={canTranslate}
                            title={t('pro.translate_modal_title')}
                            description={t('pro.locked_translator')}
                            planLabel="Teacher Pro"
                        >
                        <form onSubmit={submitTranslateExam} className="grid sm:grid-cols-3 gap-4 items-end">
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('pro.translate_target_label')}
                                </label>
                                <select
                                    value={translateLang}
                                    onChange={(e) => setTranslateLang(e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
                                >
                                    <option value="ar">{t('pro.lang_ar')}</option>
                                    <option value="en">{t('pro.lang_en')}</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('pro.translate_mode_label')}
                                </label>
                                <select
                                    value={translateMode}
                                    onChange={(e) => setTranslateMode(e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
                                >
                                    <option value="duplicate">{t('pro.translate_mode_duplicate')}</option>
                                    <option value="in_place">{t('pro.translate_mode_inplace')}</option>
                                </select>
                            </div>

                            <div className="flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowTranslateModal(false)}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                >
                                    {t('teacher.cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={translating || !canTranslate}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                                >
                                    <Languages className="h-3.5 w-3.5" />
                                    {translating ? t('pro.translating') : t('pro.translate_submit')}
                                </button>
                            </div>
                        </form>
                        </ProFeatureGate>
                    </section>
                )}

                {showBankPicker && (
                    <section className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                            <div>
                                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <Library className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                    {t('detail.attach_bank_title')}
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('detail.attach_bank_sub')}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowBankPicker(false)}
                                aria-label={t('teacher.cancel')}
                                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="grid sm:grid-cols-2 gap-3">
                            <div className="relative">
                                <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                                <input
                                    type="text"
                                    value={bankSearch}
                                    onChange={(e) => setBankSearch(e.target.value)}
                                    placeholder={t('teacher.qbank_search')}
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 ps-9 pe-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                                />
                            </div>
                            <select
                                value={bankTopicFilter}
                                onChange={(e) => setBankTopicFilter(e.target.value)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                                <option value="all">{t('teacher.filter_all_topics')}</option>
                                {topics.map((tp) => (
                                    <option key={tp.id} value={String(tp.id)}>
                                        {tp.name}
                                    </option>
                                ))}
                            </select>
                            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={bankSharedOnly}
                                    onChange={(e) => setBankSharedOnly(e.target.checked)}
                                    className="rounded border-slate-300 text-indigo-600"
                                />
                                <span>{t('collab.shared_only')}</span>
                            </label>
                        </div>

                        {filteredBankQuestions.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                                {t('teacher.qbank_empty')}
                            </div>
                        ) : (
                            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                                {filteredBankQuestions.map((item) => {
                                    const checked = selectedBankIds.includes(item.id);
                                    return (
                                        <div
                                            key={item.id}
                                            role="button"
                                            tabIndex={0}
                                            aria-pressed={checked}
                                            onClick={() => toggleBankId(item.id)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    toggleBankId(item.id);
                                                }
                                            }}
                                            className={`p-3.5 flex items-start gap-3 cursor-pointer transition-colors ${
                                                checked
                                                    ? 'bg-indigo-50/60 dark:bg-indigo-950/30'
                                                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                            }`}
                                        >
                                            <div className="pt-0.5 text-indigo-600 dark:text-indigo-400 shrink-0">
                                                {checked ? (
                                                    <CheckSquare className="h-4 w-4" />
                                                ) : (
                                                    <Square className="h-4 w-4 text-slate-400" />
                                                )}
                                            </div>
                                            <div className="min-w-0 flex-1 space-y-1">
                                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                                    {item.question_type && item.question_type !== 'mcq' && (
                                                        <span className="rounded bg-amber-50 dark:bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                                            {t(`qtype.${item.question_type}`)}
                                                        </span>
                                                    )}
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
                                                    {item.is_shared && (
                                                        <span className="rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-700/60 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                                            {t('collab.shared_badge')}
                                                        </span>
                                                    )}
                                                    {item.exam && (
                                                        <span className="text-slate-500 dark:text-slate-400 truncate">
                                                            {item.exam.title}
                                                        </span>
                                                    )}
                                                    <span className="font-mono text-slate-400" dir="ltr">
                                                        b={item.difficulty} · a={item.discrimination}
                                                    </span>
                                                </div>
                                                <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
                                                    {item.stem}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        <div className="flex items-center justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setShowBankPicker(false)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                                {t('teacher.cancel')}
                            </button>
                            <button
                                type="button"
                                disabled={selectedBankIds.length === 0 || attachingBank}
                                onClick={submitAttachBank}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                {t('detail.attach_bank_submit', { count: selectedBankIds.length })}
                            </button>
                        </div>
                    </section>
                )}

                {/* Overview Tab: Full Exam Details + Student Results by Group */}
                {tab === 'overview' && (
                    <div className="space-y-6">
                        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                    {t('detail.exam_details_heading')}
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => setTab('settings')}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    {t('detail.tab_settings')}
                                </button>
                            </div>

                            {exam.description && (
                                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                    {exam.description}
                                </p>
                            )}

                            {/* Configuration Strip */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 border border-slate-100 dark:border-slate-800">
                                    <div className="text-[10px] font-semibold uppercase text-slate-400">
                                        {t('teacher.min_items')} – {t('teacher.max_items')}
                                    </div>
                                    <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5" dir="ltr">
                                        {exam.min_questions}–{exam.max_questions}
                                    </div>
                                </div>
                                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 border border-slate-100 dark:border-slate-800">
                                    <div className="text-[10px] font-semibold uppercase text-slate-400">
                                        {t('teacher.minutes')}
                                    </div>
                                    <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5" dir="ltr">
                                        {exam.time_limit_minutes}
                                    </div>
                                </div>
                                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 border border-slate-100 dark:border-slate-800">
                                    <div className="text-[10px] font-semibold uppercase text-slate-400">
                                        {t('teacher.target_se')}
                                    </div>
                                    <div className="text-sm font-mono font-bold text-slate-900 dark:text-white mt-0.5" dir="ltr">
                                        {exam.target_se}
                                    </div>
                                </div>
                                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 border border-slate-100 dark:border-slate-800">
                                    <div className="text-[10px] font-semibold uppercase text-slate-400">
                                        {t('teacher.initial_theta')}
                                    </div>
                                    <div className="text-sm font-mono font-bold text-slate-900 dark:text-white mt-0.5" dir="ltr">
                                        {exam.initial_theta}
                                    </div>
                                </div>
                                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 border border-slate-100 dark:border-slate-800">
                                    <div className="text-[10px] font-semibold uppercase text-slate-400">
                                        {t('teacher.pass_theta')}
                                    </div>
                                    <div className="text-sm font-mono font-bold text-slate-900 dark:text-white mt-0.5" dir="ltr">
                                        {exam.passing_theta}
                                    </div>
                                </div>
                                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 border border-slate-100 dark:border-slate-800">
                                    <div className="text-[10px] font-semibold uppercase text-slate-400">
                                        {t('teacher.irt_model')}
                                    </div>
                                    <div className="text-sm font-mono font-bold text-indigo-600 dark:text-indigo-400 mt-0.5" dir="ltr">
                                        {exam.adaptive_mode === 'irt_2pl' ? '2PL IRT' : '3PL IRT'}
                                    </div>
                                </div>
                            </div>

                            {/* Performance KPIs */}
                            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 pt-1">
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                                    <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                                        <span>{t('teacher.stat_questions')}</span>
                                        <HelpCircle className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                                    </div>
                                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1" dir="ltr">
                                        {examStats.active_questions_count ?? 0}/{examStats.questions_count ?? 0}
                                    </div>
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                                    <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                                        <span>{t('teacher.stat_pass_rate')}</span>
                                        <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                    </div>
                                    <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1" dir="ltr">
                                        {examStats.pass_rate !== null && examStats.pass_rate !== undefined
                                            ? `${examStats.pass_rate}%`
                                            : '—'}
                                    </div>
                                    <div className="text-[11px] text-slate-400 mt-0.5" dir="ltr">
                                        {examStats.passed_attempts ?? 0}/{examStats.completed_attempts ?? 0}
                                    </div>
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                                    <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                                        <span>{t('teacher.avg_scaled_score')}</span>
                                        <BarChart2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                    </div>
                                    <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1" dir="ltr">
                                        {examStats.avg_score !== null && examStats.avg_score !== undefined ? (
                                            <>
                                                {examStats.avg_score}
                                                <span className="text-xs font-bold text-slate-400 ms-0.5">/100</span>
                                            </>
                                        ) : (
                                            '—'
                                        )}
                                    </div>
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                                    <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                                        <span>{t('teacher.cohort_avg_theta')}</span>
                                        <Compass className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                    </div>
                                    <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white mt-1" dir="ltr">
                                        {examStats.avg_theta !== null && examStats.avg_theta !== undefined
                                            ? examStats.avg_theta >= 0
                                                ? `+${examStats.avg_theta}`
                                                : examStats.avg_theta
                                            : '—'}
                                    </div>
                                </div>
                            </div>
                        </section>

                        {/* Test Information Function (TIF) & Difficulty Coverage Gaps */}
                        <TestInformationChart tifProfile={tifProfile} topics={topics} />

                        {groupResults.filter((g) => !g.is_ungrouped).length > 1 && (
                            <GroupComparisonCard
                                groups={groupResults.filter((g) => !g.is_ungrouped)}
                                title={t('comparison.exam_title')}
                                subtitle={t('comparison.exam_sub')}
                            />
                        )}

                        {renderGroupedStudentResults()}
                    </div>
                )}

                {/* Question Bank Tab */}
                {tab === 'questions' && (
                    <div className="space-y-3">
                        {questions.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                                {t('detail.empty_bank')}
                            </div>
                        ) : (
                            questions.map((q) => (
                                <div
                                    key={q.id}
                                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                                >
                                    <div className="space-y-2 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="rounded-md bg-indigo-50 dark:bg-indigo-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                                                b = {q.difficulty >= 0 ? `+${q.difficulty}` : q.difficulty} ·{' '}
                                                {t(`difficulty.${q.difficulty_label}`)}
                                            </span>
                                            <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                                a = {q.discrimination} · c = {q.guessing}
                                            </span>
                                            <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                                {t(`qtype.${q.question_type ?? 'mcq'}`)}
                                            </span>
                                            {q.topic && (
                                                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                                    {q.topic.name}
                                                </span>
                                            )}
                                            {!q.is_active && (
                                                <span className="rounded bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 uppercase">
                                                    {t('detail.inactive')}
                                                </span>
                                            )}
                                            {(q.open_reports_count ?? 0) > 0 && (
                                                <Link
                                                    href="/teacher/reports"
                                                    className="inline-flex items-center gap-1 rounded bg-rose-100 dark:bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300"
                                                >
                                                    <AlertTriangle className="h-3 w-3" />
                                                    {t('reports.open_badge', { count: q.open_reports_count })}
                                                </Link>
                                            )}
                                        </div>
                                        <RichTextRenderer
                                            text={q.stem}
                                            className="text-sm font-semibold text-slate-900 dark:text-white"
                                        />
                                        <QuestionRichContent
                                            imageUrl={q.image_url}
                                            audioUrl={q.audio_url}
                                            codeSnippet={q.code_snippet}
                                        />
                                        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                                            <span>
                                                {t('detail.correct_option')}:{' '}
                                                <strong>
                                                    <RichTextRenderer
                                                        text={q.correct_display || String(q.correct_option ?? '').toUpperCase()}
                                                        inline
                                                    />
                                                </strong>
                                            </span>
                                            <span>
                                                {t('detail.empirical_p', {
                                                    p: q.empirical_p !== null ? q.empirical_p : '—',
                                                })}{' '}
                                                ({t('detail.responses', { count: q.responses_count })})
                                            </span>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                router.patch(
                                                    `/studio/questions/${q.id}/toggle-shared`,
                                                    {},
                                                    { preserveScroll: true }
                                                )
                                            }
                                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                                q.is_shared
                                                    ? 'border-emerald-200 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                            }`}
                                        >
                                            <Share2 className="h-3.5 w-3.5" />
                                            {q.is_shared ? t('collab.shared_badge') : t('collab.share_btn')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => startEditingQuestion(q)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                        >
                                            <Edit3 className="h-3.5 w-3.5" />
                                            {t('teacher.edit_question')}
                                        </button>
                                        <button
                                            type="button"
                                            aria-label={t('detail.delete_q_confirm')}
                                            title={t('teacher.delete')}
                                            onClick={async () => {
                                                const ok = await confirm({
                                                    title: t('confirm.delete_title'),
                                                    message: t('detail.delete_q_confirm'),
                                                    tone: 'danger',
                                                });
                                                if (ok) {
                                                    router.delete(`/studio/exams/${exam.id}/questions/${q.id}`, {
                                                        preserveScroll: true,
                                                    });
                                                }
                                            }}
                                            className="inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-800/60 min-h-[34px] min-w-[34px] px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                )}

                {/* Author / Edit Question Tab */}
                {tab === 'author' && (
                    <form
                        onSubmit={submitQuestion}
                        className="grid lg:grid-cols-12 gap-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
                    >
                        <div className="lg:col-span-7 space-y-4">
                            <div className="flex items-center justify-between">
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                    {editingQuestion ? t('detail.tab_author_edit') : t('detail.tab_author_new')}
                                </h2>
                                {editingQuestion && (
                                    <button
                                        type="button"
                                        onClick={resetQuestionForm}
                                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                                    >
                                        <X className="h-3.5 w-3.5" /> {t('teacher.cancel')}
                                    </button>
                                )}
                            </div>

                            <QuestionAuthorFields
                                data={qForm.data}
                                onChange={(updater) =>
                                    qForm.setData(
                                        typeof updater === 'function' ? updater(qForm.data) : updater
                                    )
                                }
                                topics={topics}
                                adaptiveMode={exam.adaptive_mode}
                                imagePreview={imagePreview}
                                onImagePreviewChange={setImagePreview}
                                audioPreview={audioPreview}
                                onAudioPreviewChange={setAudioPreview}
                                showMediaUploads={true}
                                errors={qForm.errors}
                                idPrefix="exam_detail_q"
                            />

                            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={qForm.data.is_active}
                                        onChange={(e) => qForm.setData('is_active', e.target.checked)}
                                        className="rounded border-slate-300 text-indigo-600"
                                    />
                                    {t('detail.is_active')}
                                </label>

                                <button
                                    type="submit"
                                    disabled={qForm.processing}
                                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                                >
                                    <Save className="h-4 w-4" />
                                    {editingQuestion ? t('detail.save_question') : t('detail.create_question')}
                                </button>
                            </div>
                        </div>

                        <div className="lg:col-span-5 space-y-4">
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-4">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                                    {t('detail.irt_calibration')}
                                </h3>

                                <div>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                                            {t('detail.difficulty_b')}
                                        </span>
                                        <span className="font-mono text-indigo-700 dark:text-indigo-300">
                                            {Number(qForm.data.difficulty).toFixed(2)}
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="-3"
                                        max="3"
                                        step="0.05"
                                        value={qForm.data.difficulty}
                                        onChange={(e) => qForm.setData('difficulty', parseFloat(e.target.value))}
                                        className="w-full accent-indigo-600"
                                    />
                                </div>

                                <div>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                                            {t('detail.discrimination_a')}
                                        </span>
                                        <span className="font-mono text-indigo-700 dark:text-indigo-300">
                                            {Number(qForm.data.discrimination).toFixed(2)}
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0.4"
                                        max="2.5"
                                        step="0.05"
                                        value={qForm.data.discrimination}
                                        onChange={(e) => qForm.setData('discrimination', parseFloat(e.target.value))}
                                        className="w-full accent-indigo-600"
                                    />
                                </div>

                                <div>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                                            {t('detail.guessing_c')}
                                        </span>
                                        <span className="font-mono text-indigo-700 dark:text-indigo-300">
                                            {exam.adaptive_mode === 'irt_2pl'
                                                ? '0.00 (2PL)'
                                                : Number(qForm.data.guessing).toFixed(2)}
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0"
                                        max="0.35"
                                        step="0.01"
                                        disabled={exam.adaptive_mode === 'irt_2pl'}
                                        value={qForm.data.guessing}
                                        onChange={(e) => qForm.setData('guessing', parseFloat(e.target.value))}
                                        className="w-full accent-indigo-600 disabled:opacity-40"
                                    />
                                </div>
                            </div>

                            <IccCurvePreview
                                difficulty={qForm.data.difficulty}
                                discrimination={qForm.data.discrimination}
                                guessing={qForm.data.guessing}
                                mode={exam.adaptive_mode}
                            />
                        </div>
                    </form>
                )}

                {/* Cohort Attempts Tab */}
                {tab === 'attempts' && (
                    <div className="space-y-6">
                        {groupResults.filter((g) => !g.is_ungrouped).length > 1 && (
                            <GroupComparisonCard
                                groups={groupResults.filter((g) => !g.is_ungrouped)}
                                title={t('comparison.exam_title')}
                                subtitle={t('comparison.exam_sub')}
                            />
                        )}

                        {renderGroupedStudentResults()}

                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    <tr>
                                        <th className="text-start px-6 py-3">{t('detail.candidate')}</th>
                                        <th className="text-start px-4 py-3">{t('dash.col_status')}</th>
                                        <th className="text-start px-4 py-3">{t('dash.col_score')}</th>
                                        <th className="text-start px-4 py-3">{t('dash.col_theta')}</th>
                                        <th className="text-start px-4 py-3">{t('dash.col_items')}</th>
                                        <th className="text-end px-6 py-3">{t('dash.col_action')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {recentAttempts.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                className="px-6 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                                            >
                                                {t('detail.no_attempts')}
                                            </td>
                                        </tr>
                                    ) : (
                                        recentAttempts.map((a) => (
                                            <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                                <td className="px-6 py-3">
                                                    {a.candidate?.id ? (
                                                        <Link
                                                            href={`/teacher/students/${a.candidate.id}`}
                                                            className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
                                                        >
                                                            {a.candidate.name}
                                                        </Link>
                                                    ) : (
                                                        <div className="font-semibold text-slate-900 dark:text-white">
                                                            {a.candidate?.name}
                                                        </div>
                                                    )}
                                                    <div className="text-xs text-slate-400" dir="ltr">{a.candidate?.email}</div>
                                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                        {(a.integrity_risk_score ?? 0) > 0 && (
                                                            <span
                                                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold font-mono ${
                                                                    a.integrity_risk_score >= 70
                                                                        ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                                                        : a.integrity_risk_score >= 35
                                                                          ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                                                }`}
                                                                dir="ltr"
                                                            >
                                                                <ShieldCheck className="h-2.5 w-2.5" />
                                                                {t('pro.risk_short')}: {a.integrity_risk_score}
                                                            </span>
                                                        )}
                                                        {(a.rapid_guess_count ?? 0) > 0 && (
                                                            <span
                                                                className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 font-mono"
                                                                dir="ltr"
                                                            >
                                                                <Zap className="h-2.5 w-2.5" />
                                                                {a.rapid_guess_count}
                                                            </span>
                                                        )}
                                                        {(a.snapshots_count ?? 0) > 0 && (
                                                            <span
                                                                className="inline-flex items-center gap-1 rounded-full bg-indigo-100 dark:bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 font-mono"
                                                                dir="ltr"
                                                            >
                                                                <Camera className="h-2.5 w-2.5" />
                                                                {a.snapshots_count}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-xs">
                                                    {a.status === 'in_progress' ? (
                                                        <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                                            {t('status.in_progress')}
                                                        </span>
                                                    ) : a.passed ? (
                                                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                                            <CheckCircle2 className="h-3.5 w-3.5" />{' '}
                                                            {t('dash.passed_badge')}
                                                        </span>
                                                    ) : (
                                                        <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                                            {t('results.failed')}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-100" dir="ltr">
                                                    {a.final_score !== null ? `${a.final_score}/100` : '—'}
                                                </td>
                                                <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300" dir="ltr">
                                                    {a.current_theta} ± {a.current_se}
                                                </td>
                                                <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300" dir="ltr">
                                                    {a.correct_count}/{a.questions_answered}
                                                </td>
                                                <td className="px-6 py-3 text-end">
                                                    {a.status !== 'in_progress' && (
                                                        <Link
                                                            href={`/attempts/${a.id}/results`}
                                                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                                        >
                                                            <Activity className="h-3.5 w-3.5" />{' '}
                                                            {t('dash.view_report')}
                                                        </Link>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                    </div>
                )}

                {/* Adaptive Settings Tab */}
                {tab === 'settings' && (
                    <form
                        onSubmit={saveExamSettings}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5"
                    >
                        <ExamPresetsBar
                            onApply={(values) =>
                                examForm.setData((prev) => ({
                                    ...prev,
                                    ...values,
                                }))
                            }
                        />

                        {/* Section 1: Essentials & Timing */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setOpenSettingsEssentials((v) => !v)}
                                className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-slate-50/70 dark:bg-slate-800/50 text-start text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <span>{t('studio.section_essentials')}</span>
                                {openSettingsEssentials ? (
                                    <ChevronUp className="h-4 w-4" />
                                ) : (
                                    <ChevronDown className="h-4 w-4" />
                                )}
                            </button>
                            {openSettingsEssentials && (
                                <div className="p-4 space-y-4">
                                    <div className="grid sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.exam_title')}
                                            </label>
                                            <input
                                                type="text"
                                                value={examForm.data.title}
                                                onChange={(e) => examForm.setData('title', e.target.value)}
                                                className={inputClass}
                                                required
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.primary_domain')}
                                            </label>
                                            <select
                                                value={examForm.data.topic_id}
                                                onChange={(e) => examForm.setData('topic_id', e.target.value)}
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
                                            value={examForm.data.description}
                                            onChange={(e) => examForm.setData('description', e.target.value)}
                                            className={inputClass}
                                            required
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.status')}
                                            </label>
                                            <select
                                                value={examForm.data.status}
                                                onChange={(e) => examForm.setData('status', e.target.value)}
                                                className={inputClass}
                                            >
                                                <option value="published">{t('status.published')}</option>
                                                <option value="draft">{t('status.draft')}</option>
                                                <option value="archived">{t('status.archived')}</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('visibility.label')}
                                            </label>
                                            <select
                                                value={examForm.data.visibility}
                                                onChange={(e) => examForm.setData('visibility', e.target.value)}
                                                className={inputClass}
                                            >
                                                <option value="public">{t('visibility.public')}</option>
                                                <option value="groups_only">{t('visibility.groups_only')}</option>
                                                <option value="unlisted">{t('visibility.unlisted')}</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.minutes')}
                                            </label>
                                            <input
                                                type="number"
                                                value={examForm.data.time_limit_minutes}
                                                onChange={(e) =>
                                                    examForm.setData('time_limit_minutes', e.target.value)
                                                }
                                                className={inputClass}
                                            />
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-5 pt-1">
                                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={examForm.data.show_feedback_immediately}
                                                onChange={(e) =>
                                                    examForm.setData('show_feedback_immediately', e.target.checked)
                                                }
                                                className="rounded border-slate-300 text-indigo-600"
                                            />
                                            {t('teacher.diagnostic_mode')}
                                        </label>

                                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(examForm.data.practice_enabled)}
                                                onChange={(e) =>
                                                    examForm.setData('practice_enabled', e.target.checked)
                                                }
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
                                onClick={() => setOpenSettingsAdaptive((v) => !v)}
                                className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-slate-50/70 dark:bg-slate-800/50 text-start text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <span>{t('studio.section_adaptive')}</span>
                                <span className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                                    <span>
                                        {examForm.data.adaptive_mode === 'irt_2pl' ? '2PL' : '3PL'} ·{' '}
                                        {examForm.data.min_questions}–{examForm.data.max_questions} · SE{' '}
                                        {examForm.data.target_se}
                                    </span>
                                    {openSettingsAdaptive || hasAdaptiveErrors ? (
                                        <ChevronUp className="h-4 w-4" />
                                    ) : (
                                        <ChevronDown className="h-4 w-4" />
                                    )}
                                </span>
                            </button>
                            {(openSettingsAdaptive || hasAdaptiveErrors) && (
                                <div className="p-4 space-y-4">
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.irt_model')}
                                            </label>
                                            <select
                                                value={examForm.data.adaptive_mode}
                                                onChange={(e) =>
                                                    examForm.setData('adaptive_mode', e.target.value)
                                                }
                                                className={inputClass}
                                            >
                                                <option value="irt_3pl">3PL IRT</option>
                                                <option value="irt_2pl">2PL IRT</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.min_items')}
                                            </label>
                                            <input
                                                type="number"
                                                value={examForm.data.min_questions}
                                                onChange={(e) =>
                                                    examForm.setData('min_questions', e.target.value)
                                                }
                                                className={inputClass}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.max_items')}
                                            </label>
                                            <input
                                                type="number"
                                                value={examForm.data.max_questions}
                                                onChange={(e) =>
                                                    examForm.setData('max_questions', e.target.value)
                                                }
                                                className={inputClass}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.target_se')}
                                            </label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={examForm.data.target_se}
                                                onChange={(e) => examForm.setData('target_se', e.target.value)}
                                                className={inputClass}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.initial_theta')}
                                            </label>
                                            <input
                                                type="number"
                                                step="0.05"
                                                value={examForm.data.initial_theta}
                                                onChange={(e) =>
                                                    examForm.setData('initial_theta', e.target.value)
                                                }
                                                className={inputClass}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('teacher.pass_theta')}
                                            </label>
                                            <input
                                                type="number"
                                                step="0.05"
                                                value={examForm.data.passing_theta}
                                                onChange={(e) =>
                                                    examForm.setData('passing_theta', e.target.value)
                                                }
                                                className={inputClass}
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                    {t('strategy.label')}
                                                </label>
                                                <select
                                                    value={examForm.data.selection_strategy}
                                                    onChange={(e) =>
                                                        examForm.setData('selection_strategy', e.target.value)
                                                    }
                                                    className={inputClass}
                                                >
                                                    <option value="deterministic">{t('strategy.deterministic')}</option>
                                                    <option value="randomesque">{t('strategy.randomesque')}</option>
                                                    <option value="random">{t('strategy.random')}</option>
                                                </select>
                                                <p className="text-[11px] text-slate-400 mt-1">
                                                    {t(`strategy.hint_${examForm.data.selection_strategy}`)}
                                                </p>
                                            </div>

                                            {examForm.data.selection_strategy === 'randomesque' && (
                                                <div>
                                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                        {t('strategy.randomesque_k')}
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min={2}
                                                        max={10}
                                                        value={examForm.data.randomesque_k}
                                                        onChange={(e) =>
                                                            examForm.setData('randomesque_k', e.target.value)
                                                        }
                                                        className={inputClass}
                                                    />
                                                    <p className="text-[11px] text-slate-400 mt-1">
                                                        {t('strategy.randomesque_k_hint')}
                                                    </p>
                                                </div>
                                            )}
                                        </div>

                                        <ContentBlueprintEditor
                                            value={examForm.data.content_blueprint}
                                            onChange={(next) => examForm.setData('content_blueprint', next)}
                                            topics={topics}
                                            maxQuestions={examForm.data.max_questions}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Section 3: Schedule, Access & Proctoring */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setOpenSettingsAccess((v) => !v)}
                                className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-slate-50/70 dark:bg-slate-800/50 text-start text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <span>{t('studio.section_security')}</span>
                                {openSettingsAccess || hasAccessErrors ? (
                                    <ChevronUp className="h-4 w-4" />
                                ) : (
                                    <ChevronDown className="h-4 w-4" />
                                )}
                            </button>
                            {(openSettingsAccess || hasAccessErrors) && (
                                <div className="p-4 space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('exam_policy.starts_at')}
                                            </label>
                                            <input
                                                type="datetime-local"
                                                value={examForm.data.starts_at}
                                                onChange={(e) => examForm.setData('starts_at', e.target.value)}
                                                className={inputClass}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('exam_policy.closes_at')}
                                            </label>
                                            <input
                                                type="datetime-local"
                                                value={examForm.data.closes_at}
                                                onChange={(e) => examForm.setData('closes_at', e.target.value)}
                                                className={inputClass}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('exam_policy.max_attempts')}
                                            </label>
                                            <input
                                                type="number"
                                                min={1}
                                                max={50}
                                                value={examForm.data.max_attempts}
                                                onChange={(e) => examForm.setData('max_attempts', e.target.value)}
                                                className={inputClass}
                                                placeholder={t('exam_policy.unlimited')}
                                            />
                                        </div>
                                    </div>

                                    <ExamIntegritySettingsFields
                                        data={examForm.data}
                                        setData={examForm.setData}
                                        errors={examForm.errors}
                                    />
                                </div>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-3">
                                {exam.is_primary_owner && (
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            const ok = await confirm({
                                                title: t('confirm.delete_title'),
                                                message: t('teacher.delete_confirm', { title: exam.title }),
                                                tone: 'danger',
                                            });
                                            if (ok) {
                                                router.delete(`/studio/exams/${exam.id}`);
                                            }
                                        }}
                                        className="rounded-xl border border-rose-200 dark:border-rose-800/60 px-4 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                    >
                                        {t('teacher.delete_exam')}
                                    </button>
                                )}
                                <button
                                    type="submit"
                                    disabled={examForm.processing}
                                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                                >
                                    <Save className="h-4 w-4" />
                                    {t('detail.save_settings')}
                                </button>
                            </div>
                        </div>
                    </form>
                )}

                {tab === 'settings' && (
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <UserPlus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                    {t('collab.exam_title')}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('collab.exam_sub')}
                                </p>
                            </div>
                            {exam.creator && (
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('collab.primary_owner')}:{' '}
                                    <strong className="text-slate-800 dark:text-slate-100">{exam.creator.name}</strong>
                                </span>
                            )}
                        </div>

                        {exam.is_primary_owner && (
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    collaboratorForm.post(`/studio/exams/${exam.id}/collaborators`, {
                                        preserveScroll: true,
                                        onSuccess: () => collaboratorForm.reset(),
                                    });
                                }}
                                className="flex flex-wrap items-center gap-2"
                            >
                                <select
                                    value={collaboratorForm.data.user_id}
                                    onChange={(e) => collaboratorForm.setData({ user_id: e.target.value, email: '' })}
                                    className="w-full sm:w-auto sm:min-w-[220px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                                >
                                    <option value="">{t('collab.select_teacher')}</option>
                                    {availableTeachers.map((tch) => (
                                        <option key={tch.id} value={String(tch.id)}>
                                            {tch.name} ({tch.email})
                                        </option>
                                    ))}
                                </select>
                                <input
                                    type="email"
                                    dir="ltr"
                                    value={collaboratorForm.data.email}
                                    onChange={(e) => collaboratorForm.setData({ email: e.target.value, user_id: '' })}
                                    placeholder={t('collab.or_email')}
                                    className="w-full sm:w-auto sm:min-w-[200px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                                />
                                <button
                                    type="submit"
                                    disabled={
                                        collaboratorForm.processing ||
                                        (!collaboratorForm.data.user_id && !collaboratorForm.data.email.trim())
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                                >
                                    <UserPlus className="h-3.5 w-3.5" />
                                    {t('collab.add_btn')}
                                </button>
                            </form>
                        )}

                        {collaborators.length === 0 ? (
                            <p className="text-xs text-slate-400">{t('collab.none')}</p>
                        ) : (
                            <div className="flex flex-wrap gap-2">
                                {collaborators.map((c) => (
                                    <div
                                        key={c.id}
                                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs"
                                    >
                                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                                            {c.name}
                                        </span>
                                        <span className="text-slate-400 font-mono text-[11px]">{c.email}</span>
                                        {exam.is_primary_owner && (
                                            <button
                                                type="button"
                                                aria-label={t('collab.remove_confirm', { name: c.name })}
                                                onClick={async () => {
                                                    const ok = await confirm({
                                                        title: t('confirm.delete_title'),
                                                        message: t('collab.remove_confirm', { name: c.name }),
                                                        tone: 'danger',
                                                    });
                                                    if (ok) {
                                                        router.delete(`/studio/exams/${exam.id}/collaborators/${c.id}`, {
                                                            preserveScroll: true,
                                                        });
                                                    }
                                                }}
                                                className="rounded p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-700 cursor-pointer"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {tab === 'settings' && (
                    <AccommodationsCard
                        mode="exam"
                        exam={exam}
                        accommodations={accommodations}
                        availableStudents={availableStudents}
                    />
                )}

                {tab === 'settings' && (
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <Ticket className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                    {t('pro.vouchers_title')}
                                    {!canVouchers && (
                                        <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                            PRO
                                        </span>
                                    )}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t('pro.vouchers_sub')}
                                </p>
                            </div>

                            {canVouchers && vouchers.length > 0 && (
                                <a
                                    href={`/studio/exams/${exam.id}/vouchers/export`}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                                >
                                    <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                    {t('pro.vouchers_export_csv')}
                                </a>
                            )}
                        </div>

                        <ProFeatureGate
                            allowed={canVouchers}
                            title={t('pro.vouchers_title')}
                            description={t('pro.locked_vouchers')}
                            planLabel="Teacher Pro"
                        >
                            <form onSubmit={submitGenerateVouchers} className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('pro.voucher_qty')}
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        dir="ltr"
                                        value={voucherForm.data.quantity}
                                        onChange={(e) => voucherForm.setData('quantity', Number(e.target.value))}
                                        className={inputClass}
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('pro.voucher_max_uses')}
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={500}
                                        dir="ltr"
                                        value={voucherForm.data.max_uses}
                                        onChange={(e) => voucherForm.setData('max_uses', Number(e.target.value))}
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('pro.voucher_prefix')}
                                    </label>
                                    <input
                                        type="text"
                                        maxLength={8}
                                        dir="ltr"
                                        value={voucherForm.data.prefix}
                                        onChange={(e) => voucherForm.setData('prefix', e.target.value.toUpperCase())}
                                        className={`${inputClass} font-mono uppercase`}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('pro.voucher_price')}
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        dir="ltr"
                                        value={voucherForm.data.price}
                                        onChange={(e) => voucherForm.setData('price', e.target.value)}
                                        placeholder="25.00"
                                        className={`${inputClass} font-mono`}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('pro.voucher_label')}
                                    </label>
                                    <input
                                        type="text"
                                        value={voucherForm.data.label}
                                        onChange={(e) => voucherForm.setData('label', e.target.value)}
                                        placeholder={t('pro.voucher_label_placeholder')}
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <button
                                        type="submit"
                                        disabled={voucherForm.processing}
                                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        {t('pro.voucher_generate_btn')}
                                    </button>
                                </div>
                            </form>
                        </ProFeatureGate>

                        {vouchers.length > 0 && (
                            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                                <table className="w-full text-xs">
                                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        <tr>
                                            <th className="px-3.5 py-2.5 text-start">{t('pro.voucher_col_code')}</th>
                                            <th className="px-3.5 py-2.5 text-start">{t('pro.voucher_label')}</th>
                                            <th className="px-3.5 py-2.5 text-start">{t('pro.voucher_col_uses')}</th>
                                            <th className="px-3.5 py-2.5 text-start">{t('teacher.status')}</th>
                                            <th className="px-3.5 py-2.5 text-end">{t('dash.col_action')}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {vouchers.map((v) => (
                                            <tr key={v.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                                                <td className="px-3.5 py-2.5 font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                                                    {v.code}
                                                </td>
                                                <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                                                    {v.label || '—'}
                                                    {v.price !== null && v.price !== undefined && (
                                                        <span className="ms-1.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400" dir="ltr">
                                                            ({Number(v.price).toFixed(2)} {v.currency})
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3.5 py-2.5 font-mono text-slate-700 dark:text-slate-200" dir="ltr">
                                                    {v.uses_count}/{v.max_uses}
                                                </td>
                                                <td className="px-3.5 py-2.5">
                                                    <span
                                                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                            v.is_redeemable
                                                                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                                        }`}
                                                    >
                                                        {v.is_active ? (v.is_redeemable ? t('students.active_badge') : t('pro.voucher_redeemed')) : t('pro.voucher_revoked')}
                                                    </span>
                                                </td>
                                                <td className="px-3.5 py-2.5 text-end space-x-2 rtl:space-x-reverse">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            router.patch(
                                                                `/studio/exams/${exam.id}/vouchers/${v.id}/toggle`,
                                                                {},
                                                                { preserveScroll: true }
                                                            )
                                                        }
                                                        className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                                    >
                                                        {v.is_active ? t('pro.voucher_revoke') : t('pro.voucher_activate')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            const ok = await confirm({
                                                                title: t('confirm.delete_title'),
                                                                message: t('pro.delete_voucher_confirm', { code: v.code }),
                                                                tone: 'danger',
                                                            });
                                                            if (ok) {
                                                                router.delete(`/studio/exams/${exam.id}/vouchers/${v.id}`, {
                                                                    preserveScroll: true,
                                                                });
                                                            }
                                                        }}
                                                        className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                                                    >
                                                        {t('teacher.delete')}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                )}
                </div>

                <PrintReportShell
                    reportType={t('report.type_exam')}
                    title={exam.title}
                    subtitle={exam.description || null}
                    teacherBranding={teacherBranding}
                    meta={[
                        { label: t('teacher.status'), value: t(`status.${exam.status}`) },
                        { label: t('teacher.irt_model'), value: exam.adaptive_mode === 'irt_2pl' ? '2PL IRT' : '3PL IRT', ltr: true },
                        { label: t('detail.topic'), value: exam.topic?.name ?? t('dash.general') },
                        { label: `${t('teacher.min_items')}–${t('teacher.max_items')}`, value: `${exam.min_questions}–${exam.max_questions}`, ltr: true },
                        { label: t('teacher.minutes'), value: exam.time_limit_minutes, ltr: true },
                        {
                            label: t('exam_policy.max_attempts'),
                            value: exam.max_attempts ? String(exam.max_attempts) : t('exam_policy.unlimited'),
                            ltr: Boolean(exam.max_attempts),
                        },
                    ]}
                >
                    <PrintKpiGrid
                        items={[
                            {
                                label: t('teacher.stat_questions'),
                                value: `${examStats.active_questions_count ?? 0}/${examStats.questions_count ?? 0}`,
                                ltr: true,
                            },
                            {
                                label: t('teacher.stat_pass_rate'),
                                value:
                                    examStats.pass_rate !== null && examStats.pass_rate !== undefined
                                        ? `${examStats.pass_rate}%`
                                        : '—',
                                toneClass: 'text-emerald-700',
                                ltr: true,
                                sub: `${examStats.passed_attempts ?? 0}/${examStats.completed_attempts ?? 0}`,
                                subLtr: true,
                            },
                            {
                                label: t('teacher.avg_scaled_score'),
                                value:
                                    examStats.avg_score !== null && examStats.avg_score !== undefined
                                        ? `${examStats.avg_score}/100`
                                        : '—',
                                toneClass: 'text-indigo-700',
                                ltr: true,
                            },
                            {
                                label: t('teacher.cohort_avg_theta'),
                                value:
                                    examStats.avg_theta !== null && examStats.avg_theta !== undefined
                                        ? examStats.avg_theta >= 0
                                            ? `+${examStats.avg_theta}`
                                            : examStats.avg_theta
                                        : '—',
                                ltr: true,
                            },
                        ]}
                    />

                    {groupResults.filter((g) => !g.is_ungrouped).length > 1 && (
                        <section className="print-avoid-break">
                            <PrintSectionHeading title={t('comparison.exam_title')} />
                            <table className="w-full border-collapse border border-slate-300 text-[11px]">
                                <thead className="bg-slate-100 text-slate-700 font-bold">
                                    <tr>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('comparison.col_group')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('comparison.col_students')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('comparison.col_attempts')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('teacher.pass_rate')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('teacher.avg_score')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('teacher.avg_theta')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {groupResults
                                        .filter((g) => !g.is_ungrouped)
                                        .map((grp) => (
                                            <tr key={grp.id}>
                                                <td className="border border-slate-300 px-3 py-1.5 font-semibold">
                                                    {grp.name} {grp.code ? `(${grp.code})` : ''}
                                                </td>
                                                <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                                    {grp.total_students}
                                                </td>
                                                <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                                    {grp.completed_students}
                                                </td>
                                                <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold text-emerald-700" dir="ltr">
                                                    {grp.pass_rate !== null && grp.pass_rate !== undefined ? `${grp.pass_rate}%` : '—'}
                                                </td>
                                                <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold" dir="ltr">
                                                    {grp.avg_score !== null && grp.avg_score !== undefined ? `${grp.avg_score}/100` : '—'}
                                                </td>
                                                <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                                    {grp.avg_theta !== null && grp.avg_theta !== undefined
                                                        ? grp.avg_theta >= 0
                                                            ? `+${grp.avg_theta}`
                                                            : grp.avg_theta
                                                        : '—'}
                                                </td>
                                            </tr>
                                        ))}
                                </tbody>
                            </table>
                        </section>
                    )}

                    {groupResults.map((grp) => {
                        const studentResults = grp.student_results ?? [];
                        if (studentResults.length === 0) return null;
                        const pct =
                            grp.total_students > 0
                                ? Math.round((grp.completed_students / grp.total_students) * 100)
                                : 0;

                        return (
                            <section key={grp.id} className="space-y-2">
                                <PrintSectionHeading
                                    title={grp.is_ungrouped ? t('detail.ungrouped_students') : `${grp.name}${grp.code ? ` (${grp.code})` : ''}`}
                                    subtitle={`${t('teacher.completion_ratio', {
                                        done: grp.completed_students,
                                        total: grp.total_students,
                                        pct,
                                    })}${grp.avg_score !== null && grp.avg_score !== undefined ? ` · ${t('detail.group_avg_score', { score: grp.avg_score })}` : ''}`}
                                />
                                <table className="w-full border-collapse border border-slate-300 text-[11px]">
                                    <thead className="bg-slate-100 text-slate-700 font-bold">
                                        <tr>
                                            <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('detail.candidate')}</th>
                                            <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_status')}</th>
                                            <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_score')}</th>
                                            <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_theta')}</th>
                                            <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_items')}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {studentResults.map((sr) => (
                                            <tr key={sr.student_id}>
                                                <td className="border border-slate-300 px-2.5 py-1.5">
                                                    <span className="font-semibold">{sr.name}</span>{' '}
                                                    <span className="text-[10px] text-slate-500" dir="ltr">
                                                        ({sr.email})
                                                    </span>
                                                </td>
                                                <td className="border border-slate-300 px-2.5 py-1.5">
                                                    {sr.status === 'not_started' ? (
                                                        <PrintStatusBadge tone="neutral" label={t('student_detail.not_started')} />
                                                    ) : sr.status === 'in_progress' ? (
                                                        <PrintStatusBadge tone="progress" label={t('status.in_progress')} />
                                                    ) : sr.passed ? (
                                                        <PrintStatusBadge tone="pass" label={t('dash.passed_badge')} />
                                                    ) : (
                                                        <PrintStatusBadge tone="fail" label={t('results.failed')} />
                                                    )}
                                                </td>
                                                <td className="border border-slate-300 px-2.5 py-1.5 font-bold" dir="ltr">
                                                    {sr.final_score !== null && sr.final_score !== undefined ? `${sr.final_score}/100` : '—'}
                                                </td>
                                                <td className="border border-slate-300 px-2.5 py-1.5 font-mono" dir="ltr">
                                                    {sr.current_theta !== null && sr.current_theta !== undefined
                                                        ? `${sr.current_theta} ± ${sr.current_se}`
                                                        : '—'}
                                                </td>
                                                <td className="border border-slate-300 px-2.5 py-1.5 font-mono" dir="ltr">
                                                    {sr.questions_answered !== null && sr.questions_answered !== undefined
                                                        ? `${sr.correct_count}/${sr.questions_answered}`
                                                        : '—'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </section>
                        );
                    })}
                </PrintReportShell>
            </TeacherSidebar>
        </AppLayout>
    );
}
