import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    ArrowLeft,
    Award,
    Bot,
    Camera,
    CheckCircle2,
    Clock,
    Crown,
    Edit3,
    Loader2,
    Lock,
    MessageSquare,
    Printer,
    RotateCcw,
    Save,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    Target,
    Trash2,
    User,
    X,
    XCircle,
    Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import PrintReportShell, {
    PrintKpiGrid,
    PrintSectionHeading,
    PrintStatusBadge,
} from '../../Components/PrintReportShell';
import ProFeatureGate from '../../Components/ProFeatureGate';
import QuestionRichContent from '../../Components/QuestionRichContent';
import RichTextRenderer from '../../Components/RichTextRenderer';
import ThetaTrajectoryChart from '../../Components/ThetaTrajectoryChart';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';
import { getCsrfHeaders } from '../../utils/csrf';

export default function Results({
    resultsHidden = false,
    resultsAvailableAt = null,
    attempt,
    exam,
    student = null,
    canProvideFeedback = false,
    trajectory = [],
    topicBreakdown = [],
    violations = [],
    proctorSnapshots = [],
    teacherBranding = null,
    review = [],
}) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();
    const { auth } = usePage().props;
    const subFeatures = auth?.user?.subscription?.features ?? {};
    const canAiSummary = subFeatures.ai_study_summary !== false;
    const canAiTutor = subFeatures.ai_socratic_tutor !== false;
    const candidateName = student?.name ?? auth?.user?.name ?? '—';
    const candidateEmail = student?.email ?? auth?.user?.email ?? '';

    const [isEditingFeedback, setIsEditingFeedback] = useState(false);
    const [aiSummary, setAiSummary] = useState(attempt?.ai_summary ?? null);
    const [aiSummaryLoading, setAiSummaryLoading] = useState(false);
    const [aiSummaryError, setAiSummaryError] = useState('');
    const [itemTutors, setItemTutors] = useState({});
    const [reviewFilter, setReviewFilter] = useState('all');

    const reviewCounts = useMemo(() => {
        let incorrect = 0;
        let correct = 0;
        let pending = 0;
        for (const item of review) {
            if (item.grading_status === 'pending') {
                pending += 1;
            } else if (item.is_correct) {
                correct += 1;
            } else {
                incorrect += 1;
            }
        }
        return { all: review.length, incorrect, correct, pending };
    }, [review]);

    const filteredReview = useMemo(() => {
        if (reviewFilter === 'all') return review;
        return review.filter((item) => {
            if (reviewFilter === 'pending') return item.grading_status === 'pending';
            if (reviewFilter === 'correct') return item.grading_status !== 'pending' && Boolean(item.is_correct);
            if (reviewFilter === 'incorrect') return item.grading_status !== 'pending' && !item.is_correct;
            return true;
        });
    }, [review, reviewFilter]);

    const askItemTutor = async (item) => {
        if (!canAiTutor || !item.question_id) return;
        setItemTutors((prev) => ({
            ...prev,
            [item.id]: { loading: true, text: prev[item.id]?.text ?? null, error: null },
        }));
        try {
            const res = await fetch(`/student/mistakes/${item.question_id}/ai-tutor`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: getCsrfHeaders(),
                body: JSON.stringify({
                    locale,
                    student_choice: item.selected_option || null,
                }),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok || !payload.ok) {
                setItemTutors((prev) => ({
                    ...prev,
                    [item.id]: {
                        loading: false,
                        text: null,
                        error: payload?.message || t('pro_student.tutor_error'),
                    },
                }));
                return;
            }
            setItemTutors((prev) => ({
                ...prev,
                [item.id]: {
                    loading: false,
                    text: payload.tutor?.formatted_summary || '',
                    error: null,
                },
            }));
        } catch {
            setItemTutors((prev) => ({
                ...prev,
                [item.id]: { loading: false, text: null, error: t('pro_student.tutor_error') },
            }));
        }
    };

    const generateAiSummary = async () => {
        if (aiSummaryLoading || !canAiSummary) return;
        setAiSummaryLoading(true);
        setAiSummaryError('');
        try {
            const res = await fetch(`/attempts/${attempt.id}/ai-summary`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: getCsrfHeaders(),
                body: JSON.stringify({ locale }),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) {
                setAiSummaryError(payload?.message || t('ai_summary.failed'));
                return;
            }
            if (payload.ai_summary) {
                setAiSummary(payload.ai_summary);
            }
        } catch {
            setAiSummaryError(t('ai_summary.failed'));
        } finally {
            setAiSummaryLoading(false);
        }
    };
    const [reportingQuestionId, setReportingQuestionId] = useState(null);
    const [reportReason, setReportReason] = useState('typo');
    const [reportNotes, setReportNotes] = useState('');
    const [reportSubmitting, setReportSubmitting] = useState(false);

    useEffect(() => {
        if (!reportingQuestionId) return;
        const handleEscape = (e) => {
            if (e.key === 'Escape' && !reportSubmitting) {
                setReportingQuestionId(null);
            }
        };
        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [reportingQuestionId, reportSubmitting]);

    const formatPrintAnswer = (item, rawValue, isCorrectKey = false) => {
        const type = item.question_type || 'mcq';
        if (isCorrectKey && item.correct_display) {
            return item.correct_display;
        }
        const str = String(rawValue ?? '').trim();
        if (!str) return '—';
        if (type === 'ordering') {
            const byId = Object.fromEntries((item.options || []).map((o) => [String(o.id), o.text]));
            return str
                .split(',')
                .map((id) => byId[id.trim()] ?? id.trim())
                .filter(Boolean)
                .join(' → ');
        }
        if (type === 'matching') {
            const pairs = item.answer_config?.pairs || [];
            const leftById = Object.fromEntries(pairs.map((p) => [String(p.id), p.left]));
            const rightById = Object.fromEntries(pairs.map((p) => [String(p.right_id), p.right]));
            return str
                .split(',')
                .filter((s) => s.includes(':'))
                .map((s) => {
                    const [l, r] = s.split(':');
                    return `${leftById[l?.trim()] ?? l} → ${rightById[r?.trim()] ?? r}`;
                })
                .join(' | ');
        }
        if (['mcq', 'true_false', 'multi_select'].includes(type)) {
            return str.toUpperCase();
        }
        return str;
    };

    const submitItemReport = (e) => {
        e.preventDefault();
        if (!reportingQuestionId || reportSubmitting) return;
        setReportSubmitting(true);
        router.post(
            `/attempts/${attempt.id}/report-question`,
            {
                question_id: reportingQuestionId,
                reason: reportReason,
                notes: reportNotes,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setReportingQuestionId(null);
                    setReportNotes('');
                },
                onFinish: () => setReportSubmitting(false),
            }
        );
    };

    const feedbackForm = useForm({
        instructor_feedback: '',
    });

    const startEditingFeedback = () => {
        feedbackForm.setData('instructor_feedback', attempt.instructor_feedback ?? '');
        feedbackForm.clearErrors();
        setIsEditingFeedback(true);
    };

    const submitFeedback = (e) => {
        e.preventDefault();
        feedbackForm.patch(`/studio/attempts/${attempt.id}/feedback`, {
            preserveScroll: true,
            onSuccess: () => {
                setIsEditingFeedback(false);
                feedbackForm.setData('instructor_feedback', '');
            },
        });
    };

    const removeFeedback = async () => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('feedback.remove_confirm'),
            tone: 'danger',
        });
        if (!ok) {
            return;
        }
        router.patch(
            `/studio/attempts/${attempt.id}/feedback`,
            { instructor_feedback: '' },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setIsEditingFeedback(false);
                    feedbackForm.setData('instructor_feedback', '');
                },
            }
        );
    };

    const accuracy =
        !resultsHidden && attempt.questions_answered > 0 && attempt.correct_count !== null
            ? Math.round((attempt.correct_count / attempt.questions_answered) * 100)
            : 0;

    const formatDuration = (secs) => {
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        return m > 0 ? `${m}m ${s}s` : `${s}s`;
    };

    return (
        <AppLayout>
            <Head title={`${t('results.title_prefix')} · ${exam.title}`} />

            <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 print:max-w-none print:p-0">
                <div className="space-y-8 print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
                    <div className="flex flex-wrap items-center gap-4">
                        <Link
                            href={canProvideFeedback ? '/teacher/results' : '/'}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        >
                            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                            {canProvideFeedback ? t('results.back_teacher') : t('results.back_catalog')}
                        </Link>
                        {!canProvideFeedback && auth?.user && (
                            <Link
                                href="/student"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                            >
                                <Target className="h-3.5 w-3.5" />
                                {t('results.back_student_hub')}
                            </Link>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {!resultsHidden && attempt?.certificate && (
                            <Link
                                href={`/certificates/${attempt.certificate.certificate_code}`}
                                className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
                            >
                                <Award className="h-3.5 w-3.5" />
                                {t('cert.view_btn')}
                            </Link>
                        )}
                        {!resultsHidden && (
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                                <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                {t('report.print_pdf')}
                            </button>
                        )}
                        {!canProvideFeedback && exam?.practice_enabled && (
                            <button
                                type="button"
                                onClick={() => router.post(`/exams/${exam.id}/start`, { practice: true })}
                                className="inline-flex items-center gap-2 rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50 dark:bg-violet-950/40 px-4 py-2 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 transition-colors cursor-pointer"
                            >
                                <Sparkles className="h-3.5 w-3.5" />
                                {t('practice.again_btn')}
                            </button>
                        )}
                        {!canProvideFeedback && (
                            <button
                                type="button"
                                onClick={() =>
                                    exam?.requires_pin || exam?.requires_voucher
                                        ? router.visit(`/exams/${exam.id}/take`)
                                        : router.post(`/exams/${exam.id}/start`)
                                }
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors cursor-pointer"
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                {attempt.is_practice ? t('practice.take_official_btn') : t('results.retake')}
                            </button>
                        )}
                    </div>
                </div>

                {resultsHidden ? (
                    <section className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-8 shadow-sm text-center space-y-5">
                        <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                            <Lock className="h-7 w-7" />
                        </div>
                        <div className="space-y-2 max-w-xl mx-auto">
                            <span className="inline-flex items-center rounded-full bg-amber-50 dark:bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                                {t('results_lock.badge')}
                            </span>
                            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                                {exam.title}
                            </h1>
                            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                {t('results_lock.body', {
                                    date: resultsAvailableAt
                                        ? new Date(resultsAvailableAt).toLocaleString(
                                              locale === 'ar' ? 'ar-EG' : 'en-US'
                                          )
                                        : '—',
                                })}
                            </p>
                        </div>

                        <div className="inline-grid grid-cols-3 gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-6 py-4 text-center">
                            <div>
                                <div className="text-[10px] uppercase text-slate-400 font-semibold">
                                    {t('dash.col_items')}
                                </div>
                                <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                                    {attempt.questions_answered}
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] uppercase text-slate-400 font-semibold">
                                    {t('results.time_taken')}
                                </div>
                                <div className="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                                    {formatDuration(attempt.duration_seconds)}
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] uppercase text-slate-400 font-semibold">
                                    {t('dash.col_status')}
                                </div>
                                <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mt-1.5">
                                    {t(`term.${attempt.termination_reason}`)}
                                </div>
                            </div>
                        </div>
                    </section>
                ) : (
                    <>
                {/* Summary Hero Card */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100 dark:border-slate-800">
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                                {attempt.is_practice && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 dark:bg-violet-500/20 px-3 py-1 text-xs font-bold text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800">
                                        <Sparkles className="h-3.5 w-3.5" />
                                        {t('practice.results_badge')}
                                    </span>
                                )}
                                <span
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                                        attempt.passed
                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                    }`}
                                >
                                    {attempt.passed ? (
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                    ) : (
                                        <XCircle className="h-3.5 w-3.5" />
                                    )}
                                    {attempt.passed ? t('results.passed') : t('results.failed')}
                                </span>

                                <span className="rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                                    {t('results.band', {
                                        band: t(`band.${attempt.proficiency_band}`),
                                    })}
                                </span>
                            </div>

                            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                                {exam.title}
                            </h1>
                            {student && (
                                <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                                    <User className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                    <span>{student.name}</span>
                                    <span className="text-slate-400 font-normal" dir="ltr">
                                        ({student.email})
                                    </span>
                                </div>
                            )}
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('results.stopping_criterion')}{' '}
                                <span className="font-medium text-slate-700 dark:text-slate-200">
                                    {t(`term.${attempt.termination_reason}`)}
                                </span>
                            </p>
                            {attempt.has_pending_grading && (
                                <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                                    <Clock className="h-3.5 w-3.5 shrink-0" />
                                    {t('grading.pending_results_banner', {
                                        count: attempt.pending_grading_count ?? 1,
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="flex items-center gap-6 shrink-0">
                            <div className="text-center rounded-2xl bg-slate-900 dark:bg-indigo-600 text-white px-6 py-4">
                                <div className="text-[10px] uppercase tracking-wider text-slate-300 font-semibold">
                                    {t('results.scaled_score')}
                                </div>
                                <div className="text-3xl font-extrabold">
                                    {attempt.final_score}
                                    <span className="text-base font-normal text-slate-300">/100</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6">
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-4 border border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                <Activity className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                {t('results.ability_theta')}
                            </div>
                            <div className="text-xl font-extrabold font-mono text-slate-900 dark:text-white mt-1">
                                {attempt.current_theta >= 0
                                    ? `+${attempt.current_theta}`
                                    : attempt.current_theta}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">SE ± {attempt.current_se}</div>
                        </div>

                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-4 border border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                <Target className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                {t('results.passing_score')}
                            </div>
                            <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                                {exam.passing_score}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                                θ ≥ {exam.passing_theta >= 0 ? `+${exam.passing_theta}` : exam.passing_theta}
                            </div>
                        </div>

                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-4 border border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                <Award className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                                {t('results.item_accuracy')}
                            </div>
                            <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                                {accuracy}%
                            </div>
                            <div className="text-[11px] text-slate-400">
                                {t('results.of_items', {
                                    correct: attempt.correct_count,
                                    total: attempt.questions_answered,
                                })}
                            </div>
                        </div>

                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-4 border border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                <Clock className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                                {t('results.time_taken')}
                            </div>
                            <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                                {formatDuration(attempt.duration_seconds)}
                            </div>
                            <div className="text-[11px] text-slate-400">
                                {exam.adaptive_mode === 'irt_2pl' ? '2PL IRT' : '3PL IRT'}
                            </div>
                        </div>
                    </div>
                </section>

                {/* Trajectory Chart & Topic Mastery */}
                <div className="grid lg:grid-cols-12 gap-6">
                    <section className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
                        <div className="mb-4">
                            <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                {t('results.trajectory_title')}
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('results.trajectory_sub')}
                            </p>
                        </div>
                        <ThetaTrajectoryChart trajectory={trajectory} passingTheta={exam.passing_theta} />
                    </section>

                    <section className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                        <div>
                            <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                {t('results.domain_mastery')}
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('results.domain_mastery_sub')}
                            </p>
                        </div>

                        <div className="space-y-4">
                            {topicBreakdown.map((item) => (
                                <div key={item.topic} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                                            {item.topic}
                                        </span>
                                        <span className="font-mono text-slate-600 dark:text-slate-300">
                                            {item.correct}/{item.total} ({item.accuracy}%)
                                        </span>
                                    </div>
                                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                        <div
                                            className="h-full rounded-full transition-all"
                                            style={{
                                                width: `${item.accuracy}%`,
                                                backgroundColor: item.color || '#4f46e5',
                                            }}
                                        />
                                    </div>
                                    <div className="text-[11px] font-mono text-slate-400">
                                        {t('results.avg_difficulty')}{' '}
                                        {item.avg_difficulty >= 0
                                            ? `+${item.avg_difficulty}`
                                            : item.avg_difficulty}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>

                {/* AI Performance Summary & Study Plan */}
                <section className="rounded-2xl border border-violet-200/80 dark:border-violet-800/60 bg-gradient-to-br from-violet-50/70 via-white to-indigo-50/50 dark:from-violet-950/30 dark:via-slate-900 dark:to-indigo-950/30 p-6 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shrink-0 shadow-xs">
                                <Sparkles className="h-4 w-4" />
                            </span>
                            <div>
                                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                                    {t('ai_summary.title')}
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('ai_summary.subtitle')}
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={generateAiSummary}
                            disabled={aiSummaryLoading || !canAiSummary}
                            title={!canAiSummary ? t('pro.feature_locked_hint') : undefined}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-55 cursor-pointer"
                        >
                            {!canAiSummary ? (
                                <Crown className="h-3.5 w-3.5 text-amber-300" />
                            ) : aiSummaryLoading ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                            )}
                            {aiSummaryLoading
                                ? t('ai_summary.generating')
                                : aiSummary
                                  ? t('ai_summary.regenerate_btn')
                                  : t('ai_summary.generate_btn')}
                        </button>
                    </div>

                    {aiSummaryError && (
                        <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{aiSummaryError}</p>
                    )}

                    <ProFeatureGate
                        allowed={canAiSummary}
                        title={t('ai_summary.title')}
                        description={t('pro_student.locked_summary')}
                        planLabel="Student Pro"
                    >
                    {aiSummary ? (
                        <div className="space-y-4 pt-1">
                            {aiSummary.headline && (
                                <div className="text-sm font-bold text-violet-900 dark:text-violet-200">
                                    {aiSummary.headline}
                                </div>
                            )}
                            {aiSummary.summary && (
                                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                                    {aiSummary.summary}
                                </p>
                            )}

                            <div className="grid md:grid-cols-3 gap-4">
                                {Array.isArray(aiSummary.strengths) && aiSummary.strengths.length > 0 && (
                                    <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/25 p-3.5 space-y-1.5">
                                        <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                                            {t('ai_summary.strengths')}
                                        </div>
                                        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 list-disc ps-4">
                                            {aiSummary.strengths.map((s, idx) => (
                                                <li key={idx}>{s}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}

                                {Array.isArray(aiSummary.focus_areas) && aiSummary.focus_areas.length > 0 && (
                                    <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/25 p-3.5 space-y-1.5">
                                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                                            {t('ai_summary.focus_areas')}
                                        </div>
                                        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 list-disc ps-4">
                                            {aiSummary.focus_areas.map((f, idx) => (
                                                <li key={idx}>{f}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}

                                {Array.isArray(aiSummary.recommendations) && aiSummary.recommendations.length > 0 && (
                                    <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/50 bg-indigo-50/50 dark:bg-indigo-950/25 p-3.5 space-y-1.5">
                                        <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                                            {t('ai_summary.recommendations')}
                                        </div>
                                        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 list-disc ps-4">
                                            {aiSummary.recommendations.map((r, idx) => (
                                                <li key={idx}>{r}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : !canAiSummary ? (
                        <div className="grid md:grid-cols-3 gap-4 pt-1">
                            <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/25 p-3.5 space-y-1.5 text-xs">
                                <div className="font-bold uppercase text-emerald-700">{t('ai_summary.strengths')}</div>
                                <p>Strong conceptual accuracy across core topics with consistent θ growth.</p>
                            </div>
                            <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/25 p-3.5 space-y-1.5 text-xs">
                                <div className="font-bold uppercase text-amber-800">{t('ai_summary.focus_areas')}</div>
                                <p>Targeted practice on medium-hard multi-step items recommended next.</p>
                            </div>
                            <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/50 bg-indigo-50/50 dark:bg-indigo-950/25 p-3.5 space-y-1.5 text-xs">
                                <div className="font-bold uppercase text-indigo-700">{t('ai_summary.recommendations')}</div>
                                <p>Complete 2 focused weak-topic drills and review flagged explanations.</p>
                            </div>
                        </div>
                    ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t('ai_summary.empty_hint')}
                        </p>
                    )}
                    </ProFeatureGate>
                </section>

                {/* Instructor Feedback Card */}
                {(attempt.instructor_feedback || canProvideFeedback) && (
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-800/40">
                            <div className="flex items-center gap-3">
                                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-500/20 shrink-0">
                                    <MessageSquare className="h-4 w-4" />
                                </span>
                                <div>
                                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                                        {t('feedback.heading')}
                                    </h2>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                                        <span>{exam.creator_name || t('feedback.author_sub')}</span>
                                        {attempt.instructor_feedback_at && (
                                            <>
                                                <span>·</span>
                                                <span className="font-mono" dir="ltr">
                                                    {new Date(attempt.instructor_feedback_at).toLocaleString(
                                                        locale === 'ar' ? 'ar-EG' : 'en-US'
                                                    )}
                                                </span>
                                            </>
                                        )}
                                    </p>
                                </div>
                            </div>

                            {canProvideFeedback && attempt.instructor_feedback && !isEditingFeedback && (
                                <div className="flex items-center gap-2 print:hidden">
                                    <button
                                        type="button"
                                        onClick={startEditingFeedback}
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                    >
                                        <Edit3 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                        {t('feedback.edit_btn')}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={removeFeedback}
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        {t('feedback.remove_btn')}
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="p-6 space-y-4">
                            {attempt.instructor_feedback && !isEditingFeedback && (
                                <blockquote className="rounded-xl border border-slate-200/80 dark:border-slate-800 border-s-4 border-s-indigo-500 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3.5 text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                                    {attempt.instructor_feedback}
                                </blockquote>
                            )}

                            {canProvideFeedback && (!attempt.instructor_feedback || isEditingFeedback) && (
                                <form onSubmit={submitFeedback} className="space-y-3 print:hidden">
                                    <textarea
                                        rows={3}
                                        maxLength={2000}
                                        value={feedbackForm.data.instructor_feedback}
                                        onChange={(e) => feedbackForm.setData('instructor_feedback', e.target.value)}
                                        placeholder={t('feedback.placeholder')}
                                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-4 py-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    />
                                    {feedbackForm.errors.instructor_feedback && (
                                        <p className="text-xs text-rose-500">{feedbackForm.errors.instructor_feedback}</p>
                                    )}
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <span className="text-[11px] font-mono text-slate-400" dir="ltr">
                                            {feedbackForm.data.instructor_feedback.length} / 2000
                                        </span>
                                        <div className="flex items-center gap-2">
                                            {isEditingFeedback && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setIsEditingFeedback(false);
                                                        feedbackForm.setData('instructor_feedback', '');
                                                    }}
                                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                    {t('teacher.cancel')}
                                                </button>
                                            )}
                                            <button
                                                type="submit"
                                                disabled={
                                                    feedbackForm.processing ||
                                                    !feedbackForm.data.instructor_feedback.trim()
                                                }
                                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                                            >
                                                <Save className="h-3.5 w-3.5" />
                                                {t('feedback.save_btn')}
                                            </button>
                                        </div>
                                    </div>
                                </form>
                            )}
                        </div>
                    </section>
                )}

                {/* Proctoring Violations Log (if any) */}
                {(violations.length > 0 || (attempt.violations_count ?? 0) > 0) && (
                    <section className="rounded-2xl border border-rose-200 dark:border-rose-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm sm:text-base font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                                <ShieldAlert className="h-4 w-4" />
                                {t('proctor.results_log_heading', {
                                    count: attempt.violations_count ?? violations.length,
                                })}
                            </h2>
                        </div>
                        {violations.length > 0 && (
                            <div className="grid sm:grid-cols-2 gap-2.5">
                                {violations.map((v) => (
                                    <div
                                        key={v.id}
                                        className="rounded-xl border border-rose-100 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
                                    >
                                        <div>
                                            <div className="font-bold text-rose-800 dark:text-rose-200">
                                                {t(`proctor.type_${v.type}`)}
                                            </div>
                                            {v.details && (
                                                <div className="text-[11px] text-rose-700/80 dark:text-rose-300/80">
                                                    {v.details}
                                                </div>
                                            )}
                                        </div>
                                        {v.occurred_at && (
                                            <span className="font-mono text-[10px] text-rose-600 dark:text-rose-400 shrink-0" dir="ltr">
                                                {new Date(v.occurred_at).toLocaleTimeString(
                                                    locale === 'ar' ? 'ar-EG' : 'en-US'
                                                )}
                                            </span>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* Integrity Risk Score, Rapid-Guessing Telemetry & Webcam Gallery */}
                {(canProvideFeedback ||
                    (attempt.integrity_risk_score ?? 0) > 0 ||
                    (attempt.rapid_guessing?.count ?? 0) > 0) &&
                    !resultsHidden && (
                        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                    {t('pro.integrity_telemetry_title')}
                                </h2>
                                <span
                                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold font-mono ${
                                        (attempt.integrity_risk_score ?? 0) >= 70
                                            ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                            : (attempt.integrity_risk_score ?? 0) >= 35
                                              ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                              : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    }`}
                                    dir="ltr"
                                >
                                    {t('pro.integrity_risk_score')}: {attempt.integrity_risk_score ?? 0}/100
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                        {t('pro.rapid_guessing_label')}
                                    </div>
                                    <div className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 font-mono" dir="ltr">
                                        {attempt.rapid_guessing?.count ?? 0}/{attempt.rapid_guessing?.total ?? attempt.questions_answered}{' '}
                                        ({attempt.rapid_guessing?.rate_percent ?? 0}%)
                                    </div>
                                </div>
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                        {t('pro.device_drift_label')}
                                    </div>
                                    <div className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 font-mono" dir="ltr">
                                        {attempt.device_mismatch_count ?? 0}
                                    </div>
                                    {canProvideFeedback && (attempt.initial_ip || attempt.last_ip) && (
                                        <div className="text-[10px] font-mono text-slate-400 mt-0.5" dir="ltr">
                                            {attempt.initial_ip || '—'} → {attempt.last_ip || '—'}
                                        </div>
                                    )}
                                </div>
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                        {t('pro.webcam_snapshots_title')}
                                    </div>
                                    <div className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 font-mono" dir="ltr">
                                        {proctorSnapshots.length}
                                    </div>
                                </div>
                            </div>

                            {attempt.rapid_guessing?.flagged_steps?.length > 0 && (
                                <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/30 p-3 space-y-1.5">
                                    <div className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                        <Zap className="h-3.5 w-3.5" />
                                        {t('pro.rapid_guessing_flagged_heading')}
                                    </div>
                                    <div className="flex flex-wrap gap-2 text-[11px]">
                                        {attempt.rapid_guessing.flagged_steps.map((fs, i) => (
                                            <span
                                                key={i}
                                                className="rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 px-2 py-0.5 font-mono text-amber-800 dark:text-amber-200"
                                                dir="ltr"
                                            >
                                                #{fs.step_number} ({fs.response_time_seconds}s)
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {canProvideFeedback && proctorSnapshots.length > 0 && (
                                <div className="space-y-2">
                                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                        <Camera className="h-3.5 w-3.5 text-indigo-500" />
                                        {t('pro.webcam_snapshots_title')}
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                                        {proctorSnapshots.map((snap) => (
                                            <a
                                                key={snap.id}
                                                href={snap.image_url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="group relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-900 aspect-video block"
                                            >
                                                <img
                                                    src={snap.image_url}
                                                    alt={snap.capture_type}
                                                    className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                                                />
                                                <div className="absolute bottom-0 inset-x-0 bg-black/65 px-2 py-1 text-[10px] font-mono text-white flex items-center justify-between gap-1">
                                                    <span>{snap.capture_type}</span>
                                                    {snap.captured_at && (
                                                        <span>
                                                            {new Date(snap.captured_at).toLocaleTimeString(
                                                                locale === 'ar' ? 'ar-EG' : 'en-US'
                                                            )}
                                                        </span>
                                                    )}
                                                </div>
                                            </a>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </section>
                    )}

                {/* Question-by-Question Review */}
                <section className="space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                                {t('results.item_review')}
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{t('results.item_review_sub')}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 p-1">
                                {[
                                    { key: 'all', label: t('results.filter_all', { count: reviewCounts.all }) },
                                    { key: 'incorrect', label: t('results.filter_incorrect', { count: reviewCounts.incorrect }) },
                                    { key: 'correct', label: t('results.filter_correct', { count: reviewCounts.correct }) },
                                    ...(reviewCounts.pending > 0
                                        ? [{ key: 'pending', label: t('results.filter_pending', { count: reviewCounts.pending }) }]
                                        : []),
                                ].map((f) => (
                                    <button
                                        key={f.key}
                                        type="button"
                                        onClick={() => setReviewFilter(f.key)}
                                        className={`inline-flex items-center rounded-lg px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                                            reviewFilter === f.key
                                                ? 'bg-indigo-600 text-white shadow-xs'
                                                : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                                        }`}
                                    >
                                        <span>{f.label}</span>
                                    </button>
                                ))}
                            </div>

                            {!canProvideFeedback && auth?.user && reviewCounts.incorrect > 0 && (
                                <Link
                                    href="/student/mistakes"
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                                >
                                    <Target className="h-3.5 w-3.5" />
                                    {t('results.open_mistake_bank')}
                                </Link>
                            )}
                        </div>
                    </div>

                    <div className="space-y-4">
                        {filteredReview.map((item) => (
                            <article
                                key={item.id}
                                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <span
                                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                                                item.grading_status === 'pending'
                                                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                    : item.is_correct
                                                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                      : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                            }`}
                                        >
                                            {item.grading_status === 'pending' ? (
                                                <Clock className="h-3.5 w-3.5" />
                                            ) : item.is_correct ? (
                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                            ) : (
                                                <XCircle className="h-3.5 w-3.5" />
                                            )}
                                            {t('runner.step_label', { step: item.step_number })} ·{' '}
                                            {item.grading_status === 'pending'
                                                ? t('grading.status_pending')
                                                : item.is_correct
                                                  ? t('results.correct')
                                                  : t('results.incorrect')}
                                            {item.question_type === 'essay' &&
                                                item.awarded_points !== null &&
                                                item.max_points && (
                                                    <span className="ms-1 font-mono" dir="ltr">
                                                        ({item.awarded_points}/{item.max_points})
                                                    </span>
                                                )}
                                        </span>

                                        {item.topic && (
                                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                                {item.topic.name}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-500 dark:text-slate-400">
                                        <span>
                                            {item.difficulty_label
                                                ? t(`difficulty.${item.difficulty_label}`)
                                                : ''}{' '}
                                            <span dir="ltr">
                                                (b={item.item_difficulty >= 0
                                                    ? `+${item.item_difficulty}`
                                                    : item.item_difficulty}
                                                )
                                            </span>
                                        </span>
                                        <span dir="ltr">
                                            θ: {item.theta_before} → {item.theta_after}
                                        </span>
                                        <span dir="ltr">{item.response_time_seconds}s</span>
                                        {!canProvideFeedback && item.question_id && (
                                            <button
                                                type="button"
                                                onClick={() => setReportingQuestionId(item.question_id)}
                                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] font-sans font-semibold text-slate-600 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-700 dark:hover:text-amber-300 cursor-pointer"
                                            >
                                                <AlertTriangle className="h-3 w-3" />
                                                {t('reports.flag_btn')}
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <RichTextRenderer
                                    text={item.stem}
                                    className="font-semibold text-slate-900 dark:text-white leading-relaxed whitespace-pre-wrap"
                                />

                                <QuestionRichContent
                                    imageUrl={item.image_url}
                                    audioUrl={item.audio_url}
                                    codeSnippet={item.code_snippet}
                                />

                                {item.question_type === 'essay' ? (
                                    <div className="space-y-3 text-xs">
                                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-1">
                                            <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                                                {t('results.your_answer')}
                                            </div>
                                            <div className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-line leading-relaxed">
                                                {item.selected_option || '—'}
                                            </div>
                                        </div>

                                        {item.grader_feedback && (
                                            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5 space-y-1">
                                                <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                                                    {t('grading.feedback_label')}
                                                </div>
                                                <div className="text-xs text-emerald-900 dark:text-emerald-100 whitespace-pre-line">
                                                    {item.grader_feedback}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ) : ['numeric', 'short_answer'].includes(item.question_type) ? (
                                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                                        <div
                                            className={`rounded-xl border px-3.5 py-2.5 ${
                                                item.is_correct
                                                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100'
                                                    : 'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-100'
                                            }`}
                                        >
                                            <div className="text-[10px] uppercase font-bold opacity-75">
                                                {t('results.your_answer')}
                                            </div>
                                            <div className="font-mono font-bold text-sm mt-0.5" dir="ltr">
                                                {item.selected_option}
                                            </div>
                                        </div>
                                        <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40 px-3.5 py-2.5 text-emerald-900 dark:text-emerald-100">
                                            <div className="text-[10px] uppercase font-bold opacity-75">
                                                {t('detail.correct_option')}
                                            </div>
                                            <div className="font-mono font-bold text-sm mt-0.5" dir="ltr">
                                                {item.question_type === 'short_answer' &&
                                                Array.isArray(item.answer_config?.accepted_answers)
                                                    ? item.answer_config.accepted_answers.join(' / ')
                                                    : item.correct_option}
                                                {item.question_type === 'numeric' && item.answer_config?.unit
                                                    ? ` ${item.answer_config.unit}`
                                                    : ''}
                                            </div>
                                        </div>
                                    </div>
                                ) : item.question_type === 'ordering' ? (
                                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                                        {(() => {
                                            const byId = Object.fromEntries(
                                                (item.options || []).map((o) => [String(o.id), o.text])
                                            );
                                            const chosenList = String(item.selected_option || '')
                                                .split(',')
                                                .map((s) => s.trim())
                                                .filter(Boolean);
                                            const correctList = String(item.correct_option || '')
                                                .split(',')
                                                .map((s) => s.trim())
                                                .filter(Boolean);
                                            return (
                                                <>
                                                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1.5">
                                                        <div className="text-[10px] font-bold uppercase text-slate-500">
                                                            {t('results.your_answer')}
                                                        </div>
                                                        {chosenList.map((id, idx) => (
                                                            <div key={idx} className="text-slate-800 dark:text-slate-100">
                                                                {idx + 1}. {byId[id] ?? id}
                                                            </div>
                                                        ))}
                                                    </div>
                                                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 space-y-1.5">
                                                        <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                                                            {t('detail.correct_option')}
                                                        </div>
                                                        {correctList.map((id, idx) => (
                                                            <div key={idx} className="text-emerald-900 dark:text-emerald-100">
                                                                {idx + 1}. {byId[id] ?? id}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </>
                                            );
                                        })()}
                                    </div>
                                ) : item.question_type === 'matching' ? (
                                    <div className="space-y-2 text-xs">
                                        {(() => {
                                            const pairs = item.answer_config?.pairs || [];
                                            const rightById = Object.fromEntries(
                                                pairs.map((p) => [p.right_id, p.right])
                                            );
                                            const chosenMap = {};
                                            String(item.selected_option || '')
                                                .split(',')
                                                .filter((s) => s.includes(':'))
                                                .forEach((s) => {
                                                    const [l, r] = s.split(':');
                                                    chosenMap[l] = r;
                                                });
                                            return pairs.map((p) => {
                                                const chosenRightId = chosenMap[p.id];
                                                const ok = chosenRightId === p.right_id;
                                                return (
                                                    <div
                                                        key={p.id}
                                                        className={`rounded-xl border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 ${
                                                            ok
                                                                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30'
                                                                : 'border-rose-200 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/30'
                                                        }`}
                                                    >
                                                        <span className="font-semibold text-slate-900 dark:text-white">
                                                            {p.left}
                                                        </span>
                                                        <span className="text-slate-600 dark:text-slate-300">
                                                            {t('results.your_answer')}:{' '}
                                                            <strong>{rightById[chosenRightId] ?? '—'}</strong>
                                                            {!ok && (
                                                                <span className="text-emerald-700 dark:text-emerald-300 ms-2">
                                                                    ({t('results.correct')}: {p.right})
                                                                </span>
                                                            )}
                                                        </span>
                                                    </div>
                                                );
                                            });
                                        })()}
                                    </div>
                                ) : (
                                <div className="grid sm:grid-cols-2 gap-2.5">
                                    {item.options.map((opt) => {
                                        const chosenKeys = String(item.selected_option ?? '')
                                            .split(',')
                                            .map((s) => s.trim())
                                            .filter(Boolean);
                                        const answerKeys = String(item.correct_option ?? '')
                                            .split(',')
                                            .map((s) => s.trim())
                                            .filter(Boolean);
                                        const isChosen = chosenKeys.includes(opt.id);
                                        const isAnswer = answerKeys.includes(opt.id);

                                        let style =
                                            'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-200';
                                        if (isAnswer) {
                                            style =
                                                'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100 font-medium';
                                        } else if (isChosen && !isAnswer) {
                                            style =
                                                'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-950 dark:text-rose-100';
                                        }

                                        return (
                                            <div
                                                key={opt.id}
                                                className={`rounded-xl border px-3.5 py-2.5 text-sm flex items-start gap-2.5 ${style}`}
                                            >
                                                <span className="uppercase font-mono text-xs font-bold pt-0.5">
                                                    {opt.id}.
                                                </span>
                                                <span className="flex-1">
                                                    <RichTextRenderer text={opt.text} inline />
                                                </span>
                                                {isAnswer && (
                                                    <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                                                        {t('results.correct')}
                                                    </span>
                                                )}
                                                {isChosen && !isAnswer && (
                                                    <span className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">
                                                        {t('results.your_answer')}
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                                )}

                                {item.explanation && (
                                    <div className="rounded-xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 px-4 py-3 text-xs text-indigo-950 dark:text-indigo-200 leading-relaxed">
                                        <strong className="font-semibold">{t('results.explanation')}:</strong>{' '}
                                        <RichTextRenderer text={item.explanation} inline />
                                    </div>
                                )}

                                {!item.is_correct &&
                                    item.grading_status !== 'pending' &&
                                    item.question_id && (
                                        <div className="space-y-2.5 pt-1">
                                            {!canAiTutor ? (
                                                <ProFeatureGate
                                                    compact
                                                    allowed={false}
                                                    title={t('pro_student.ask_ai_tutor_btn')}
                                                    description={t('pro_student.locked_tutor')}
                                                    planLabel="Student Pro"
                                                >
                                                    <div className="rounded-xl border border-violet-200 dark:border-violet-800/60 bg-violet-50/70 dark:bg-violet-950/30 p-3 text-xs text-slate-700 dark:text-slate-200">
                                                        Step-by-step Socratic tutor guidance explains why your choice missed and reveals the solution path.
                                                    </div>
                                                </ProFeatureGate>
                                            ) : (
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <button
                                                        type="button"
                                                        disabled={Boolean(itemTutors[item.id]?.loading)}
                                                        onClick={() => askItemTutor(item)}
                                                        className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50 dark:bg-violet-950/40 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 disabled:opacity-50 cursor-pointer"
                                                    >
                                                        {itemTutors[item.id]?.loading ? (
                                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                        ) : (
                                                            <Bot className="h-3.5 w-3.5" />
                                                        )}
                                                        <span>{t('pro_student.ask_ai_tutor_btn')}</span>
                                                    </button>
                                                </div>
                                            )}
                                            {itemTutors[item.id]?.error && (
                                                <p className="text-xs text-rose-600 dark:text-rose-400">
                                                    {itemTutors[item.id].error}
                                                </p>
                                            )}
                                            {itemTutors[item.id]?.text && (
                                                <div className="rounded-xl border border-violet-200 dark:border-violet-800/60 bg-violet-50/70 dark:bg-violet-950/30 p-3.5 space-y-1.5 text-xs">
                                                    <div className="font-bold text-violet-800 dark:text-violet-300 flex items-center gap-1.5">
                                                        <Bot className="h-3.5 w-3.5" />
                                                        <span>{t('pro_student.ai_tutor_heading')}</span>
                                                    </div>
                                                    <RichTextRenderer
                                                        text={itemTutors[item.id].text}
                                                        className="text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap"
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    )}
                            </article>
                        ))}
                    </div>
                </section>
                    </>
                )}
                </div>

                {reportingQuestionId && (
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label={t('reports.modal_title')}
                        onClick={(e) => {
                            if (e.target === e.currentTarget && !reportSubmitting) {
                                setReportingQuestionId(null);
                            }
                        }}
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs print:hidden"
                    >
                        <form
                            onSubmit={submitItemReport}
                            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
                        >
                            <div className="flex items-center justify-between">
                                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                                    {t('reports.modal_title')}
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setReportingQuestionId(null)}
                                    aria-label={t('teacher.close_form')}
                                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('reports.reason_label')}
                                </label>
                                <select
                                    value={reportReason}
                                    onChange={(e) => setReportReason(e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                                >
                                    <option value="typo">{t('reports.reason_typo')}</option>
                                    <option value="wrong_answer">{t('reports.reason_wrong_answer')}</option>
                                    <option value="unclear">{t('reports.reason_unclear')}</option>
                                    <option value="technical_media">{t('reports.reason_technical_media')}</option>
                                    <option value="other">{t('reports.reason_other')}</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('reports.notes_label')}
                                </label>
                                <textarea
                                    rows={3}
                                    value={reportNotes}
                                    onChange={(e) => setReportNotes(e.target.value)}
                                    placeholder={t('reports.notes_placeholder')}
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                                />
                            </div>
                            <div className="flex items-center justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setReportingQuestionId(null)}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                >
                                    {t('teacher.cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={reportSubmitting}
                                    className="rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                                >
                                    {t('reports.submit_btn')}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {!resultsHidden && (
                <PrintReportShell
                    reportType={t('report.type_assessment')}
                    title={exam.title}
                    subtitle={`${t('results.stopping_criterion')} ${t(`term.${attempt.termination_reason}`)}`}
                    teacherBranding={teacherBranding}
                    meta={[
                        { label: t('detail.candidate'), value: `${candidateName}${candidateEmail ? ` (${candidateEmail})` : ''}` },
                        { label: t('detail.topic'), value: exam.topic?.name ?? t('dash.general') },
                        { label: t('teacher.irt_model'), value: exam.adaptive_mode === 'irt_2pl' ? '2PL IRT' : '3PL IRT', ltr: true },
                        {
                            label: t('report.completed_date'),
                            value: attempt.completed_at
                                ? new Date(attempt.completed_at).toLocaleString(
                                      locale === 'ar' ? 'ar-EG' : 'en-US'
                                  )
                                : '—',
                            ltr: true,
                        },
                    ]}
                >
                    <PrintKpiGrid
                        items={[
                            {
                                label: t('dash.col_status'),
                                value: attempt.passed ? t('results.passed') : t('results.failed'),
                                toneClass: attempt.passed ? 'text-emerald-700' : 'text-rose-700',
                                sub: t(`band.${attempt.proficiency_band}`),
                            },
                            {
                                label: t('results.scaled_score'),
                                value: `${attempt.final_score}/100`,
                                toneClass: 'text-indigo-700',
                                ltr: true,
                                sub: `${t('results.passing_score')}: ${exam.passing_score}/100`,
                                subLtr: true,
                            },
                            {
                                label: t('results.ability_theta'),
                                value: attempt.current_theta >= 0 ? `+${attempt.current_theta}` : attempt.current_theta,
                                ltr: true,
                                sub: `SE ± ${attempt.current_se}`,
                                subLtr: true,
                            },
                            {
                                label: t('results.item_accuracy'),
                                value: `${accuracy}%`,
                                ltr: true,
                                sub: `${attempt.correct_count}/${attempt.questions_answered} · ${formatDuration(attempt.duration_seconds)}`,
                                subLtr: true,
                            },
                        ]}
                    />

                    {attempt.instructor_feedback && (
                        <section className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 print-avoid-break">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800 mb-1">
                                {t('feedback.heading')}
                            </div>
                            <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                                {attempt.instructor_feedback}
                            </p>
                        </section>
                    )}

                    {topicBreakdown?.length > 0 && (
                        <section className="print-avoid-break">
                            <PrintSectionHeading title={t('results.domain_mastery')} />
                            <table className="w-full border-collapse border border-slate-300 text-[11px]">
                                <thead className="bg-slate-100 text-slate-700 font-bold">
                                    <tr>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('detail.topic')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('results.item_accuracy')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('dash.col_items')}</th>
                                        <th className="border border-slate-300 px-3 py-1.5 text-start">{t('results.avg_difficulty')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {topicBreakdown.map((item) => (
                                        <tr key={item.topic}>
                                            <td className="border border-slate-300 px-3 py-1.5 font-semibold">{item.topic}</td>
                                            <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold" dir="ltr">
                                                {item.accuracy}%
                                            </td>
                                            <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                                {item.correct}/{item.total}
                                            </td>
                                            <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                                b = {item.avg_difficulty >= 0 ? `+${item.avg_difficulty}` : item.avg_difficulty}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </section>
                    )}

                    {review?.length > 0 && (
                        <section>
                            <PrintSectionHeading
                                title={t('results.item_review')}
                                subtitle={`${attempt.questions_answered} ${t('dash.col_items')}`}
                            />
                            <table className="w-full border-collapse border border-slate-300 text-[11px]">
                                <thead className="bg-slate-100 text-slate-700 font-bold">
                                    <tr>
                                        <th className="border border-slate-300 px-2.5 py-1.5 text-start">#</th>
                                        <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('report.col_question')}</th>
                                        <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('report.col_chosen')}</th>
                                        <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('detail.correct_option')}</th>
                                        <th className="border border-slate-300 px-2.5 py-1.5 text-start">b</th>
                                        <th className="border border-slate-300 px-2.5 py-1.5 text-start">θ</th>
                                        <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_status')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {review.map((item) => (
                                        <tr key={item.id}>
                                            <td className="border border-slate-300 px-2.5 py-1.5 font-mono font-bold" dir="ltr">
                                                {item.step_number}
                                            </td>
                                            <td className="border border-slate-300 px-2.5 py-1.5">
                                                <div className="font-semibold text-slate-900">{item.stem}</div>
                                                {item.explanation && (
                                                    <div className="text-[10px] text-slate-600 mt-0.5">
                                                        {t('results.explanation')}: {item.explanation}
                                                    </div>
                                                )}
                                            </td>
                                            <td
                                                className={`border border-slate-300 px-2.5 py-1.5 font-bold ${
                                                    ['mcq', 'true_false', 'multi_select', 'numeric'].includes(
                                                        item.question_type || 'mcq'
                                                    )
                                                        ? 'font-mono'
                                                        : ''
                                                }`}
                                                dir={
                                                    ['mcq', 'true_false', 'multi_select', 'numeric'].includes(
                                                        item.question_type || 'mcq'
                                                    )
                                                        ? 'ltr'
                                                        : 'auto'
                                                }
                                            >
                                                {formatPrintAnswer(item, item.selected_option, false)}
                                            </td>
                                            <td
                                                className={`border border-slate-300 px-2.5 py-1.5 font-bold ${
                                                    ['mcq', 'true_false', 'multi_select', 'numeric'].includes(
                                                        item.question_type || 'mcq'
                                                    )
                                                        ? 'font-mono'
                                                        : ''
                                                }`}
                                                dir={
                                                    ['mcq', 'true_false', 'multi_select', 'numeric'].includes(
                                                        item.question_type || 'mcq'
                                                    )
                                                        ? 'ltr'
                                                        : 'auto'
                                                }
                                            >
                                                {formatPrintAnswer(item, item.correct_option, true)}
                                            </td>
                                            <td className="border border-slate-300 px-2.5 py-1.5 font-mono" dir="ltr">
                                                {item.item_difficulty >= 0 ? `+${item.item_difficulty}` : item.item_difficulty}
                                            </td>
                                            <td className="border border-slate-300 px-2.5 py-1.5 font-mono whitespace-nowrap" dir="ltr">
                                                {item.theta_before}→{item.theta_after}
                                            </td>
                                            <td className="border border-slate-300 px-2.5 py-1.5">
                                                <PrintStatusBadge
                                                    tone={item.is_correct ? 'pass' : 'fail'}
                                                    label={item.is_correct ? t('results.correct') : t('results.incorrect')}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </section>
                    )}
                </PrintReportShell>
                )}
            </div>
        </AppLayout>
    );
}
