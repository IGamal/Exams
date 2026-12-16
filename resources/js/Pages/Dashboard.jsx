import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity,
    ArrowRight,
    Award,
    BarChart3,
    Calendar,
    Clock,
    Compass,
    Crown,
    EyeOff,
    FolderKanban,
    GraduationCap,
    KeyRound,
    Lock,
    Play,
    RotateCcw,
    Search,
    ShieldAlert,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Target,
    Ticket,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { usePreferences } from '../Contexts/PreferencesContext';
import AppLayout from '../Layouts/AppLayout';

export default function Dashboard({
    topics,
    selectedTopic,
    exams,
    recentAttempts,
    enrolledGroups = [],
    assignedExams = [],
    studentSummary = null,
    stats,
}) {
    const { auth, siteSettings } = usePage().props;
    const { locale, t } = usePreferences();
    const user = auth?.user;
    const sub = user?.subscription;
    const joinForm = useForm({ code: '' });
    const [pinExam, setPinExam] = useState(null);
    const pinForm = useForm({ access_pin: '', voucher_code: '' });

    useEffect(() => {
        if (!pinExam) return;
        const handleEscape = (e) => {
            if (e.key === 'Escape' && !pinForm.processing) {
                setPinExam(null);
            }
        };
        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [pinExam, pinForm.processing]);

    // Catalog Search & Advanced Filters
    const [catalogSearch, setCatalogSearch] = useState('');
    const [progressFilter, setProgressFilter] = useState('all');
    const [featureFilter, setFeatureFilter] = useState('all');
    const [sortBy, setSortBy] = useState('default');

    const filteredExams = useMemo(() => {
        const q = catalogSearch.trim().toLowerCase();

        const list = exams.filter((exam) => {
            const matchesSearch =
                !q ||
                exam.title.toLowerCase().includes(q) ||
                (exam.description ?? '').toLowerCase().includes(q) ||
                (exam.topic?.name ?? '').toLowerCase().includes(q) ||
                (exam.creator?.name ?? '').toLowerCase().includes(q);

            const matchesProgress =
                progressFilter === 'all' ||
                (progressFilter === 'not_started' && !exam.active_attempt_id && !exam.best_attempt) ||
                (progressFilter === 'in_progress' && Boolean(exam.active_attempt_id)) ||
                (progressFilter === 'completed' && Boolean(exam.best_attempt));

            const matchesFeature =
                featureFilter === 'all' ||
                (featureFilter === 'irt_3pl' && exam.adaptive_mode === 'irt_3pl') ||
                (featureFilter === 'irt_2pl' && exam.adaptive_mode === 'irt_2pl') ||
                (featureFilter === 'practice' && Boolean(exam.can_practice)) ||
                (featureFilter === 'open_access' && !exam.requires_pin && (!exam.requires_voucher || exam.has_enrollment)) ||
                (featureFilter === 'pin' && Boolean(exam.requires_pin || (exam.requires_voucher && !exam.has_enrollment))) ||
                (featureFilter === 'proctored' && Boolean(exam.proctoring_enabled));

            return matchesSearch && matchesProgress && matchesFeature;
        });

        if (sortBy === 'shortest_time') {
            return [...list].sort((a, b) => (a.time_limit_minutes ?? 0) - (b.time_limit_minutes ?? 0));
        }
        if (sortBy === 'fewest_items') {
            return [...list].sort((a, b) => (a.max_questions ?? 0) - (b.max_questions ?? 0));
        }
        if (sortBy === 'most_items') {
            return [...list].sort((a, b) => (b.questions_count ?? 0) - (a.questions_count ?? 0));
        }
        if (sortBy === 'highest_pass') {
            return [...list].sort((a, b) => (b.passing_score ?? 0) - (a.passing_score ?? 0));
        }

        return list;
    }, [exams, catalogSearch, progressFilter, featureFilter, sortBy]);

    const hasActiveCatalogFilters =
        catalogSearch.trim() !== '' || progressFilter !== 'all' || featureFilter !== 'all' || sortBy !== 'default';

    const clearCatalogFilters = () => {
        setCatalogSearch('');
        setProgressFilter('all');
        setFeatureFilter('all');
        setSortBy('default');
    };

    const startPractice = (exam) => {
        if (!user) {
            router.visit('/login');
            return;
        }
        router.post(`/exams/${exam.id}/start`, { practice: true });
    };

    const submitJoinGroup = (e) => {
        e.preventDefault();
        joinForm.post('/groups/join', {
            preserveScroll: true,
            onSuccess: () => joinForm.reset(),
        });
    };

    const filterTopic = (slug) => {
        router.get('/', slug ? { topic: slug } : {}, { preserveState: true, preserveScroll: true });
    };

    const startExam = (exam) => {
        if (!user) {
            router.visit('/login');
            return;
        }
        const needsPin = Boolean(exam?.requires_pin);
        const needsVoucher = Boolean(exam?.requires_voucher && !exam?.has_enrollment);
        if (needsPin || needsVoucher) {
            pinForm.reset();
            pinForm.clearErrors();
            setPinExam({ ...exam, _needsPin: needsPin, _needsVoucher: needsVoucher });
            return;
        }
        router.post(`/exams/${exam.id}/start`);
    };

    const submitPinStart = (e) => {
        e.preventDefault();
        if (!pinExam) return;
        pinForm.post(`/exams/${pinExam.id}/start`, {
            preserveScroll: true,
        });
    };

    const customTagline =
        locale === 'ar'
            ? siteSettings?.tagline_ar?.trim() || ''
            : siteSettings?.tagline_en?.trim() || '';

    const urgentAttempts = useMemo(() => {
        if (!user) return [];
        const byAttemptId = new Map();
        const addItem = (attemptId, examObj, isPractice, groupName = null) => {
            if (!attemptId || byAttemptId.has(attemptId)) return;
            byAttemptId.set(attemptId, {
                attemptId,
                examTitle: examObj?.title || 'Exam',
                isPractice,
                groupName,
            });
        };
        assignedExams.forEach((a) => {
            addItem(a.active_attempt_id, a.exam, false, a.group?.name || null);
            addItem(a.active_practice_attempt_id, a.exam, true, a.group?.name || null);
        });
        exams.forEach((ex) => {
            addItem(ex.active_attempt_id, ex, false, null);
            addItem(ex.active_practice_attempt_id, ex, true, null);
        });
        return Array.from(byAttemptId.values());
    }, [user, assignedExams, exams]);

    return (
        <AppLayout>
            <Head title={t('dash.page_title')} />

            {/* Hero Banner: full hero for guests, slim status header for signed-in users */}
            {!user ? (
                <section className="border-b border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900">
                    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 lg:py-12">
                        <div className="grid lg:grid-cols-12 gap-8 items-center">
                            <div className="lg:col-span-7 space-y-4">
                                <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                                    <Sparkles className="h-3.5 w-3.5" />
                                    {t('dash.pill')}
                                </div>
                                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                                    {t('dash.hero_title_1')}{' '}
                                    <span className="text-indigo-600 dark:text-indigo-400">{t('dash.hero_title_2')}</span>
                                </h1>
                                <p className="text-slate-600 dark:text-slate-300 text-base max-w-2xl leading-relaxed">
                                    {customTagline ? `${customTagline} — ${t('dash.hero_body')}` : t('dash.hero_body')}
                                </p>
                                <div className="flex flex-wrap items-center gap-3 pt-2">
                                    <Link
                                        href="/login"
                                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
                                    >
                                        {t('dash.cta_login')}
                                        <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                                    </Link>
                                    <Link
                                        href="/register"
                                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                                    >
                                        {t('dash.cta_register')}
                                    </Link>
                                </div>
                            </div>

                            <div className="lg:col-span-5 grid grid-cols-3 gap-3">
                                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 p-4">
                                    <Compass className="h-5 w-5 text-indigo-600 dark:text-indigo-400 mb-2" />
                                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                                        {stats.published_exams}
                                    </div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {t('dash.stat_exams')}
                                    </div>
                                </div>
                                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 p-4">
                                    <SlidersHorizontal className="h-5 w-5 text-cyan-600 dark:text-cyan-400 mb-2" />
                                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                                        {stats.calibrated_items}
                                    </div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {t('dash.stat_items')}
                                    </div>
                                </div>
                                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 p-4">
                                    <Award className="h-5 w-5 text-emerald-600 dark:text-emerald-400 mb-2" />
                                    <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                                        {stats.completed_attempts}
                                    </div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {t('dash.stat_runs')}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <section className="border-b border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900">
                    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
                        <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                                    <Sparkles className="h-3 w-3" />
                                    {t('dash.pill')}
                                </span>
                                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                                    {user.name}
                                </h1>
                            </div>
                            {customTagline && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                    {customTagline}
                                </p>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200">
                                <Compass className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                <strong className="font-extrabold">{stats.published_exams}</strong> {t('dash.stat_exams')}
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200">
                                <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                                <strong className="font-extrabold">{stats.calibrated_items}</strong> {t('dash.stat_items')}
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200">
                                <Award className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                <strong className="font-extrabold">{stats.completed_attempts}</strong> {t('dash.stat_runs')}
                            </span>
                        </div>
                    </div>
                </section>
            )}

            {/* Main Catalog + Recent Activity */}
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
                {/* Urgent Active Attempts Strip */}
                {user && urgentAttempts.length > 0 && (
                    <section className="rounded-2xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/90 dark:bg-amber-950/35 p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-start sm:items-center gap-3">
                            <div className="h-10 w-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                                <RotateCcw className="h-5 w-5" />
                            </div>
                            <div>
                                <h2 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                                    {t('dash.resume_urgent_heading')}
                                </h2>
                                <p className="text-xs text-amber-800/90 dark:text-amber-300/90">
                                    {t('dash.resume_urgent_sub')}
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {urgentAttempts.map((item) => (
                                <Link
                                    key={item.attemptId}
                                    href={`/attempts/${item.attemptId}`}
                                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors ${
                                        item.isPractice
                                            ? 'bg-violet-600 hover:bg-violet-700'
                                            : 'bg-amber-600 hover:bg-amber-700'
                                    }`}
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span>{item.examTitle}</span>
                                    <span className="opacity-85">
                                        ({item.isPractice ? t('practice.resume_btn') : t('dash.resume_exam')})
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </section>
                )}
                {/* Student Hub Quick Summary Strip */}
                {user && studentSummary && (
                    <section className="rounded-2xl border border-indigo-200/70 dark:border-indigo-800/50 bg-gradient-to-r from-indigo-50/80 via-white to-emerald-50/60 dark:from-indigo-950/35 dark:via-slate-900 dark:to-emerald-950/25 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                            <div className="h-11 w-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                <GraduationCap className="h-5 w-5" />
                            </div>
                            <div>
                                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                                    {t('student_hub.banner_title')}
                                </h2>
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                    {t('student_hub.banner_sub', {
                                        completed: studentSummary.completed_count ?? 0,
                                        certs: studentSummary.certificates_count ?? 0,
                                        mistakes: studentSummary.open_mistakes_count ?? 0,
                                    })}
                                </p>
                                {studentSummary.practice_limit !== null &&
                                    studentSummary.practice_limit !== undefined && (
                                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-indigo-100/80 dark:bg-indigo-900/50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200">
                                            {t('pro_student.practice_quota_label', {
                                                used: studentSummary.practice_used_30d ?? 0,
                                                limit: studentSummary.practice_limit,
                                            })}
                                        </span>
                                    )}
                                {sub?.tier?.is_pro && (
                                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                                        <Crown className="h-3 w-3" />
                                        {locale === 'ar' ? sub.tier.name_ar || sub.tier.name_en : sub.tier.name_en}
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <Link
                                href="/student/mistakes"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                            >
                                <Target className="h-3.5 w-3.5" />
                                {t('student_hub.open_mistakes', { count: studentSummary.open_mistakes_count ?? 0 })}
                            </Link>
                            <Link
                                href="/student"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                            >
                                <GraduationCap className="h-3.5 w-3.5" />
                                {t('student_hub.open_hub_btn')}
                            </Link>
                        </div>
                    </section>
                )}

                {/* User's Enrolled Groups & Assigned Exams (prioritized above public catalog) */}
                {user && (
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-2.5">
                                <FolderKanban className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                                <div>
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                        {t('dash.groups_title')}
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {t('dash.groups_sub')}
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-1">
                                <form onSubmit={submitJoinGroup} className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        dir="ltr"
                                        value={joinForm.data.code}
                                        onChange={(e) => joinForm.setData('code', e.target.value)}
                                        placeholder={t('dash.join_group_placeholder')}
                                        className="w-36 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-1.5 text-xs font-mono uppercase text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                                        required
                                    />
                                    <button
                                        type="submit"
                                        disabled={joinForm.processing}
                                        className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                                    >
                                        {t('dash.join_group_btn')}
                                    </button>
                                </form>
                                {joinForm.errors.code && (
                                    <p className="text-xs text-rose-600 dark:text-rose-400">
                                        {joinForm.errors.code}
                                    </p>
                                )}
                            </div>
                        </div>

                        {enrolledGroups.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                {enrolledGroups.map((grp) => (
                                    <span
                                        key={grp.id}
                                        className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                                    >
                                        <span
                                            className="h-2 w-2 rounded-full"
                                            style={{ backgroundColor: grp.color || '#4f46e5' }}
                                        />
                                        {grp.name}
                                        <span className="font-mono text-[10px] text-slate-400">{grp.code}</span>
                                    </span>
                                ))}
                            </div>
                        )}

                        {assignedExams.length > 0 && (
                            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
                                {assignedExams.map((a) => (
                                    <div
                                        key={a.id}
                                        className="rounded-xl border border-indigo-200/70 dark:border-indigo-800/50 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 flex flex-col justify-between gap-3"
                                    >
                                        <div className="space-y-1.5">
                                            <div className="flex items-center justify-between gap-2 text-[11px]">
                                                <span
                                                    className="font-semibold"
                                                    style={{ color: a.group?.color || '#4f46e5' }}
                                                >
                                                    {a.group?.name}
                                                </span>
                                                {a.due_at && (
                                                    <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                                        <Calendar className="h-3 w-3" />
                                                        {new Date(a.due_at).toLocaleDateString(
                                                            locale === 'ar' ? 'ar-EG' : 'en-US'
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-bold text-sm text-slate-900 dark:text-white">
                                                    {a.exam?.title}
                                                </span>
                                                {a.exam?.visibility === 'groups_only' && (
                                                    <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                                                        <Lock className="h-2.5 w-2.5" />
                                                        {t('visibility.groups_only')}
                                                    </span>
                                                )}
                                            </div>
                                            {a.notes && (
                                                <p className="text-xs text-slate-500 dark:text-slate-400">{a.notes}</p>
                                            )}
                                        </div>

                                        {a.active_attempt_id ? (
                                            <Link
                                                href={`/attempts/${a.active_attempt_id}`}
                                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600"
                                            >
                                                <RotateCcw className="h-3.5 w-3.5" />
                                                {t('dash.resume_exam')}
                                            </Link>
                                        ) : a.schedule_status === 'upcoming' ? (
                                            <button
                                                type="button"
                                                disabled
                                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                                            >
                                                <Lock className="h-3.5 w-3.5" />
                                                {t('exam_policy.upcoming_badge')}
                                            </button>
                                        ) : a.schedule_status === 'closed' ? (
                                            <button
                                                type="button"
                                                disabled
                                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                                            >
                                                <Lock className="h-3.5 w-3.5" />
                                                {t('exam_policy.closed_badge')}
                                            </button>
                                        ) : a.limit_reached ? (
                                            <button
                                                type="button"
                                                disabled
                                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                                            >
                                                <Lock className="h-3.5 w-3.5" />
                                                {t('exam_policy.limit_reached_badge')}
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => startExam(a.exam ?? { id: a.exam_id })}
                                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                                            >
                                                <Play className="h-3.5 w-3.5 fill-current" />
                                                {a.best_attempt ? t('dash.retake_exam') : t('dash.start_exam')}
                                            </button>
                                        )}

                                        {a.active_practice_attempt_id ? (
                                            <Link
                                                href={`/attempts/${a.active_practice_attempt_id}`}
                                                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-violet-200 dark:border-violet-700 bg-white/80 dark:bg-slate-900/60 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/50"
                                            >
                                                <RotateCcw className="h-3.5 w-3.5" />
                                                {t('practice.resume_btn')}
                                            </Link>
                                        ) : (
                                            a.exam?.can_practice &&
                                            a.schedule_status !== 'upcoming' && (
                                                <button
                                                    type="button"
                                                    onClick={() => startPractice(a.exam ?? { id: a.exam_id })}
                                                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-violet-200 dark:border-violet-700 bg-white/80 dark:bg-slate-900/60 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/50 cursor-pointer"
                                                >
                                                    <Sparkles className="h-3.5 w-3.5" />
                                                    {t('practice.start_btn')}
                                                </button>
                                            )
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* Topic filter bar + Advanced Search & Filters */}
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => filterTopic('')}
                                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                    !selectedTopic
                                        ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                            >
                                {t('dash.all_domains')}
                            </button>
                            {topics.map((topic) => (
                                <button
                                    key={topic.id}
                                    type="button"
                                    onClick={() => filterTopic(topic.slug)}
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                        selectedTopic === topic.slug
                                            ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    <span
                                        className="h-2 w-2 rounded-full"
                                        style={{ backgroundColor: topic.color }}
                                    />
                                    {topic.name}
                                </button>
                            ))}
                        </div>

                        <div className="flex items-center gap-4">
                            <Link
                                href="/verify"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                            >
                                <ShieldCheck className="h-3.5 w-3.5" />
                                {t('nav.verify')}
                            </Link>
                            {user?.is_instructor && (
                                <Link
                                    href="/teacher"
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                >
                                    {t('dash.open_teacher_panel')}
                                </Link>
                            )}
                            {user?.is_admin && (
                                <Link
                                    href="/admin"
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                                >
                                    {t('dash.open_admin_panel')}
                                </Link>
                            )}
                        </div>
                    </div>

                    {/* Search & Faceted Filter Toolbar */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center gap-3">
                        <div className="relative flex-1">
                            <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                            <input
                                type="text"
                                value={catalogSearch}
                                onChange={(e) => setCatalogSearch(e.target.value)}
                                placeholder={t('catalog.search_placeholder')}
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 ps-9 pe-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none"
                            />
                        </div>

                        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                            {user && (
                                <select
                                    value={progressFilter}
                                    onChange={(e) => setProgressFilter(e.target.value)}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                                >
                                    <option value="all">{t('catalog.progress_all')}</option>
                                    <option value="not_started">{t('catalog.progress_not_started')}</option>
                                    <option value="in_progress">{t('catalog.progress_in_progress')}</option>
                                    <option value="completed">{t('catalog.progress_completed')}</option>
                                </select>
                            )}

                            <select
                                value={featureFilter}
                                onChange={(e) => setFeatureFilter(e.target.value)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                            >
                                <option value="all">{t('catalog.feature_all')}</option>
                                <option value="practice">{t('catalog.feature_practice')}</option>
                                <option value="irt_3pl">3PL IRT</option>
                                <option value="irt_2pl">2PL IRT</option>
                                <option value="open_access">{t('catalog.feature_open')}</option>
                                <option value="pin">{t('catalog.feature_pin')}</option>
                                <option value="proctored">{t('catalog.feature_proctored')}</option>
                            </select>

                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                            >
                                <option value="default">{t('catalog.sort_default')}</option>
                                <option value="shortest_time">{t('catalog.sort_shortest')}</option>
                                <option value="fewest_items">{t('catalog.sort_fewest_items')}</option>
                                <option value="most_items">{t('catalog.sort_most_items')}</option>
                                <option value="highest_pass">{t('catalog.sort_highest_pass')}</option>
                            </select>

                            {hasActiveCatalogFilters && (
                                <button
                                    type="button"
                                    onClick={clearCatalogFilters}
                                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800/60 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                >
                                    <X className="h-3.5 w-3.5" />
                                    {t('catalog.clear_filters')}
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* Exam Grid */}
                {filteredExams.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                        <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                            {hasActiveCatalogFilters ? t('catalog.no_filter_matches') : t('dash.empty_domain')}
                        </p>
                        {hasActiveCatalogFilters && (
                            <button
                                type="button"
                                onClick={clearCatalogFilters}
                                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                                {t('catalog.clear_filters')}
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredExams.map((exam) => (
                            <article
                                key={exam.id}
                                className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm hover:shadow-md hover:border-indigo-200 dark:hover:border-indigo-700 transition-all"
                            >
                                <div>
                                    <div className="flex items-center justify-between gap-2 mb-3">
                                        {exam.topic ? (
                                            <span
                                                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                                                style={{
                                                    backgroundColor: `${exam.topic.color}18`,
                                                    color: exam.topic.color,
                                                }}
                                            >
                                                <span
                                                    className="h-1.5 w-1.5 rounded-full"
                                                    style={{ backgroundColor: exam.topic.color }}
                                                />
                                                {exam.topic.name}
                                            </span>
                                        ) : (
                                            <span className="text-xs text-slate-400">{t('dash.general')}</span>
                                        )}

                                        <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                                            {exam.adaptive_mode === 'irt_2pl' ? '2PL IRT' : '3PL IRT'}
                                        </span>
                                    </div>

                                    <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug mb-2">
                                        {exam.title}
                                    </h2>
                                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3 mb-3">
                                        {exam.description}
                                    </p>

                                    {(exam.requires_pin || exam.proctoring_enabled || exam.hide_results_until_close || exam.can_practice || exam.accommodation) && (
                                        <div className="flex flex-wrap items-center gap-1.5 mb-3">
                                            {exam.accommodation && (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                                    <Clock className="h-3 w-3" />
                                                    {t('acc.student_badge')}
                                                </span>
                                            )}
                                            {exam.can_practice && (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 dark:bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                                                    <Sparkles className="h-3 w-3" />
                                                    {t('practice.badge')}
                                                </span>
                                            )}
                                            {exam.requires_pin && (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                                    <KeyRound className="h-3 w-3" />
                                                    {t('pin.badge_short')}
                                                </span>
                                            )}
                                            {exam.proctoring_enabled && (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 dark:bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                                    <ShieldAlert className="h-3 w-3" />
                                                    {t('proctor.badge_short')}
                                                </span>
                                            )}
                                            {exam.hide_results_until_close && (
                                                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                                    <EyeOff className="h-3 w-3" />
                                                    {t('results_lock.badge_short')}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-4">
                                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 text-center border border-slate-100 dark:border-slate-800">
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                                                {t('dash.col_items')}
                                            </div>
                                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                                                {exam.min_questions}–{exam.max_questions}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                                                {t('dash.col_time')}
                                            </div>
                                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                                                {t('dash.minutes', { min: exam.time_limit_minutes })}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                                                {t('dash.col_level')}
                                            </div>
                                            <div
                                                className="text-xs font-bold font-mono text-slate-800 dark:text-slate-100 mt-0.5"
                                                dir="ltr"
                                            >
                                                {exam.difficulty_min}..
                                                {exam.difficulty_max > 0 ? `+${exam.difficulty_max}` : exam.difficulty_max}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                                        <span className="inline-flex items-center gap-1">
                                            <Target className="h-3.5 w-3.5 text-slate-400" />
                                            {t('dash.pass_score', { score: exam.passing_score })}
                                        </span>
                                        {exam.max_attempts ? (
                                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                                {t('exam_policy.attempts_used', {
                                                    used: exam.attempts_used ?? 0,
                                                    max: exam.max_attempts,
                                                })}
                                            </span>
                                        ) : (
                                            exam.creator?.name && (
                                                <span>{t('teacher.created_by', { name: exam.creator.name })}</span>
                                            )
                                        )}
                                    </div>

                                    {(exam.starts_at || exam.closes_at) && (
                                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                            <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                            {exam.starts_at && (
                                                <span>
                                                    {t('exam_policy.opens_short', {
                                                        date: new Date(exam.starts_at).toLocaleString(
                                                            locale === 'ar' ? 'ar-EG' : 'en-US'
                                                        ),
                                                    })}
                                                </span>
                                            )}
                                            {exam.closes_at && (
                                                <span>
                                                    {t('exam_policy.closes_short', {
                                                        date: new Date(exam.closes_at).toLocaleString(
                                                            locale === 'ar' ? 'ar-EG' : 'en-US'
                                                        ),
                                                    })}
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    {exam.best_attempt && (
                                        <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/40 px-3 py-2 text-xs">
                                            <span className="font-medium text-emerald-900 dark:text-emerald-200">
                                                {exam.best_attempt.results_hidden ? (
                                                    t('results_lock.pending_short')
                                                ) : (
                                                    <>
                                                        {t('dash.best_score')}:{' '}
                                                        <strong>{exam.best_attempt.final_score}/100</strong> (θ=
                                                        {exam.best_attempt.theta})
                                                    </>
                                                )}
                                            </span>
                                            <Link
                                                href={`/attempts/${exam.best_attempt.id}/results`}
                                                className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                                            >
                                                {t('dash.view_report')}
                                            </Link>
                                        </div>
                                    )}

                                    {exam.active_attempt_id ? (
                                        <Link
                                            href={`/attempts/${exam.active_attempt_id}`}
                                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-amber-600 transition-colors"
                                        >
                                            <RotateCcw className="h-4 w-4" />
                                            {t('dash.resume_exam')}
                                        </Link>
                                    ) : exam.schedule_status === 'upcoming' ? (
                                        <button
                                            type="button"
                                            disabled
                                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-200 dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                                        >
                                            <Lock className="h-3.5 w-3.5" />
                                            {t('exam_policy.upcoming_badge')}
                                        </button>
                                    ) : exam.schedule_status === 'closed' ? (
                                        <button
                                            type="button"
                                            disabled
                                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-200 dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                                        >
                                            <Lock className="h-3.5 w-3.5" />
                                            {t('exam_policy.closed_badge')}
                                        </button>
                                    ) : exam.limit_reached ? (
                                        <button
                                            type="button"
                                            disabled
                                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-200 dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-not-allowed"
                                        >
                                            <Lock className="h-3.5 w-3.5" />
                                            {t('exam_policy.limit_reached_badge')}
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => startExam(exam)}
                                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors cursor-pointer"
                                        >
                                            <Play className="h-4 w-4 fill-current" />
                                            {exam.best_attempt ? t('dash.retake_exam') : t('dash.start_exam')}
                                        </button>
                                    )}

                                    {exam.active_practice_attempt_id ? (
                                        <Link
                                            href={`/attempts/${exam.active_practice_attempt_id}`}
                                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/80 dark:bg-violet-950/40 px-4 py-2 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 transition-colors"
                                        >
                                            <RotateCcw className="h-3.5 w-3.5" />
                                            {t('practice.resume_btn')}
                                        </Link>
                                    ) : (
                                        exam.can_practice &&
                                        exam.schedule_status !== 'upcoming' && (
                                            <button
                                                type="button"
                                                onClick={() => startPractice(exam)}
                                                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/70 dark:bg-violet-950/30 px-4 py-2 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 transition-colors cursor-pointer"
                                            >
                                                <Sparkles className="h-3.5 w-3.5" />
                                                {t('practice.start_btn')}
                                            </button>
                                        )
                                    )}
                                </div>
                            </article>
                        ))}
                    </div>
                )}

                {/* User's Recent Attempts */}
                {user && recentAttempts.length > 0 && (
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <BarChart3 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                                <div>
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                        {t('dash.recent_title')}
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {t('dash.recent_sub')}
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-50/70 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    <tr>
                                        <th className="text-start px-6 py-3 font-semibold">{t('dash.col_exam')}</th>
                                        <th className="text-start px-4 py-3 font-semibold">{t('dash.col_status')}</th>
                                        <th className="text-start px-4 py-3 font-semibold">{t('dash.col_score')}</th>
                                        <th className="text-start px-4 py-3 font-semibold">{t('dash.col_theta')}</th>
                                        <th className="text-start px-4 py-3 font-semibold">{t('dash.col_items')}</th>
                                        <th className="text-end px-6 py-3 font-semibold">{t('dash.col_action')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {recentAttempts.map((attempt) => (
                                        <tr
                                            key={attempt.id}
                                            className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                                        >
                                            <td className="px-6 py-3.5 font-semibold text-slate-900 dark:text-white">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span>{attempt.exam_title}</span>
                                                    {attempt.is_practice && (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 dark:bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                                                            <Sparkles className="h-2.5 w-2.5" />
                                                            {t('practice.badge')}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5">
                                                {attempt.status === 'in_progress' ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                                                        <Clock className="h-3 w-3" /> {t('status.in_progress')}
                                                    </span>
                                                ) : attempt.results_hidden ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                                                        <Lock className="h-3 w-3" /> {t('results_lock.badge_short')}
                                                    </span>
                                                ) : attempt.passed ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                                        {t('dash.passed_badge')}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                                                        {t('results.failed')}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 font-bold text-slate-800 dark:text-slate-100">
                                                {attempt.results_hidden
                                                    ? '—'
                                                    : attempt.final_score !== null
                                                      ? `${attempt.final_score} / 100`
                                                      : '—'}
                                            </td>
                                            <td className="px-4 py-3.5 font-mono text-xs text-slate-700 dark:text-slate-300">
                                                {attempt.results_hidden || attempt.current_theta === null ? (
                                                    '—'
                                                ) : (
                                                    <>
                                                        {attempt.current_theta >= 0
                                                            ? `+${attempt.current_theta}`
                                                            : attempt.current_theta}{' '}
                                                        <span className="text-slate-400">± {attempt.current_se}</span>
                                                    </>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300 text-xs">
                                                {attempt.results_hidden
                                                    ? attempt.questions_answered
                                                    : `${attempt.correct_count}/${attempt.questions_answered}`}
                                            </td>
                                            <td className="px-6 py-3.5 text-end">
                                                {attempt.status === 'in_progress' ? (
                                                    <Link
                                                        href={`/attempts/${attempt.id}`}
                                                        className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                                                    >
                                                        {t('dash.continue')}
                                                    </Link>
                                                ) : (
                                                    <div className="inline-flex items-center gap-3">
                                                        {attempt.certificate_code && (
                                                            <Link
                                                                href={`/certificates/${attempt.certificate_code}`}
                                                                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                                                            >
                                                                <Award className="h-3.5 w-3.5" />
                                                                {t('cert.badge_short')}
                                                            </Link>
                                                        )}
                                                        <Link
                                                            href={`/attempts/${attempt.id}/results`}
                                                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                                        >
                                                            <Activity className="h-3.5 w-3.5" />
                                                            {t('dash.view_report')}
                                                        </Link>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}
            </div>

            {pinExam && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={pinExam._needsPin ? t('pin.modal_title') : t('pro.voucher_code_label')}
                    onClick={(e) => {
                        if (e.target === e.currentTarget && !pinForm.processing) {
                            setPinExam(null);
                        }
                    }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
                >
                    <form
                        onSubmit={submitPinStart}
                        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                                    {pinExam._needsVoucher && !pinExam._needsPin ? (
                                        <Ticket className="h-4 w-4" />
                                    ) : (
                                        <KeyRound className="h-4 w-4" />
                                    )}
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                        {pinExam._needsPin ? t('pin.modal_title') : t('pro.voucher_unlock_btn')}
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                                        {pinExam.title}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setPinExam(null)}
                                aria-label={t('teacher.close_form')}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {pinExam._needsPin && (
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                                    {t('pin.label')}
                                </label>
                                <input
                                    type="text"
                                    dir="ltr"
                                    value={pinForm.data.access_pin}
                                    onChange={(e) => pinForm.setData('access_pin', e.target.value)}
                                    placeholder={t('pin.placeholder')}
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 py-2.5 text-sm font-mono tracking-widest text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                                    required={pinExam._needsPin}
                                    autoFocus={pinExam._needsPin}
                                />
                                {pinForm.errors.access_pin && (
                                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                                        {pinForm.errors.access_pin}
                                    </p>
                                )}
                            </div>
                        )}

                        {pinExam._needsVoucher && (
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                                    {t('pro.voucher_code_label')}
                                </label>
                                <input
                                    type="text"
                                    dir="ltr"
                                    value={pinForm.data.voucher_code}
                                    onChange={(e) => pinForm.setData('voucher_code', e.target.value.toUpperCase())}
                                    placeholder={t('pro.voucher_code_placeholder')}
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                                    required={pinExam._needsVoucher}
                                    autoFocus={!pinExam._needsPin}
                                />
                                {pinForm.errors.voucher_code && (
                                    <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                                        {pinForm.errors.voucher_code}
                                    </p>
                                )}
                            </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setPinExam(null)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                                {t('teacher.cancel')}
                            </button>
                            <button
                                type="submit"
                                disabled={
                                    pinForm.processing ||
                                    (pinExam._needsPin && !pinForm.data.access_pin.trim()) ||
                                    (pinExam._needsVoucher && !pinForm.data.voucher_code.trim())
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                            >
                                <Play className="h-3.5 w-3.5 fill-current" />
                                {pinExam._needsVoucher && !pinExam._needsPin ? t('pro.voucher_unlock_btn') : t('pin.submit')}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </AppLayout>
    );
}
