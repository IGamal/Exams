import { Head, Link, router } from '@inertiajs/react';
import {
    Activity,
    ArrowLeft,
    Award,
    BarChart2,
    BookOpen,
    Calendar,
    CheckCircle2,
    Clock,
    Compass,
    FolderKanban,
    KeyRound,
    MessageSquare,
    Printer,
    UserMinus,
    UserPlus,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import PrintReportShell, {
    PrintKpiGrid,
    PrintSectionHeading,
    PrintStatusBadge,
} from '../../Components/PrintReportShell';
import AccommodationsCard from '../../Components/Teacher/AccommodationsCard';
import TeacherSidebar from '../../Components/Teacher/TeacherSidebar';
import TopicMasteryHeatmap from '../../Components/Teacher/TopicMasteryHeatmap';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function StudioStudentDetail({
    student,
    stats = {},
    groups = [],
    availableGroups = [],
    assignedExams = [],
    attempts = [],
    topicMastery = [],
    accommodations = [],
    managedExams = [],
    sidebarCounts = {},
}) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();
    const [selectedGroupId, setSelectedGroupId] = useState(
        availableGroups[0]?.id ? String(availableGroups[0].id) : ''
    );
    const [submittingGroup, setSubmittingGroup] = useState(false);

    const resendInvite = async () => {
        const ok = await confirm({
            title: t('confirm.action_title'),
            message: t('students.resend_confirm', { email: student.email }),
            tone: 'primary',
        });
        if (ok) {
            router.post(`/studio/students/${student.id}/resend-invite`, {}, { preserveScroll: true });
        }
    };

    const addToGroup = (e) => {
        e.preventDefault();
        if (!selectedGroupId || submittingGroup) return;
        setSubmittingGroup(true);
        router.post(
            `/studio/groups/${selectedGroupId}/members`,
            { user_id: student.id },
            {
                preserveScroll: true,
                onFinish: () => setSubmittingGroup(false),
            }
        );
    };

    const removeFromGroup = async (groupId) => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('groups.remove_member_confirm', { name: student.name }),
            tone: 'danger',
        });
        if (ok) {
            router.delete(`/studio/groups/${groupId}/members/${student.id}`, {
                preserveScroll: true,
            });
        }
    };

    return (
        <AppLayout>
            <Head title={`${student.name} · ${t('teacher.nav_students')}`} />

            <TeacherSidebar activeSection="students" counts={sidebarCounts}>
                <div className="space-y-6 print:hidden">
                {/* Back Link */}
                <div>
                    <Link
                        href="/teacher/students"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                        {t('student_detail.back_students')}
                    </Link>
                </div>

                {/* Student Profile Header Card */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                            <div className="h-16 w-16 rounded-2xl overflow-hidden bg-indigo-100 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-2xl font-extrabold shrink-0 border border-slate-200 dark:border-slate-700">
                                {student.avatar_url ? (
                                    <img
                                        src={student.avatar_url}
                                        alt={student.name}
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    student.name?.charAt(0)?.toUpperCase() ?? 'S'
                                )}
                            </div>
                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white truncate">
                                        {student.name}
                                    </h1>
                                    {student.must_change_password ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                            <Clock className="h-3 w-3" />
                                            {t('students.pending_pw_badge')}
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                            <CheckCircle2 className="h-3 w-3" />
                                            {t('students.active_badge')}
                                        </span>
                                    )}
                                    {!student.is_active && (
                                        <span className="rounded-full bg-rose-100 dark:bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                                            {t('detail.inactive')}
                                        </span>
                                    )}
                                </div>
                                <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                                    {student.email}
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                                    {student.headline && <span>{student.headline}</span>}
                                    {student.created_at && (
                                        <span>
                                            {t('student_detail.created_at')}:{' '}
                                            <span dir="ltr">
                                                {new Date(student.created_at).toLocaleDateString(
                                                    locale === 'ar' ? 'ar-EG' : 'en-US'
                                                )}
                                            </span>
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                {t('report.print_pdf')}
                            </button>
                            <button
                                type="button"
                                onClick={resendInvite}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer shrink-0"
                            >
                                <KeyRound className="h-3.5 w-3.5" />
                                {t('students.resend_btn')}
                            </button>
                        </div>
                    </div>
                </div>

                {/* KPI Stats Strip */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                            <span>{t('student_detail.kpi_attempts')}</span>
                            <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5" dir="ltr">
                            {stats.passed_attempts ?? 0}/{stats.completed_attempts ?? 0}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {stats.pass_rate !== null && stats.pass_rate !== undefined
                                ? `${stats.pass_rate}% ${t('teacher.pass_rate')}`
                                : t('teacher.across_published')}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                            <span>{t('student_detail.kpi_avg_score')}</span>
                            <BarChart2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        </div>
                        <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1.5" dir="ltr">
                            {stats.avg_score !== null && stats.avg_score !== undefined ? (
                                <>
                                    {stats.avg_score}
                                    <span className="text-xs font-bold text-slate-400 ms-0.5">/100</span>
                                </>
                            ) : (
                                '—'
                            )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('teacher.cohort_mean_score')}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                            <span>{t('student_detail.kpi_avg_theta')}</span>
                            <Compass className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
                        </div>
                        <div className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white mt-1.5" dir="ltr">
                            {stats.avg_theta !== null && stats.avg_theta !== undefined
                                ? stats.avg_theta >= 0
                                    ? `+${stats.avg_theta}`
                                    : stats.avg_theta
                                : '—'}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('teacher.bayesian_eap')}
                        </p>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                            <span>{t('student_detail.kpi_groups')}</span>
                            <FolderKanban className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5" dir="ltr">
                            {stats.groups_count ?? 0}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('teacher.assignments_count', { count: stats.assigned_exams_count ?? 0 })}
                        </p>
                    </div>
                </div>

                {/* Topic Mastery Heatmap */}
                <TopicMasteryHeatmap
                    topics={topicMastery}
                    title={t('mastery.student_title')}
                    subtitle={t('mastery.student_sub')}
                />

                {/* Groups & Assigned Exams */}
                <div className="grid lg:grid-cols-2 gap-6">
                    {/* Enrolled Groups */}
                    <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <FolderKanban className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                {t('student_detail.groups_title')}
                            </h2>
                        </div>

                        {availableGroups.length > 0 && (
                            <form onSubmit={addToGroup} className="flex flex-col sm:flex-row sm:items-center gap-2">
                                <select
                                    value={selectedGroupId}
                                    onChange={(e) => setSelectedGroupId(e.target.value)}
                                    className="w-full sm:flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none truncate"
                                >
                                    {availableGroups.map((g) => (
                                        <option key={g.id} value={String(g.id)}>
                                            {g.name} ({g.code})
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="submit"
                                    disabled={submittingGroup || !selectedGroupId}
                                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                                >
                                    <UserPlus className="h-3.5 w-3.5" />
                                    {t('student_detail.add_to_group')}
                                </button>
                            </form>
                        )}

                        {groups.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400">{t('student_detail.no_groups')}</p>
                        ) : (
                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                {groups.map((grp) => (
                                    <div key={grp.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                                        <div className="min-w-0 flex items-center gap-2.5">
                                            <span
                                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                                style={{ backgroundColor: grp.color || '#4f46e5' }}
                                            />
                                            <div className="min-w-0">
                                                <Link
                                                    href={`/teacher/groups/${grp.id}`}
                                                    className="font-semibold text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 truncate block"
                                                >
                                                    {grp.name}
                                                </Link>
                                                <div className="text-[11px] text-slate-400 flex items-center gap-2">
                                                    <span className="font-mono" dir="ltr">
                                                        {grp.code}
                                                    </span>
                                                    {grp.joined_at && (
                                                        <span>
                                                            · {t('student_detail.joined_at')}{' '}
                                                            <span dir="ltr">
                                                                {new Date(grp.joined_at).toLocaleDateString(
                                                                    locale === 'ar' ? 'ar-EG' : 'en-US'
                                                                )}
                                                            </span>
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => removeFromGroup(grp.id)}
                                            title={t('groups.remove_member')}
                                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/60 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer shrink-0"
                                        >
                                            <UserMinus className="h-3.5 w-3.5" />
                                            {t('groups.remove_btn')}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Assigned Adaptive Exams */}
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                            {t('student_detail.assigned_exams')}
                        </h2>

                        {assignedExams.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('student_detail.no_assigned')}
                            </p>
                        ) : (
                            <div className="space-y-2.5">
                                {assignedExams.map((a) => (
                                    <div
                                        key={a.id}
                                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3"
                                    >
                                        <div className="min-w-0 space-y-1">
                                            <Link
                                                href={`/studio/exams/${a.exam_id}`}
                                                className="font-semibold text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 truncate block"
                                            >
                                                {a.exam?.title}
                                            </Link>
                                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                                {a.group && (
                                                    <span
                                                        className="font-semibold"
                                                        style={{ color: a.group.color || '#4f46e5' }}
                                                    >
                                                        {a.group.name}
                                                    </span>
                                                )}
                                                {a.due_at && (
                                                    <span className="inline-flex items-center gap-1" dir="ltr">
                                                        <Calendar className="h-3 w-3" />
                                                        {new Date(a.due_at).toLocaleDateString(
                                                            locale === 'ar' ? 'ar-EG' : 'en-US'
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="shrink-0">
                                            {a.best_score !== null ? (
                                                <span
                                                    dir="ltr"
                                                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                                                        a.passed
                                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                                    }`}
                                                >
                                                    {a.best_score}/100
                                                </span>
                                            ) : a.in_progress_attempt_id ? (
                                                <span className="rounded-lg bg-amber-50 dark:bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                                                    {t('status.in_progress')}
                                                </span>
                                            ) : (
                                                <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                                    {t('student_detail.not_started')}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>

                {/* Individual Exam Accommodations */}
                <AccommodationsCard
                    mode="student"
                    student={student}
                    accommodations={accommodations}
                    managedExams={managedExams}
                />

                {/* Exam Attempts History */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                            {t('student_detail.attempts_title', { count: attempts.length })}
                        </h2>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                <tr>
                                    <th className="text-start px-6 py-3">{t('dash.col_exam')}</th>
                                    <th className="text-start px-4 py-3">{t('dash.col_status')}</th>
                                    <th className="text-start px-4 py-3">{t('dash.col_score')}</th>
                                    <th className="text-start px-4 py-3">{t('dash.col_theta')}</th>
                                    <th className="text-start px-4 py-3">{t('dash.col_items')}</th>
                                    <th className="text-end px-6 py-3">{t('dash.col_action')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {attempts.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-6 py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                                        >
                                            {t('student_detail.no_attempts')}
                                        </td>
                                    </tr>
                                ) : (
                                    attempts.map((a) => (
                                        <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                            <td className="px-6 py-3">
                                                <Link
                                                    href={`/studio/exams/${a.exam_id}`}
                                                    className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 text-xs sm:text-sm"
                                                >
                                                    {a.exam?.title}
                                                </Link>
                                                {a.exam?.topic && (
                                                    <span
                                                        className="inline-block ms-2 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                                        style={{
                                                            backgroundColor: `${a.exam.topic.color}18`,
                                                            color: a.exam.topic.color,
                                                        }}
                                                    >
                                                        {a.exam.topic.name}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                {a.status === 'in_progress' ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                                                        {t('status.in_progress')}
                                                    </span>
                                                ) : a.passed ? (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                        {t('dash.passed_badge')}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 dark:bg-rose-500/15 px-2.5 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
                                                        <XCircle className="h-3.5 w-3.5" />
                                                        {t('results.failed')}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-100" dir="ltr">
                                                {a.final_score !== null ? `${a.final_score}/100` : '—'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-mono text-xs text-slate-700 dark:text-slate-200" dir="ltr">
                                                    {a.current_theta} ± {a.current_se}
                                                </div>
                                                <div className="text-[10px] text-slate-400">
                                                    {t(`band.${a.proficiency_band}`)}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300" dir="ltr">
                                                {a.correct_count}/{a.questions_answered}
                                            </td>
                                            <td className="px-6 py-3 text-end">
                                                {a.status !== 'in_progress' && (
                                                    <div className="inline-flex items-center justify-end gap-2">
                                                        {a.instructor_feedback && (
                                                            <span
                                                                title={a.instructor_feedback}
                                                                className="inline-flex items-center rounded-md bg-emerald-50 dark:bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                                                            >
                                                                <MessageSquare className="h-3 w-3" />
                                                            </span>
                                                        )}
                                                        <Link
                                                            href={`/attempts/${a.id}/results`}
                                                            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                                        >
                                                            <Activity className="h-3.5 w-3.5" />
                                                            {t('dash.view_report')}
                                                        </Link>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
                </div>

                <PrintReportShell
                    reportType={t('report.type_student')}
                    title={student.name}
                    subtitle={student.headline || null}
                    meta={[
                        { label: t('auth.email'), value: student.email, ltr: true },
                        {
                            label: t('teacher.status'),
                            value: student.must_change_password
                                ? t('students.pending_pw_badge')
                                : t('students.active_badge'),
                        },
                        {
                            label: t('student_detail.created_at'),
                            value: student.created_at
                                ? new Date(student.created_at).toLocaleDateString(
                                      locale === 'ar' ? 'ar-EG' : 'en-US'
                                  )
                                : '—',
                            ltr: true,
                        },
                        {
                            label: t('student_detail.groups_title'),
                            value: groups.length > 0 ? groups.map((g) => g.name).join(', ') : '—',
                        },
                    ]}
                >
                    <PrintKpiGrid
                        items={[
                            {
                                label: t('student_detail.kpi_attempts'),
                                value: `${stats.passed_attempts ?? 0}/${stats.completed_attempts ?? 0}`,
                                toneClass: 'text-emerald-700',
                                ltr: true,
                                sub:
                                    stats.pass_rate !== null && stats.pass_rate !== undefined
                                        ? `${stats.pass_rate}% ${t('teacher.pass_rate')}`
                                        : null,
                            },
                            {
                                label: t('student_detail.kpi_avg_score'),
                                value: stats.avg_score !== null && stats.avg_score !== undefined ? `${stats.avg_score}/100` : '—',
                                toneClass: 'text-indigo-700',
                                ltr: true,
                            },
                            {
                                label: t('student_detail.kpi_avg_theta'),
                                value:
                                    stats.avg_theta !== null && stats.avg_theta !== undefined
                                        ? stats.avg_theta >= 0
                                            ? `+${stats.avg_theta}`
                                            : stats.avg_theta
                                        : '—',
                                ltr: true,
                            },
                            {
                                label: t('student_detail.kpi_groups'),
                                value: stats.groups_count ?? 0,
                                ltr: true,
                                sub: t('teacher.assignments_count', { count: stats.assigned_exams_count ?? 0 }),
                            },
                        ]}
                    />

                    {topicMastery.length > 0 && (
                        <section className="print-avoid-break">
                            <PrintSectionHeading title={t('mastery.student_title')} />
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
                                    {topicMastery.map((item) => (
                                        <tr key={`${item.topic_id ?? 'g'}-${item.topic}`}>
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

                    {assignedExams.length > 0 && (
                        <section className="print-avoid-break">
                            <PrintSectionHeading title={t('student_detail.assigned_exams')} />
                            <table className="w-full border-collapse border border-slate-300 text-[11px]">
                                <thead className="bg-slate-100 text-slate-700 font-bold">
                                    <tr>
                                        <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_exam')}</th>
                                        <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('comparison.col_group')}</th>
                                        <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_score')}</th>
                                        <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_status')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {assignedExams.map((a) => (
                                        <tr key={a.id}>
                                            <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">{a.exam?.title}</td>
                                            <td className="border border-slate-300 px-2.5 py-1.5">{a.group?.name}</td>
                                            <td className="border border-slate-300 px-2.5 py-1.5 font-mono font-bold" dir="ltr">
                                                {a.best_score !== null && a.best_score !== undefined ? `${a.best_score}/100` : '—'}
                                            </td>
                                            <td className="border border-slate-300 px-2.5 py-1.5">
                                                {a.completed_count > 0 ? (
                                                    <PrintStatusBadge
                                                        tone={a.passed ? 'pass' : 'fail'}
                                                        label={a.passed ? t('dash.passed_badge') : t('results.failed')}
                                                    />
                                                ) : a.in_progress_attempt_id ? (
                                                    <PrintStatusBadge tone="progress" label={t('status.in_progress')} />
                                                ) : (
                                                    <PrintStatusBadge tone="neutral" label={t('student_detail.not_started')} />
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </section>
                    )}

                    <section>
                        <PrintSectionHeading title={t('student_detail.attempts_title', { count: attempts.length })} />
                        <table className="w-full border-collapse border border-slate-300 text-[11px]">
                            <thead className="bg-slate-100 text-slate-700 font-bold">
                                <tr>
                                    <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_exam')}</th>
                                    <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_status')}</th>
                                    <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_score')}</th>
                                    <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_theta')}</th>
                                    <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('dash.col_items')}</th>
                                    <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('report.completed_date')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {attempts.map((a) => (
                                    <tr key={a.id}>
                                        <td className="border border-slate-300 px-2.5 py-1.5">
                                            <div className="font-semibold text-slate-900">{a.exam?.title}</div>
                                            {a.instructor_feedback && (
                                                <div className="text-[10px] text-indigo-800 mt-0.5">
                                                    {t('feedback.heading')}: {a.instructor_feedback}
                                                </div>
                                            )}
                                        </td>
                                        <td className="border border-slate-300 px-2.5 py-1.5">
                                            {a.status === 'in_progress' ? (
                                                <PrintStatusBadge tone="progress" label={t('status.in_progress')} />
                                            ) : a.passed ? (
                                                <PrintStatusBadge tone="pass" label={t('dash.passed_badge')} />
                                            ) : (
                                                <PrintStatusBadge tone="fail" label={t('results.failed')} />
                                            )}
                                        </td>
                                        <td className="border border-slate-300 px-2.5 py-1.5 font-bold" dir="ltr">
                                            {a.final_score !== null ? `${a.final_score}/100` : '—'}
                                        </td>
                                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono" dir="ltr">
                                            {a.current_theta} ± {a.current_se}
                                        </td>
                                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono" dir="ltr">
                                            {a.correct_count}/{a.questions_answered}
                                        </td>
                                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono" dir="ltr">
                                            {a.completed_at
                                                ? new Date(a.completed_at).toLocaleDateString(
                                                      locale === 'ar' ? 'ar-EG' : 'en-US'
                                                  )
                                                : '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                </PrintReportShell>
            </TeacherSidebar>
        </AppLayout>
    );
}
