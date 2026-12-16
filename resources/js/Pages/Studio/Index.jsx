import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    BarChart2,
    BookOpen,
    CheckCircle2,
    Copy,
    Edit3,
    FlaskConical,
    FolderKanban,
    HelpCircle,
    Plus,
    Save,
    Search,
    Settings2,
    Trash2,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import ContentBlueprintEditor from '../../Components/Teacher/ContentBlueprintEditor';
import DiagnosticsTab from '../../Components/Teacher/DiagnosticsTab';
import ExamIntegritySettingsFields from '../../Components/Teacher/ExamIntegritySettingsFields';
import GradingQueueTab from '../../Components/Teacher/GradingQueueTab';
import LiveSessionsTab from '../../Components/Teacher/LiveSessionsTab';
import ProAcademySuiteTab from '../../Components/Teacher/ProAcademySuiteTab';
import QuestionBankTab from '../../Components/Teacher/QuestionBankTab';
import QuestionReportsTab from '../../Components/Teacher/QuestionReportsTab';
import ResultsAnalyticsTab from '../../Components/Teacher/ResultsAnalyticsTab';
import TeacherSidebar from '../../Components/Teacher/TeacherSidebar';
import ThetaDistributionChart from '../../Components/Teacher/ThetaDistributionChart';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

