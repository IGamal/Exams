import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    CheckCircle2,
    Clock,
    Eye,
    EyeOff,
    KeyRound,
    Mail,
    Plus,
    RefreshCw,
    Search,
    Send,
    Upload,
    UserPlus,
    Users,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import StudentImportModal from '../../Components/Teacher/StudentImportModal';
import TeacherSidebar from '../../Components/Teacher/TeacherSidebar';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

function generateTempPassword(length = 10) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let out = '';
    for (let i = 0; i < length; i += 1) {
        out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
}

export default function StudioStudents({ students = [], groups = [], sidebarCounts = {} }) {
    const { t } = usePreferences();
    const confirm = useConfirm();

    const [showForm, setShowForm] = useState(false);
    const [showImport, setShowImport] = useState(false);
    const [showPassword, setShowPassword] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const form = useForm({
        name: '',
        email: '',
        password: generateTempPassword(),
        headline: '',
        group_id: '',
        send_email: true,
    });

    const filteredStudents = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return students.filter((s) => {
            const matchesStatus =
                statusFilter === 'all' ||
                (statusFilter === 'pending' && s.must_change_password) ||
                (statusFilter === 'active' && !s.must_change_password);
            const matchesSearch =
                !q ||
                s.name.toLowerCase().includes(q) ||
                s.email.toLowerCase().includes(q) ||
                (s.headline ?? '').toLowerCase().includes(q);
            return matchesStatus && matchesSearch;
        });
    }, [students, searchQuery, statusFilter]);

    const submitCreate = (e) => {
        e.preventDefault();
        form.post('/studio/students', {
            preserveScroll: true,
            onSuccess: () => {
                form.setData({
                    name: '',
                    email: '',
                    password: generateTempPassword(),
                    headline: '',
                    group_id: '',
                    send_email: true,
                });
            },
        });
    };

    const resendInvite = async (student) => {
        const ok = await confirm({
            title: t('confirm.action_title'),
            message: t('students.resend_confirm', { email: student.email }),
            tone: 'primary',
        });
        if (ok) {
            router.post(`/studio/students/${student.id}/resend-invite`, {}, { preserveScroll: true });
        }
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    return (
        <AppLayout>
            <Head title={`${t('teacher.title')} · ${t('teacher.nav_students')}`} />

            <TeacherSidebar
                activeSection="students"
                counts={{
                    ...sidebarCounts,
                    students: students.length,
                }}
            >
                {/* Section Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-5 shadow-sm">
                    <div>
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                            <Users className="h-3.5 w-3.5" />
                            {t('teacher.section_teaching')}
                        </div>
                        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                            {t('students.heading')}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('students.sub')}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setShowImport((prev) => !prev)}
                            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 dark:border-indigo-700/60 bg-indigo-50/70 dark:bg-indigo-500/15 px-3.5 py-2 text-xs sm:text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
                        >
                            <Upload className="h-4 w-4" />
                            {t('students.import_btn')}
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowForm((prev) => !prev)}
                            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors cursor-pointer"
                        >
                            {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                            {showForm ? t('students.toggle_create_open') : t('students.create_btn')}
                        </button>
                    </div>
                </div>

                {/* Bulk Import Modal */}
                {showImport && (
                    <StudentImportModal
                        groups={groups}
                        onClose={() => setShowImport(false)}
                    />
                )}

                {/* Create Student Form */}
                {showForm && (
                    <form
                        onSubmit={submitCreate}
                        className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5"
                    >
                        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                            <UserPlus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                            <div>
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                    {t('students.form_title')}
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">{t('students.form_sub')}</p>
                            </div>
                        </div>

                        <div className="grid sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('auth.full_name')}
                                </label>
                                <input
                                    type="text"
                                    value={form.data.name}
                                    onChange={(e) => form.setData('name', e.target.value)}
                                    className={inputClass}
                                    placeholder={t('students.name_placeholder')}
                                    required
                                />
                                {form.errors.name && <p className="text-xs text-rose-600 mt-1">{form.errors.name}</p>}
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('auth.email')}
                                </label>
                                <input
                                    type="email"
                                    dir="ltr"
                                    value={form.data.email}
                                    onChange={(e) => form.setData('email', e.target.value)}
                                    className={inputClass}
                                    placeholder="student@university.edu"
                                    required
                                />
                                {form.errors.email && (
                                    <p className="text-xs text-rose-600 mt-1">{form.errors.email}</p>
                                )}
                            </div>
                        </div>

                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('students.temp_password')}
                                </label>
                                <div className="flex items-center gap-1.5">
                                    <div className="relative flex-1">
                                        <input
                                            type={showPassword ? 'text' : 'password'}
                                            dir="ltr"
                                            value={form.data.password}
                                            onChange={(e) => form.setData('password', e.target.value)}
                                            className={`${inputClass} pe-9 font-mono`}
                                            minLength={8}
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword((p) => !p)}
                                            className="absolute end-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                        >
                                            {showPassword ? (
                                                <EyeOff className="h-4 w-4" />
                                            ) : (
                                                <Eye className="h-4 w-4" />
                                            )}
                                        </button>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => form.setData('password', generateTempPassword())}
                                        title={t('students.generate_pw')}
                                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                                    >
                                        <RefreshCw className="h-4 w-4" />
                                    </button>
                                </div>
                                {form.errors.password && (
                                    <p className="text-xs text-rose-600 mt-1">{form.errors.password}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('auth.headline_optional')}
                                </label>
                                <input
                                    type="text"
                                    value={form.data.headline}
                                    onChange={(e) => form.setData('headline', e.target.value)}
                                    className={inputClass}
                                    placeholder={t('auth.headline_placeholder')}
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('students.assign_group')}
                                </label>
                                <select
                                    value={form.data.group_id}
                                    onChange={(e) => form.setData('group_id', e.target.value)}
                                    className={inputClass}
                                >
                                    <option value="">{t('students.no_group')}</option>
                                    {groups.map((grp) => (
                                        <option key={grp.id} value={String(grp.id)}>
                                            {grp.name} ({grp.code})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.data.send_email}
                                    onChange={(e) => form.setData('send_email', e.target.checked)}
                                    className="rounded border-slate-300 text-indigo-600"
                                />
                                <Mail className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                <span>{t('students.send_email_toggle')}</span>
                            </label>

                            <button
                                type="submit"
                                disabled={form.processing}
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                            >
                                <Send className="h-4 w-4" />
                                {t('students.submit_create')}
                            </button>
                        </div>
                    </form>
                )}

                {/* Search & Filter Bar */}
                <div className="flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 min-w-[220px] max-w-sm">
                        <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder={t('students.search_placeholder')}
                            className={`${inputClass} ps-9`}
                        />
                    </div>
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                        <option value="all">{t('teacher.filter_all')}</option>
                        <option value="pending">{t('students.filter_pending')}</option>
                        <option value="active">{t('status.active')}</option>
                    </select>
                </div>

                {/* Students Directory Table */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                <tr>
                                    <th className="text-start px-5 py-3 whitespace-nowrap">{t('detail.candidate')}</th>
                                    <th className="text-start px-3 py-3 whitespace-nowrap">{t('groups.title')}</th>
                                    <th className="text-start px-3 py-3 whitespace-nowrap">{t('students.col_setup')}</th>
                                    <th className="text-start px-3 py-3 whitespace-nowrap">{t('admin.col_activity')}</th>
                                    <th className="text-end px-5 py-3 whitespace-nowrap">{t('admin.col_actions')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {filteredStudents.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-6 py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                                        >
                                            {t('students.empty')}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredStudents.map((s) => (
                                        <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                            <td className="px-5 py-3.5 min-w-[170px]">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="h-8 w-8 rounded-full overflow-hidden bg-indigo-100 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-xs font-bold shrink-0">
                                                        {s.avatar_url ? (
                                                            <img
                                                                src={s.avatar_url}
                                                                alt={s.name}
                                                                className="h-full w-full object-cover"
                                                            />
                                                        ) : (
                                                            s.name?.charAt(0)?.toUpperCase() ?? 'S'
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <Link
                                                            href={`/teacher/students/${s.id}`}
                                                            className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline truncate block max-w-[155px]"
                                                        >
                                                            {s.name}
                                                        </Link>
                                                        <div
                                                            className="text-[11px] text-slate-400 truncate max-w-[160px]"
                                                            dir="ltr"
                                                        >
                                                            {s.email}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-3 py-3.5">
                                                <div className="flex flex-wrap gap-1.5 max-w-[190px]">
                                                    {(s.groups ?? []).length === 0 ? (
                                                        <span className="text-xs text-slate-400">—</span>
                                                    ) : (
                                                        (s.groups ?? []).map((g) => (
                                                            <Link
                                                                key={`grp-${g.id}`}
                                                                href={`/teacher/groups/${g.id}`}
                                                                className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold max-w-[180px] transition-opacity hover:opacity-85"
                                                                style={{
                                                                    borderColor: `${g.color || '#4f46e5'}35`,
                                                                    backgroundColor: `${g.color || '#4f46e5'}12`,
                                                                    color: g.color || '#4f46e5',
                                                                }}
                                                                title={g.name}
                                                            >
                                                                <span
                                                                    className="h-1.5 w-1.5 rounded-full shrink-0"
                                                                    style={{ backgroundColor: g.color || '#4f46e5' }}
                                                                />
                                                                <span className="truncate">{g.name}</span>
                                                            </Link>
                                                        ))
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-3 py-3.5 text-xs whitespace-nowrap">
                                                {s.must_change_password ? (
                                                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                                        <Clock className="h-3.5 w-3.5 shrink-0" />
                                                        <span>{t('students.pending_pw_badge')}</span>
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                                        <span>{t('students.active_badge')}</span>
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-3.5 whitespace-nowrap">
                                                <div className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100" dir="ltr">
                                                    {s.avg_score !== null ? `${s.avg_score}/100` : '—'}
                                                </div>
                                                <div className="text-[11px] text-slate-400">
                                                    {t('admin.attempts_taken', { count: s.completed_attempts_count })}
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 text-end whitespace-nowrap">
                                                <button
                                                    type="button"
                                                    onClick={() => resendInvite(s)}
                                                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                                                >
                                                    <KeyRound className="h-3.5 w-3.5 shrink-0" />
                                                    <span>{t('students.resend_btn')}</span>
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </TeacherSidebar>
        </AppLayout>
    );
}
