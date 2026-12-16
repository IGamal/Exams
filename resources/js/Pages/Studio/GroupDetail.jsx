import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Activity,
    ArrowLeft,
    BookOpen,
    Calendar,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Clock,
    Copy,
    Edit3,
    Eye,
    EyeOff,
    FolderKanban,
    Mail,
    Plus,
    Printer,
    RefreshCw,
    Save,
    ShieldCheck,
    Trash2,
    TrendingUp,
    UserMinus,
    UserPlus,
    Users,
    X,
    XCircle,
    Zap,
} from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import PrintReportShell, {
    PrintKpiGrid,
    PrintSectionHeading,
    PrintStatusBadge,
} from '../../Components/PrintReportShell';
import TeacherSidebar from '../../Components/Teacher/TeacherSidebar';
import TopicMasteryHeatmap from '../../Components/Teacher/TopicMasteryHeatmap';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';
import { copyTextToClipboard } from '../../utils/clipboard';

function generateTempPassword(length = 10) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let out = '';
    for (let i = 0; i < length; i += 1) {
        out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
}

export default function StudioGroupDetail({
    group,
    exams = [],
    students = [],
    teachers = [],
    topicMastery = [],
    cohortReport = null,
    teacherBranding = null,
    sidebarCounts = {},
}) {
    const { auth } = usePage().props;
    const isAdmin = Boolean(auth?.user?.is_admin);
    const { t, locale } = usePreferences();
    const confirm = useConfirm();

    const [showEditForm, setShowEditForm] = useState(false);
    const [showCreateStudent, setShowCreateStudent] = useState(false);
    const [showPassword, setShowPassword] = useState(true);
    const [copiedCode, setCopiedCode] = useState(false);
    const [expandedAssignments, setExpandedAssignments] = useState({});

    const toggleAssignmentTable = (assignmentId) => {
        setExpandedAssignments((prev) => ({
            ...prev,
            [assignmentId]: !prev[assignmentId],
        }));
    };

    const groupForm = useForm({
        name: group.name,
        code: group.code,
        description: group.description ?? '',
        color: group.color || '#4f46e5',
        teacher_id: group.teacher_id ? String(group.teacher_id) : '',
        is_active: Boolean(group.is_active),
    });

    const memberForm = useForm({
        user_id: '',
        email: '',
    });

    const collabForm = useForm({
        user_id: '',
        email: '',
    });

    const groupCollaborators = group.collaborators ?? [];
    const availableCoTeachers = teachers.filter(
        (tch) =>
            String(tch.id) !== String(group.teacher_id) &&
            !groupCollaborators.some((c) => String(c.id) === String(tch.id))
    );

    const newStudentForm = useForm({
        name: '',
        email: '',
        password: generateTempPassword(),
        headline: '',
        group_id: String(group.id),
        send_email: true,
    });

    const assignForm = useForm({
        exam_id: exams[0]?.id ? String(exams[0].id) : '',
        due_at: '',
        notes: '',
    });

    const openEdit = () => {
        groupForm.setData({
            name: group.name,
            code: group.code,
            description: group.description ?? '',
            color: group.color || '#4f46e5',
            teacher_id: group.teacher_id ? String(group.teacher_id) : '',
            is_active: Boolean(group.is_active),
        });
        groupForm.clearErrors();
        setShowEditForm(true);
    };

    const submitEditGroup = (e) => {
        e.preventDefault();
        groupForm.put(`/studio/groups/${group.id}`, {
            preserveScroll: true,
            onSuccess: () => setShowEditForm(false),
        });
    };

    const deleteGroup = async () => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('groups.delete_confirm', { name: group.name }),
            tone: 'danger',
        });
        if (ok) {
            router.delete(`/studio/groups/${group.id}`);
        }
    };

    const submitAddMember = (e) => {
        e.preventDefault();
        memberForm.post(`/studio/groups/${group.id}/members`, {
            preserveScroll: true,
            onSuccess: () => memberForm.reset(),
        });
    };

    const submitCreateStudent = (e) => {
        e.preventDefault();
        newStudentForm.post('/studio/students', {
            preserveScroll: true,
            onSuccess: () => {
                newStudentForm.setData({
                    name: '',
                    email: '',
                    password: generateTempPassword(),
                    headline: '',
                    group_id: String(group.id),
                    send_email: true,
                });
                setShowCreateStudent(false);
            },
        });
    };

    const removeMember = async (memberId) => {
        const member = (group.members ?? []).find((m) => m.id === memberId);
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('groups.remove_member_confirm', { name: member?.name ?? '' }),
            tone: 'danger',
        });
        if (ok) {
            router.delete(`/studio/groups/${group.id}/members/${memberId}`, {
                preserveScroll: true,
            });
        }
    };

    const submitAssign = (e) => {
        e.preventDefault();
        assignForm.post(`/studio/groups/${group.id}/assignments`, {
            preserveScroll: true,
            onSuccess: () => assignForm.setData({ ...assignForm.data, due_at: '', notes: '' }),
        });
    };

    const removeAssignment = async (assignmentId) => {
        const assignment = (group.assignments ?? []).find((a) => a.id === assignmentId);
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('groups.remove_assignment_confirm', { title: assignment?.exam?.title ?? '' }),
            tone: 'danger',
        });
        if (ok) {
            router.delete(`/studio/groups/${group.id}/assignments/${assignmentId}`, {
                preserveScroll: true,
            });
        }
    };

    const copyJoinCode = async () => {
        const ok = await copyTextToClipboard(group.code);
        if (ok) {
            setCopiedCode(true);
            setTimeout(() => setCopiedCode(false), 1500);
        }
    };

    const members = group.members ?? [];
    const existingMemberIds = new Set(members.map((m) => m.id));
    const availableStudents = students.filter((s) => !existingMemberIds.has(s.id));

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    return (
        <AppLayout>
            <Head title={`${group.name} · ${t('groups.title')}`} />

            <TeacherSidebar activeSection="groups" counts={sidebarCounts}>
                <div className="space-y-6 print:hidden">
                {/* Back to Groups */}
                <div className="flex items-center justify-between">
                    <Link
                        href="/teacher/groups"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400"
                    >
                        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                        {t('groups.back_list')}
                    </Link>
                </div>

                {/* Group Summary Header */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <FolderKanban
                                    className="h-5 w-5 shrink-0"
                                    style={{ color: group.color || '#4f46e5' }}
                                />
                                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                                    {group.name}
                                </h1>
                                <button
                                    type="button"
                                    onClick={copyJoinCode}
                                    className="inline-flex items-center gap-1 font-mono text-xs rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                                    title={copiedCode ? t('teacher.copied') : t('teacher.join_code_label')}
                                >
                                    {copiedCode ? (
                                        <Check className="h-3 w-3 text-emerald-500" />
                                    ) : (
                                        <Copy className="h-3 w-3 text-slate-400" />
                                    )}
                                    {group.code}
                                </button>
                                {!group.is_active && (
                                    <span className="rounded-full bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 uppercase">
                                        {t('detail.inactive')}
                                    </span>
                                )}
                            </div>
                            {group.description && (
                                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                                    {group.description}
                                </p>
                            )}
                            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500 dark:text-slate-400">
                                <span>{t('groups.students_count', { count: group.students_count ?? members.length })}</span>
                                <span>{t('teacher.assignments_count', { count: (group.assignments ?? []).length })}</span>
                                {group.teacher && (
                                    <span>
                                        {t('groups.lead_teacher')}:{' '}
                                        <strong className="text-slate-700 dark:text-slate-200">
                                            {group.teacher.name}
                                        </strong>
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 print:hidden">
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                {t('report.print_pdf')}
                            </button>
                            <button
                                type="button"
                                onClick={() => (showEditForm ? setShowEditForm(false) : openEdit())}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                {showEditForm ? <X className="h-3.5 w-3.5" /> : <Edit3 className="h-3.5 w-3.5" />}
                                {showEditForm ? t('teacher.cancel') : t('groups.edit_group')}
                            </button>
                            {group.is_primary_owner && (
                                <button
                                    type="button"
                                    onClick={deleteGroup}
                                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800/60 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* Edit Group Form */}
                {showEditForm && (
                    <form
                        onSubmit={submitEditGroup}
                        className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('groups.edit_group')}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowEditForm(false)}
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className={isAdmin ? '' : 'sm:col-span-2'}>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('groups.name')}
                                </label>
                                <input
                                    type="text"
                                    value={groupForm.data.name}
                                    onChange={(e) => groupForm.setData('name', e.target.value)}
                                    className={inputClass}
                                    required
                                />
                                {groupForm.errors.name && (
                                    <p className="text-xs text-rose-600 mt-1">{groupForm.errors.name}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('groups.code')}
                                </label>
                                <input
                                    type="text"
                                    dir="ltr"
                                    value={groupForm.data.code}
                                    onChange={(e) => groupForm.setData('code', e.target.value)}
                                    className={`${inputClass} font-mono uppercase`}
                                />
                                {groupForm.errors.code && (
                                    <p className="text-xs text-rose-600 mt-1">{groupForm.errors.code}</p>
                                )}
                            </div>

                            {isAdmin && (
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('groups.lead_teacher')}
                                    </label>
                                    <select
                                        value={groupForm.data.teacher_id}
                                        onChange={(e) => groupForm.setData('teacher_id', e.target.value)}
                                        className={inputClass}
                                    >
                                        <option value="">{t('groups.no_teacher')}</option>
                                        {teachers.map((tch) => (
                                            <option key={tch.id} value={String(tch.id)}>
                                                {tch.name} ({t(`role.${tch.role}`)})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('admin.topic_color')}
                                </label>
                                <input
                                    type="color"
                                    value={groupForm.data.color}
                                    onChange={(e) => groupForm.setData('color', e.target.value)}
                                    className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1 py-1 cursor-pointer"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('teacher.description')}
                            </label>
                            <textarea
                                rows={2}
                                value={groupForm.data.description}
                                onChange={(e) => groupForm.setData('description', e.target.value)}
                                className={inputClass}
                                placeholder={t('groups.desc_placeholder')}
                            />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={groupForm.data.is_active}
                                    onChange={(e) => groupForm.setData('is_active', e.target.checked)}
                                    className="rounded border-slate-300 text-indigo-600"
                                />
                                {t('groups.is_active')}
                            </label>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowEditForm(false)}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                >
                                    {t('teacher.cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={groupForm.processing}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                                >
                                    <Save className="h-3.5 w-3.5" />
                                    {t('teacher.save_changes')}
                                </button>
                            </div>
                        </div>
                    </form>
                )}

                {/* Cohort Learning-Gain (Δθ) & Integrity Analytics */}
                {cohortReport && (cohortReport.student_gains?.length > 0 || (cohortReport.summary?.students_total ?? 0) > 0) && (
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                    {t('pro.cohort_report_title')}
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('pro.cohort_report_sub')}
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    {t('pro.cohort_avg_delta_theta')}
                                </div>
                                <div className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5 font-mono" dir="ltr">
                                    {cohortReport.summary?.avg_delta_theta !== null &&
                                    cohortReport.summary?.avg_delta_theta !== undefined
                                        ? cohortReport.summary.avg_delta_theta >= 0
                                            ? `+${cohortReport.summary.avg_delta_theta}`
                                            : cohortReport.summary.avg_delta_theta
                                        : '—'}
                                </div>
                            </div>
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    {t('pro.cohort_improved_count')}
                                </div>
                                <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 font-mono" dir="ltr">
                                    {cohortReport.summary?.improved_count ?? 0}/{cohortReport.summary?.students_with_growth ?? 0}
                                </div>
                            </div>
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                    <Zap className="h-3 w-3 text-amber-500" />
                                    {t('pro.cohort_rapid_guess')}
                                </div>
                                <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400 mt-0.5 font-mono" dir="ltr">
                                    {cohortReport.summary?.rapid_guess_attempts ?? 0}
                                </div>
                            </div>
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                    <ShieldCheck className="h-3 w-3 text-rose-500" />
                                    {t('pro.cohort_high_risk')}
                                </div>
                                <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400 mt-0.5 font-mono" dir="ltr">
                                    {cohortReport.summary?.high_risk_attempts ?? 0}
                                </div>
                            </div>
                        </div>

                        {cohortReport.student_gains?.length > 0 && (
                            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                                <table className="w-full text-xs">
                                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        <tr>
                                            <th className="px-4 py-2.5 text-start">{t('detail.candidate')}</th>
                                            <th className="px-3 py-2.5 text-start">{t('pro.cohort_col_pre')}</th>
                                            <th className="px-3 py-2.5 text-start">{t('pro.cohort_col_post')}</th>
                                            <th className="px-3 py-2.5 text-start">{t('pro.cohort_col_delta')}</th>
                                            <th className="px-3 py-2.5 text-start">{t('pro.cohort_col_anomalies')}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {cohortReport.student_gains.map((sg) => {
                                            const d = sg.delta_theta;
                                            const deltaTone =
                                                d === null || d === undefined
                                                    ? 'text-slate-400'
                                                    : d >= 0.15
                                                      ? 'text-emerald-600 dark:text-emerald-400'
                                                      : d <= -0.15
                                                        ? 'text-rose-600 dark:text-rose-400'
                                                        : 'text-slate-700 dark:text-slate-300';
                                            return (
                                                <tr key={sg.student_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                                                    <td className="px-4 py-2.5">
                                                        <Link
                                                            href={`/teacher/students/${sg.student_id}`}
                                                            className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
                                                        >
                                                            {sg.name}
                                                        </Link>
                                                        <div className="text-[11px] text-slate-400" dir="ltr">
                                                            {sg.attempts_count} {t('comparison.col_attempts')}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono" dir="ltr">
                                                        {sg.pre_theta >= 0 ? `+${sg.pre_theta}` : sg.pre_theta}{' '}
                                                        <span className="text-slate-400">({sg.pre_score ?? '—'}/100)</span>
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono" dir="ltr">
                                                        {sg.post_theta >= 0 ? `+${sg.post_theta}` : sg.post_theta}{' '}
                                                        <span className="text-slate-400">({sg.post_score ?? '—'}/100)</span>
                                                    </td>
                                                    <td className={`px-3 py-2.5 font-mono font-bold ${deltaTone}`} dir="ltr">
                                                        {d !== null && d !== undefined ? (d >= 0 ? `+${d}` : d) : '—'}
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono" dir="ltr">
                                                        {sg.rapid_guesses_count > 0 && (
                                                            <span className="me-1.5 inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                                                <Zap className="h-2.5 w-2.5" />
                                                                {sg.rapid_guesses_count}
                                                            </span>
                                                        )}
                                                        <span
                                                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                                sg.max_risk_score >= 50
                                                                    ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                                            }`}
                                                        >
                                                            Risk: {sg.max_risk_score}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                )}

                {/* Topic Mastery Heatmap */}
                <TopicMasteryHeatmap
                    topics={topicMastery}
                    title={t('mastery.group_title')}
                    subtitle={t('mastery.group_sub')}
                />

                {/* Students / Group Members */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                            {t('groups.members_title', { count: members.length })}
                        </h2>

                        <button
                            type="button"
                            onClick={() => setShowCreateStudent((v) => !v)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 cursor-pointer"
                        >
                            {showCreateStudent ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                            {showCreateStudent ? t('teacher.cancel') : t('groups.create_student_btn')}
                        </button>
                    </div>

                    {/* Create New Student Directly Into Group */}
                    {showCreateStudent && (
                        <form
                            onSubmit={submitCreateStudent}
                            className="rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3"
                        >
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                {t('groups.create_student_title', { group: group.name })}
                            </div>
                            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('auth.full_name')}
                                    </label>
                                    <input
                                        type="text"
                                        value={newStudentForm.data.name}
                                        onChange={(e) => newStudentForm.setData('name', e.target.value)}
                                        className={inputClass}
                                        placeholder={t('students.name_placeholder')}
                                        required
                                    />
                                    {newStudentForm.errors.name && (
                                        <p className="text-xs text-rose-600 mt-1">{newStudentForm.errors.name}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('auth.email')}
                                    </label>
                                    <input
                                        type="email"
                                        dir="ltr"
                                        value={newStudentForm.data.email}
                                        onChange={(e) => newStudentForm.setData('email', e.target.value)}
                                        className={inputClass}
                                        placeholder="student@exams.test"
                                        required
                                    />
                                    {newStudentForm.errors.email && (
                                        <p className="text-xs text-rose-600 mt-1">{newStudentForm.errors.email}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('students.temp_password')}
                                    </label>
                                    <div className="flex items-center gap-1">
                                        <div className="relative flex-1">
                                            <input
                                                type={showPassword ? 'text' : 'password'}
                                                dir="ltr"
                                                value={newStudentForm.data.password}
                                                onChange={(e) => newStudentForm.setData('password', e.target.value)}
                                                className={`${inputClass} pe-8 font-mono`}
                                                minLength={8}
                                                required
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword((p) => !p)}
                                                aria-label={t('students.temp_password')}
                                                className="absolute end-2 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                            >
                                                {showPassword ? (
                                                    <EyeOff className="h-3.5 w-3.5" />
                                                ) : (
                                                    <Eye className="h-3.5 w-3.5" />
                                                )}
                                            </button>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => newStudentForm.setData('password', generateTempPassword())}
                                            title={t('students.generate_pw')}
                                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                                        >
                                            <RefreshCw className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                    {newStudentForm.errors.password && (
                                        <p className="text-xs text-rose-600 mt-1">{newStudentForm.errors.password}</p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('auth.headline_optional')}
                                    </label>
                                    <input
                                        type="text"
                                        value={newStudentForm.data.headline}
                                        onChange={(e) => newStudentForm.setData('headline', e.target.value)}
                                        className={inputClass}
                                        placeholder={t('auth.headline_placeholder')}
                                    />
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={newStudentForm.data.send_email}
                                        onChange={(e) => newStudentForm.setData('send_email', e.target.checked)}
                                        className="rounded border-slate-300 text-indigo-600"
                                    />
                                    <Mail className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                    {t('students.send_email_toggle')}
                                </label>
                                <button
                                    type="submit"
                                    disabled={newStudentForm.processing}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                                >
                                    <UserPlus className="h-3.5 w-3.5" />
                                    {t('students.submit_create')}
                                </button>
                            </div>
                        </form>
                    )}

                    {/* Add Existing Student to Group */}
                    <form onSubmit={submitAddMember} className="grid sm:grid-cols-12 gap-2.5">
                        <div className="sm:col-span-5">
                            <select
                                value={memberForm.data.user_id}
                                onChange={(e) => memberForm.setData({ user_id: e.target.value, email: '' })}
                                className={inputClass}
                            >
                                <option value="">{t('teacher.select_student')}</option>
                                {availableStudents.map((s) => (
                                    <option key={s.id} value={String(s.id)}>
                                        {s.name} ({s.email})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="sm:col-span-5">
                            <input
                                type="email"
                                dir="ltr"
                                value={memberForm.data.email}
                                onChange={(e) => memberForm.setData({ email: e.target.value, user_id: '' })}
                                placeholder={t('groups.add_by_email')}
                                className={inputClass}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <button
                                type="submit"
                                disabled={
                                    memberForm.processing || (!memberForm.data.user_id && !memberForm.data.email)
                                }
                                className="w-full inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                                <UserPlus className="h-3.5 w-3.5" />
                                {t('groups.add_btn')}
                            </button>
                        </div>
                    </form>

                    {/* Members Table / Roster */}
                    {members.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">{t('groups.no_members')}</p>
                    ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {members.map((m) => (
                                <div
                                    key={m.id}
                                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        {m.avatar_url ? (
                                            <img
                                                src={m.avatar_url}
                                                alt={m.name}
                                                className="h-9 w-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                            />
                                        ) : (
                                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-bold text-xs shrink-0">
                                                {(m.name || 'S').charAt(0).toUpperCase()}
                                            </div>
                                        )}
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                {m.role === 'student' ? (
                                                    <Link
                                                        href={`/teacher/students/${m.id}`}
                                                        className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline truncate"
                                                    >
                                                        {m.name}
                                                    </Link>
                                                ) : (
                                                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                                                        {m.name}
                                                    </span>
                                                )}
                                                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                                    {t(`role.${m.role}`)}
                                                </span>
                                                {m.role === 'student' &&
                                                    (m.must_change_password ? (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                                            <Clock className="h-2.5 w-2.5" />
                                                            {t('students.pending_pw_badge')}
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                            <CheckCircle2 className="h-2.5 w-2.5" />
                                                            {t('students.active_badge')}
                                                        </span>
                                                    ))}
                                            </div>
                                            <div className="text-slate-400 truncate" dir="ltr">
                                                {m.email}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3 shrink-0">
                                        <span className="font-mono text-slate-500 dark:text-slate-400">
                                            {m.avg_score !== null && m.avg_score !== undefined
                                                ? `${m.avg_score}/100`
                                                : '—'}{' '}
                                            · {t('admin.attempts_taken', { count: m.attempts_count ?? 0 })}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => removeMember(m.id)}
                                            title={t('groups.remove_member')}
                                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/60 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                        >
                                            <UserMinus className="h-3.5 w-3.5" />
                                            {t('groups.remove_btn')}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Co-Teachers Collaboration Card */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <UserPlus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                {t('collab.group_title')}
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('collab.group_sub')}
                            </p>
                        </div>
                    </div>

                    {group.is_primary_owner && (
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                collabForm.post(`/studio/groups/${group.id}/collaborators`, {
                                    preserveScroll: true,
                                    onSuccess: () => collabForm.reset(),
                                });
                            }}
                            className="flex flex-wrap items-center gap-2"
                        >
                            <select
                                value={collabForm.data.user_id}
                                onChange={(e) => collabForm.setData({ user_id: e.target.value, email: '' })}
                                className="w-full sm:w-auto sm:min-w-[210px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                            >
                                <option value="">{t('collab.select_teacher')}</option>
                                {availableCoTeachers.map((tch) => (
                                    <option key={tch.id} value={String(tch.id)}>
                                        {tch.name} ({tch.email})
                                    </option>
                                ))}
                            </select>
                            <input
                                type="email"
                                dir="ltr"
                                value={collabForm.data.email}
                                onChange={(e) => collabForm.setData({ email: e.target.value, user_id: '' })}
                                placeholder={t('collab.or_email')}
                                className="w-full sm:w-auto sm:min-w-[200px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                            />
                            <button
                                type="submit"
                                disabled={
                                    collabForm.processing ||
                                    (!collabForm.data.user_id && !collabForm.data.email.trim())
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                            >
                                <UserPlus className="h-3.5 w-3.5" />
                                {t('collab.add_btn')}
                            </button>
                        </form>
                    )}

                    {groupCollaborators.length === 0 ? (
                        <p className="text-xs text-slate-400">{t('collab.none')}</p>
                    ) : (
                        <div className="flex flex-wrap gap-2">
                            {groupCollaborators.map((c) => (
                                <div
                                    key={c.id}
                                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs"
                                >
                                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                                        {c.name}
                                    </span>
                                    <span className="text-slate-400 font-mono text-[11px]">{c.email}</span>
                                    {group.is_primary_owner && (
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
                                                    router.delete(
                                                        `/studio/groups/${group.id}/collaborators/${c.id}`,
                                                        { preserveScroll: true }
                                                    );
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
                </div>

                {/* Assigned Adaptive Exams */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        {t('teacher.assigned_exams_title')}
                    </h2>

                    <form onSubmit={submitAssign} className="grid sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-5">
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t('teacher.select_exam')}
                            </label>
                            <select
                                value={assignForm.data.exam_id}
                                onChange={(e) => assignForm.setData('exam_id', e.target.value)}
                                className={inputClass}
                                required
                            >
                                <option value="">{t('teacher.select_exam')}</option>
                                {exams.map((ex) => (
                                    <option key={ex.id} value={String(ex.id)}>
                                        {ex.title}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="sm:col-span-3">
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t('teacher.due_date')}
                            </label>
                            <input
                                type="date"
                                value={assignForm.data.due_at}
                                onChange={(e) => assignForm.setData('due_at', e.target.value)}
                                className={inputClass}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {t('teacher.assignment_notes')}
                            </label>
                            <input
                                type="text"
                                value={assignForm.data.notes}
                                onChange={(e) => assignForm.setData('notes', e.target.value)}
                                placeholder={t('teacher.assignment_notes_placeholder')}
                                className={inputClass}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <button
                                type="submit"
                                disabled={assignForm.processing || !assignForm.data.exam_id}
                                className="w-full rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                                {t('teacher.assign_btn')}
                            </button>
                        </div>
                    </form>

                    {(group.assignments ?? []).length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">{t('groups.no_assignments')}</p>
                    ) : (
                        <div className="space-y-3">
                            {(group.assignments ?? []).map((a) => {
                                const pct =
                                    a.total_students > 0
                                        ? Math.round((a.completed_students / a.total_students) * 100)
                                        : 0;
                                const isExpanded = Boolean(expandedAssignments[a.id]);
                                const studentResults = a.student_results ?? [];

                                return (
                                    <div
                                        key={a.id}
                                        className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden"
                                    >
                                        <div className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900">
                                            <div className="min-w-0 space-y-1">
                                                <Link
                                                    href={`/studio/exams/${a.exam_id}`}
                                                    className="font-semibold text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400"
                                                >
                                                    {a.exam?.title}
                                                </Link>
                                                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                                                    {a.due_at && (
                                                        <span className="inline-flex items-center gap-1" dir="ltr">
                                                            <Calendar className="h-3.5 w-3.5" />
                                                            {new Date(a.due_at).toLocaleDateString(
                                                                locale === 'ar' ? 'ar-EG' : 'en-US'
                                                            )}
                                                        </span>
                                                    )}
                                                    <span>
                                                        {t('teacher.completion_ratio', {
                                                            done: a.completed_students,
                                                            total: a.total_students,
                                                            pct,
                                                        })}
                                                    </span>
                                                    {a.notes && <span className="italic">{a.notes}</span>}
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                {studentResults.some((sr) => sr.status === 'not_started') && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            router.post(
                                                                `/studio/groups/${group.id}/assignments/${a.id}/remind`,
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
                                                    onClick={() => toggleAssignmentTable(a.id)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
                                                <button
                                                    type="button"
                                                    onClick={() => removeAssignment(a.id)}
                                                    aria-label={t('teacher.delete')}
                                                    title={t('teacher.delete')}
                                                    className="inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-800/60 min-h-[34px] min-w-[34px] p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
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
                </div>
                </div>

                <PrintReportShell
                    reportType={t('report.type_group')}
                    title={group.name}
                    subtitle={group.description || null}
                    teacherBranding={teacherBranding}
                    meta={[
                        { label: t('teacher.join_code_label'), value: group.code || '—', ltr: true },
                        { label: t('groups.lead_teacher'), value: group.teacher?.name ?? '—' },
                        {
                            label: t('teacher.status'),
                            value: group.is_active ? t('students.active_badge') : t('detail.inactive'),
                        },
                    ]}
                >
                    {(() => {
                        const studentMembers = members.filter((m) => m.role === 'student');
                        const memberScores = studentMembers
                            .map((m) => m.avg_score)
                            .filter((v) => v !== null && v !== undefined);
                        const groupMeanScore =
                            memberScores.length > 0
                                ? (memberScores.reduce((acc, s) => acc + Number(s), 0) / memberScores.length).toFixed(1)
                                : '—';

                        return (
                            <>
                                <PrintKpiGrid
                                    items={[
                                        {
                                            label: t('comparison.col_students'),
                                            value: group.students_count ?? studentMembers.length,
                                            ltr: true,
                                        },
                                        {
                                            label: t('detail.assigned_exams_label'),
                                            value: (group.assignments ?? []).length,
                                            ltr: true,
                                        },
                                        {
                                            label: t('teacher.avg_score'),
                                            value: groupMeanScore !== '—' ? `${groupMeanScore}/100` : '—',
                                            toneClass: 'text-indigo-700',
                                            ltr: true,
                                        },
                                        {
                                            label: t('mastery.topics_covered'),
                                            value: topicMastery.length,
                                            ltr: true,
                                        },
                                    ]}
                                />

                                {cohortReport?.student_gains?.length > 0 && (
                                    <section className="print-avoid-break">
                                        <PrintSectionHeading
                                            title={t('pro.cohort_report_title')}
                                            subtitle={`${t('pro.cohort_avg_delta_theta')}: ${
                                                cohortReport.summary?.avg_delta_theta !== null &&
                                                cohortReport.summary?.avg_delta_theta !== undefined
                                                    ? cohortReport.summary.avg_delta_theta
                                                    : '—'
                                            }`}
                                        />
                                        <table className="w-full border-collapse border border-slate-300 text-[11px]">
                                            <thead className="bg-slate-100 text-slate-700 font-bold">
                                                <tr>
                                                    <th className="border border-slate-300 px-3 py-1.5 text-start">{t('detail.candidate')}</th>
                                                    <th className="border border-slate-300 px-3 py-1.5 text-start">{t('pro.cohort_col_pre')}</th>
                                                    <th className="border border-slate-300 px-3 py-1.5 text-start">{t('pro.cohort_col_post')}</th>
                                                    <th className="border border-slate-300 px-3 py-1.5 text-start">{t('pro.cohort_col_delta')}</th>
                                                    <th className="border border-slate-300 px-3 py-1.5 text-start">{t('pro.cohort_col_anomalies')}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {cohortReport.student_gains.map((sg) => (
                                                    <tr key={sg.student_id}>
                                                        <td className="border border-slate-300 px-3 py-1.5 font-semibold">{sg.name}</td>
                                                        <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                                            {sg.pre_theta} ({sg.pre_score ?? '—'}/100)
                                                        </td>
                                                        <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                                            {sg.post_theta} ({sg.post_score ?? '—'}/100)
                                                        </td>
                                                        <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold" dir="ltr">
                                                            {sg.delta_theta !== null && sg.delta_theta !== undefined
                                                                ? sg.delta_theta >= 0
                                                                    ? `+${sg.delta_theta}`
                                                                    : sg.delta_theta
                                                                : '—'}
                                                        </td>
                                                        <td className="border border-slate-300 px-3 py-1.5 font-mono" dir="ltr">
                                                            Rapid: {sg.rapid_guesses_count} · Risk: {sg.max_risk_score}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </section>
                                )}

                                {topicMastery.length > 0 && (
                                    <section className="print-avoid-break">
                                        <PrintSectionHeading title={t('mastery.group_title')} />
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

                                {(group.assignments ?? []).map((a) => {
                                    const pct =
                                        a.total_students > 0
                                            ? Math.round((a.completed_students / a.total_students) * 100)
                                            : 0;
                                    const studentResults = a.student_results ?? [];

                                    return (
                                        <section key={a.id} className="space-y-2">
                                            <PrintSectionHeading
                                                title={a.exam?.title ?? '—'}
                                                subtitle={`${t('teacher.completion_ratio', {
                                                    done: a.completed_students,
                                                    total: a.total_students,
                                                    pct,
                                                })}${a.due_at ? ` · ${new Date(a.due_at).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US')}` : ''}`}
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
                                                                {sr.final_score !== null && sr.final_score !== undefined
                                                                    ? `${sr.final_score}/100`
                                                                    : '—'}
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

                                {members.length > 0 && (
                                    <section>
                                        <PrintSectionHeading title={t('groups.members_title', { count: members.length })} />
                                        <table className="w-full border-collapse border border-slate-300 text-[11px]">
                                            <thead className="bg-slate-100 text-slate-700 font-bold">
                                                <tr>
                                                    <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('detail.candidate')}</th>
                                                    <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('auth.email')}</th>
                                                    <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('comparison.col_attempts')}</th>
                                                    <th className="border border-slate-300 px-2.5 py-1.5 text-start">{t('teacher.avg_score')}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {members.map((m) => (
                                                    <tr key={m.id}>
                                                        <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">{m.name}</td>
                                                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono" dir="ltr">{m.email}</td>
                                                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono" dir="ltr">{m.attempts_count ?? 0}</td>
                                                        <td className="border border-slate-300 px-2.5 py-1.5 font-mono font-bold" dir="ltr">
                                                            {m.avg_score !== null && m.avg_score !== undefined ? `${m.avg_score}/100` : '—'}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </section>
                                )}
                            </>
                        );
                    })()}
                </PrintReportShell>
            </TeacherSidebar>
        </AppLayout>
    );
}