function toDatetimeLocal(iso) {
    if (!iso) {
        return '';
    }
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return '';
    }
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function StudioIndex({
    initialTab = 'overview',
    exams = [],
    topics = [],
    teacherStats = {},
    questionBank = [],
    questionReports = [],
    gradingQueue = [],
    studentAttempts = [],
    thetaDistribution = [],
    groupComparison = [],
    groups = [],
    liveSessions = [],
    proSuite = {},
}) {
    const { t } = usePreferences();
    const confirm = useConfirm();

    const [activeTab, setActiveTab] = useState(initialTab);
    const [showForm, setShowForm] = useState(false);

    useEffect(() => {
        setActiveTab(initialTab);
    }, [initialTab]);

    const selectSection = (sectionId) => {
        setActiveTab(sectionId);
        if (typeof window !== 'undefined') {
            const nextPath = sectionId === 'overview' ? '/teacher' : `/teacher/${sectionId}`;
            window.history.replaceState({}, '', nextPath);
        }
    };
    const [editingExam, setEditingExam] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [topicFilter, setTopicFilter] = useState('all');

    const { data, setData, post, put, processing, errors, reset, clearErrors } = useForm({
        title: '',
        topic_id: topics[0]?.id ?? '',
        description: '',
        status: 'published',
        visibility: 'public',
        adaptive_mode: 'irt_3pl',
        selection_strategy: 'deterministic',
        randomesque_k: 3,
        content_blueprint: [],
        min_questions: 5,
        max_questions: 10,
        target_se: 0.55,
        initial_theta: 0.0,
        passing_theta: 0.25,
        time_limit_minutes: 15,
        starts_at: '',
        closes_at: '',
        max_attempts: '',
        show_feedback_immediately: true,
        practice_enabled: false,
        shuffle_options: false,
        proctoring_enabled: false,
        require_fullscreen: false,
        max_violations: '',
        access_pin: '',
        hide_results_until_close: false,
        require_webcam: false,
        webcam_interval_seconds: 60,
        requires_voucher: false,
        access_price: '',
        access_currency: 'USD',
        auto_reminders_enabled: true,
    });

    const filteredExams = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return exams.filter((ex) => {
            const matchesStatus = statusFilter === 'all' || ex.status === statusFilter;
            const matchesTopic = topicFilter === 'all' || String(ex.topic_id ?? '') === topicFilter;
            const matchesQuery =
                !q ||
                ex.title.toLowerCase().includes(q) ||
                (ex.description ?? '').toLowerCase().includes(q) ||
                (ex.topic?.name ?? '').toLowerCase().includes(q);
            return matchesStatus && matchesTopic && matchesQuery;
        });
    }, [exams, searchQuery, statusFilter, topicFilter]);

    const openCreate = () => {
        setEditingExam(null);
        reset();
        setData({
            title: '',
            topic_id: topics[0]?.id ?? '',
            description: '',
            status: 'published',
            visibility: 'public',
            adaptive_mode: 'irt_3pl',
            selection_strategy: 'deterministic',
            randomesque_k: 3,
            content_blueprint: [],
            min_questions: 5,
            max_questions: 10,
            target_se: 0.55,
            initial_theta: 0.0,
            passing_theta: 0.25,
            time_limit_minutes: 15,
            starts_at: '',
            closes_at: '',
            max_attempts: '',
            show_feedback_immediately: true,
            practice_enabled: false,
            shuffle_options: false,
            proctoring_enabled: false,
            require_fullscreen: false,
            max_violations: '',
            access_pin: '',
            hide_results_until_close: false,
            require_webcam: false,
            webcam_interval_seconds: 60,
            requires_voucher: false,
            access_price: '',
            access_currency: 'USD',
            auto_reminders_enabled: true,
        });
        clearErrors();
        selectSection('exams');
        setShowForm(true);
    };

    const openEdit = (exam) => {
        setEditingExam(exam);
        clearErrors();
        setData({
            title: exam.title,
            topic_id: exam.topic_id ?? '',
            description: exam.description,
            status: exam.status,
            visibility: exam.visibility ?? 'public',
            adaptive_mode: exam.adaptive_mode,
            selection_strategy: exam.selection_strategy ?? 'deterministic',
            randomesque_k: exam.randomesque_k ?? 3,
            content_blueprint: Array.isArray(exam.content_blueprint) ? exam.content_blueprint : [],
            min_questions: exam.min_questions,
            max_questions: exam.max_questions,
            target_se: exam.target_se,
            initial_theta: exam.initial_theta ?? 0.0,
            passing_theta: exam.passing_theta,
            time_limit_minutes: exam.time_limit_minutes,
            starts_at: toDatetimeLocal(exam.starts_at),
            closes_at: toDatetimeLocal(exam.closes_at),
            max_attempts: exam.max_attempts ?? '',
            show_feedback_immediately: Boolean(exam.show_feedback_immediately),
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
        selectSection('exams');
        setShowForm(true);
    };

    const submitForm = (e) => {
        e.preventDefault();
        if (editingExam) {
            put(`/studio/exams/${editingExam.id}`, {
                preserveScroll: true,
                onSuccess: () => {
                    setShowForm(false);
                    setEditingExam(null);
                    reset();
                },
            });
        } else {
            post('/studio/exams', {
                onSuccess: () => {
                    reset();
                    setShowForm(false);
                },
            });
        }
    };

    const changeStatus = (examId, status) => {
        router.patch(`/studio/exams/${examId}/status`, { status }, { preserveScroll: true });
    };

    const duplicateExam = (exam) => {
        router.post(`/studio/exams/${exam.id}/duplicate`, {}, { preserveScroll: true });
    };

    const handleDelete = async (exam) => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('teacher.delete_confirm', { title: exam.title }),
            tone: 'danger',
        });
        if (ok) {
            router.delete(`/studio/exams/${exam.id}`, { preserveScroll: true });
        }
    };

    const sectionHeaders = {
        overview: {
            eyebrow: t('teacher.section_workspace'),
            title: t('teacher.heading'),
            sub: t('teacher.sub'),
        },
        exams: {
            eyebrow: t('teacher.section_authoring'),
            title: t('teacher.nav_exams'),
            sub: t('teacher.sub_exams'),
        },
        questions: {
            eyebrow: t('teacher.section_authoring'),
            title: t('teacher.nav_qbank'),
            sub: t('teacher.sub_qbank'),
        },
        grading: {
            eyebrow: t('teacher.section_authoring'),
            title: t('grading.title'),
            sub: t('grading.subtitle'),
        },
        results: {
            eyebrow: t('teacher.section_workspace'),
            title: t('teacher.nav_results'),
            sub: t('teacher.sub_results'),
        },
        live: {
            eyebrow: t('teacher.section_workspace'),
            title: t('live.title'),
            sub: t('live.sub'),
        },
        diagnostics: {
            eyebrow: t('teacher.section_authoring'),
            title: t('teacher.diag_heading'),
            sub: t('teacher.diag_sub'),
        },
        reports: {
            eyebrow: t('teacher.section_authoring'),
            title: t('teacher.nav_reports'),
            sub: t('reports.sub'),
        },
        pro: {
            eyebrow: t('teacher.section_teaching'),
            title: t('pro.suite_title'),
            sub: t('pro.suite_sub'),
        },
    };

    const currentHeader = sectionHeaders[activeTab] || sectionHeaders.overview;

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none';
    const compactInputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none';

    return (
        <AppLayout>
            <Head title={t('teacher.title')} />

            <TeacherSidebar
                activeSection={activeTab}
                onSelectSection={selectSection}
                counts={{
                    exams: exams.length,
                    questions: questionBank.length,
                    attempts: studentAttempts.length,
                    live: teacherStats.live_sessions_count ?? liveSessions.length,
                    flagged: teacherStats.flagged_questions ?? 0,
                    pending_grading:
                        teacherStats.pending_grading_count ??
                        gradingQueue.filter((i) => i.grading_status === 'pending').length,
                    open_reports:
                        teacherStats.open_reports_count ??
                        questionReports.filter((r) => r.status === 'open').length,
                    students: teacherStats.managed_students_count ?? 0,
                    groups: teacherStats.groups_count ?? 0,
                }}
            >
                {/* Section Header */}
                <div
                    className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-5 shadow-sm ${
                        activeTab === 'results' ? 'print:hidden' : ''
                    }`}
                >
                    <div>
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                            <FlaskConical className="h-3.5 w-3.5" />
                            {currentHeader.eyebrow}
                        </div>
                        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                            {currentHeader.title}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                            {currentHeader.sub}
                        </p>
                    </div>

                    {activeTab === 'exams' && (
                        <Link
                            href="/teacher/exams/create"
                            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
                        >
                            <Plus className="h-4 w-4" />
                            {t('teacher.new_exam')}
                        </Link>
                    )}
                </div>

                {/* OVERVIEW TAB */}
                {activeTab === 'overview' && (
                    <div className="space-y-6">
                        {/* KPI Strip */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                                <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                                    <span>{t('teacher.stat_total')}</span>
                                    <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                </div>
                                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                                    {teacherStats.total_exams ?? 0}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t('admin.kpi_exams_sub', {
                                        published: teacherStats.published_exams ?? 0,
                                        draft: teacherStats.draft_exams ?? 0,
                                        archived: teacherStats.archived_exams ?? 0,
                                    })}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                                <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                                    <span>{t('teacher.stat_questions')}</span>
                                    <HelpCircle className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                                </div>
                                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                                    {teacherStats.total_questions ?? 0}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t('teacher.active_flagged_sub', {
                                        active: teacherStats.active_questions ?? 0,
                                        flagged: teacherStats.flagged_questions ?? 0,
                                    })}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                                <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                                    <span>{t('teacher.stat_attempts')}</span>
                                    <Users className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                </div>
                                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                                    {teacherStats.total_attempts ?? 0}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t('teacher.in_progress_count', { count: teacherStats.in_progress_attempts ?? 0 })}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                                <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                                    <span>{t('teacher.stat_pass_rate')}</span>
                                    <BarChart2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                </div>
                                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                                    {teacherStats.avg_pass_rate !== null && teacherStats.avg_pass_rate !== undefined
                                        ? `${teacherStats.avg_pass_rate}%`
                                        : '—'}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t('teacher.avg_scaled_score')}:{' '}
                                    {teacherStats.avg_score !== null && teacherStats.avg_score !== undefined
                                        ? `${teacherStats.avg_score}/100`
                                        : '—'}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm col-span-2 sm:col-span-1">
                                <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                                    <span>{t('groups.title')}</span>
                                    <FolderKanban className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                </div>
                                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                                    {teacherStats.groups_count ?? 0}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t('teacher.enrolled_assignments_sub', {
                                        students: teacherStats.grouped_students_count ?? 0,
                                        assignments: teacherStats.active_assignments_count ?? 0,
                                    })}
                                </p>
                            </div>
                        </div>

                        <div className="grid lg:grid-cols-12 gap-6 items-stretch">
                            <div className="lg:col-span-6 min-w-0">
                                <ThetaDistributionChart distribution={thetaDistribution} />
                            </div>

                            {/* Recent Attempts */}
                            <div className="lg:col-span-6 min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                        {t('teacher.recent_student_attempts')}
                                    </h2>
                                    <button
                                        type="button"
                                        onClick={() => selectSection('results')}
                                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                    >
                                        {t('teacher.view_all_results')}
                                    </button>
                                </div>
                                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {studentAttempts.length === 0 ? (
                                        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                                            {t('teacher.results_empty')}
                                        </div>
                                    ) : (
                                        studentAttempts.slice(0, 6).map((a) => (
                                            <div key={a.id} className="px-5 py-3 flex items-center justify-between gap-3">
                                                <div className="min-w-0 flex-1">
                                                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                                                        {a.candidate?.id ? (
                                                            <Link
                                                                href={`/teacher/students/${a.candidate.id}`}
                                                                className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
                                                            >
                                                                {a.candidate.name}
                                                            </Link>
                                                        ) : (
                                                            a.candidate?.name
                                                        )}{' '}
                                                        ·{' '}
                                                        {a.exam?.id ? (
                                                            <Link
                                                                href={`/studio/exams/${a.exam.id}`}
                                                                className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
                                                            >
                                                                {a.exam.title}
                                                            </Link>
                                                        ) : (
                                                            a.exam?.title
                                                        )}
                                                    </div>
                                                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                                                        θ={a.current_theta} · {a.correct_count}/{a.questions_answered}
                                                    </div>
                                                </div>
                                                {a.status !== 'in_progress' ? (
                                                    <Link
                                                        href={`/attempts/${a.id}/results`}
                                                        dir="ltr"
                                                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold shrink-0 ${
                                                            a.passed
                                                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                                : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                                        }`}
                                                    >
                                                        {a.final_score}/100
                                                    </Link>
                                                ) : (
                                                    <span className="rounded-lg bg-amber-50 dark:bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                                                        {t('status.in_progress')}
                                                    </span>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Quick Exam & Group Snapshots */}
                        <div className="grid lg:grid-cols-2 gap-6">
                            <div className="min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                        {t('teacher.top_exams')}
                                    </h2>
                                    <button
                                        type="button"
                                        onClick={() => selectSection('exams')}
                                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                    >
                                        {t('teacher.manage_all_exams')}
                                    </button>
                                </div>
                                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {exams.slice(0, 5).map((ex) => (
                                        <div key={ex.id} className="px-5 py-3 flex items-center justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                                <Link
                                                    href={`/studio/exams/${ex.id}`}
                                                    className="font-semibold text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 truncate block"
                                                >
                                                    {ex.title}
                                                </Link>
                                                <div className="text-xs text-slate-500 dark:text-slate-400" dir="ltr">
                                                    {ex.questions_count} Qs · {ex.completed_attempts_count} attempts
                                                </div>
                                            </div>
                                            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                                                {t(`status.${ex.status}`)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                                <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                        {t('groups.heading')}
                                    </h2>
                                    <Link
                                        href="/teacher/groups"
                                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                    >
                                        {t('groups.manage_btn', { count: groups.length })}
                                    </Link>
                                </div>
                                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {groups.length === 0 ? (
                                        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                                            {t('groups.empty')}
                                        </div>
                                    ) : (
                                        groups.slice(0, 5).map((grp) => (
                                            <Link
                                                key={grp.id}
                                                href={`/teacher/groups/${grp.id}`}
                                                className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                                            >
                                                <div className="min-w-0 flex items-center gap-2.5">
                                                    <span
                                                        className="h-2.5 w-2.5 rounded-full shrink-0"
                                                        style={{ backgroundColor: grp.color || '#4f46e5' }}
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="font-semibold text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 truncate">
                                                            {grp.name}
                                                        </div>
                                                        <div className="text-xs text-slate-500 dark:text-slate-400">
                                                            {t('groups.students_count', { count: grp.students_count })} ·{' '}
                                                            {t('teacher.assignments_count', { count: grp.assignments_count })}
                                                        </div>
                                                    </div>
                                                </div>
                                                <span className="font-mono text-[11px] rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-600 dark:text-slate-300 shrink-0">
                                                    {grp.code}
                                                </span>
                                            </Link>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* EXAMS TAB */}
                {activeTab === 'exams' && (
                    <div className="space-y-6">
                        {showForm && (
                            <form
                                onSubmit={submitForm}
                                className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5"
                            >
                                <div className="flex items-center justify-between">
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                        {editingExam ? t('teacher.edit_heading') : t('teacher.create_heading')}
                                    </h2>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowForm(false);
                                            setEditingExam(null);
                                        }}
                                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>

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

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('teacher.irt_model')}
                                        </label>
                                        <select
                                            value={data.adaptive_mode}
                                            onChange={(e) => setData('adaptive_mode', e.target.value)}
                                            className={compactInputClass}
                                        >
                                            <option value="irt_3pl">3PL IRT</option>
                                            <option value="irt_2pl">2PL IRT</option>
                                        </select>
                                    </div>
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
                                    </div>
                                </div>

                                <ExamIntegritySettingsFields data={data} setData={setData} errors={errors} />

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
                                        </div>
                                    )}
                                </div>

                                <ContentBlueprintEditor
                                    value={data.content_blueprint}
                                    onChange={(next) => setData('content_blueprint', next)}
                                    topics={topics}
                                    maxQuestions={data.max_questions}
                                />

                                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                                    <div className="flex flex-wrap items-center gap-5">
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
                                                checked={Boolean(data.practice_enabled)}
                                                onChange={(e) => setData('practice_enabled', e.target.checked)}
                                                className="rounded border-slate-300 text-violet-600"
                                            />
                                            {t('practice.setting_label')}
                                        </label>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShowForm(false);
                                                setEditingExam(null);
                                            }}
                                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                        >
                                            {t('teacher.cancel')}
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={processing}
                                            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                                        >
                                            <Save className="h-4 w-4" />
                                            {editingExam ? t('teacher.save_changes') : t('teacher.create_submit')}
                                        </button>
                                    </div>
                                </div>
                            </form>
                        )}

                        {/* Search & Filters */}
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="relative flex-1 min-w-[220px] max-w-sm">
                                <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder={t('teacher.search_placeholder')}
                                    className={`${inputClass} ps-9`}
                                />
                            </div>
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                                <option value="all">{t('teacher.filter_all')}</option>
                                <option value="published">{t('status.published')}</option>
                                <option value="draft">{t('status.draft')}</option>
                                <option value="archived">{t('status.archived')}</option>
                            </select>
                            <select
                                value={topicFilter}
                                onChange={(e) => setTopicFilter(e.target.value)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                                <option value="all">{t('teacher.filter_all_topics')}</option>
                                {topics.map((topic) => (
                                    <option key={topic.id} value={String(topic.id)}>
                                        {topic.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Exams Grid */}
                        {filteredExams.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center">
                                <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                                    {t('teacher.empty_exams')}
                                </p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                {filteredExams.map((exam) => (
                                    <div
                                        key={exam.id}
                                        className="min-w-0 overflow-hidden flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm hover:border-indigo-300 dark:hover:border-indigo-700 transition-all"
                                    >
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <select
                                                    value={exam.status}
                                                    onChange={(e) => changeStatus(exam.id, e.target.value)}
                                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase cursor-pointer border-0 focus:outline-none ${
                                                        exam.status === 'published'
                                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                            : exam.status === 'draft'
                                                              ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                                    }`}
                                                >
                                                    <option value="published">{t('status.published')}</option>
                                                    <option value="draft">{t('status.draft')}</option>
                                                    <option value="archived">{t('status.archived')}</option>
                                                </select>

                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {exam.visibility && exam.visibility !== 'public' && (
                                                        <span className="rounded-md bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                                            {t(`visibility.${exam.visibility}`)}
                                                        </span>
                                                    )}
                                                    {exam.practice_enabled && (
                                                        <span className="rounded-md bg-violet-50 dark:bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                                                            {t('practice.badge')}
                                                        </span>
                                                    )}
                                                    {exam.selection_strategy && exam.selection_strategy !== 'deterministic' && (
                                                        <span className="rounded-md bg-cyan-50 dark:bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                                                            {t(`strategy.badge_${exam.selection_strategy}`)}
                                                        </span>
                                                    )}
                                                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 uppercase">
                                                        {exam.adaptive_mode === 'irt_2pl' ? '2PL IRT' : '3PL IRT'}
                                                    </span>
                                                </div>
                                            </div>

                                            {exam.topic && (
                                                <span
                                                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                                                    style={{
                                                        backgroundColor: `${exam.topic.color}18`,
                                                        color: exam.topic.color,
                                                    }}
                                                >
                                                    {exam.topic.name}
                                                </span>
                                            )}

                                            <Link
                                                href={`/studio/exams/${exam.id}`}
                                                className="block font-bold text-lg text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 leading-snug"
                                            >
                                                {exam.title}
                                            </Link>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                                                {exam.description}
                                            </p>
                                        </div>

                                        <div className="space-y-4 mt-5">
                                            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 text-center border border-slate-100 dark:border-slate-800">
                                                <div>
                                                    <div className="text-[10px] uppercase text-slate-400 font-semibold">
                                                        {t('teacher.bank')}
                                                    </div>
                                                    <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                                        {exam.active_questions_count}/{exam.questions_count}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-[10px] uppercase text-slate-400 font-semibold">
                                                        {t('teacher.attempts')}
                                                    </div>
                                                    <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                                        {exam.completed_attempts_count}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-[10px] uppercase text-slate-400 font-semibold">
                                                        {t('teacher.pass_rate')}
                                                    </div>
                                                    <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                                        {exam.pass_rate !== null ? `${exam.pass_rate}%` : '—'}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                                                <span className="inline-flex items-center gap-1">
                                                    <BarChart2 className="h-3.5 w-3.5" />
                                                    {t('teacher.avg_theta')}{' '}
                                                    {exam.avg_theta !== null ? exam.avg_theta : '—'}
                                                </span>
                                                <span className="inline-flex items-center gap-1">
                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                    {t('teacher.items_count', {
                                                        min: exam.min_questions,
                                                        max: exam.max_questions,
                                                    })}
                                                </span>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                                <Link
                                                    href={`/studio/exams/${exam.id}`}
                                                    className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 dark:hover:bg-indigo-600 transition-colors"
                                                >
                                                    <Settings2 className="h-3.5 w-3.5 shrink-0" />
                                                    <span className="truncate">{t('teacher.manage_bank')}</span>
                                                </Link>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => duplicateExam(exam)}
                                                        className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                                                        aria-label={t('teacher.duplicate_exam')}
                                                        title={t('teacher.duplicate_exam')}
                                                    >
                                                        <Copy className="h-4 w-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => openEdit(exam)}
                                                        className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                                                        aria-label={t('teacher.edit_exam')}
                                                        title={t('teacher.edit_exam')}
                                                    >
                                                        <Edit3 className="h-4 w-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(exam)}
                                                        className="inline-flex items-center justify-center rounded-xl border border-rose-200 dark:border-rose-800/60 bg-white dark:bg-slate-800 p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                                        aria-label={t('teacher.delete_exam')}
                                                        title={t('teacher.delete_exam')}
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* QUESTION BANK TAB */}
                {activeTab === 'questions' && (
                    <QuestionBankTab exams={exams} topics={topics} questionBank={questionBank} />
                )}

                {/* ESSAY GRADING QUEUE TAB */}
                {activeTab === 'grading' && (
                    <GradingQueueTab gradingQueue={gradingQueue} exams={exams} />
                )}

                {/* STUDENT RESULTS & COHORT ANALYTICS TAB */}
                {activeTab === 'results' && (
                    <ResultsAnalyticsTab
                        exams={exams}
                        attempts={studentAttempts}
                        thetaDistribution={thetaDistribution}
                        teacherStats={teacherStats}
                        groupComparison={groupComparison}
                    />
                )}

                {/* LIVE SESSIONS TAB */}
                {activeTab === 'live' && <LiveSessionsTab liveSessions={liveSessions} />}

                {/* PSYCHOMETRIC DIAGNOSTICS TAB */}
                {activeTab === 'diagnostics' && (
                    <DiagnosticsTab questionBank={questionBank} exams={exams} />
                )}

                {/* QUESTION REPORTS TAB */}
                {activeTab === 'reports' && <QuestionReportsTab reports={questionReports} />}

                {/* PRO & ACADEMY SUITE TAB */}
                {activeTab === 'pro' && <ProAcademySuiteTab proSuite={proSuite} />}
            </TeacherSidebar>
        </AppLayout>
    );
}
