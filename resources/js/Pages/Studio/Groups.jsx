import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowRight, FolderKanban, Plus, Save, Search, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import TeacherSidebar from '../../Components/Teacher/TeacherSidebar';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function StudioGroups({ groups = [], teachers = [], sidebarCounts = {} }) {
    const { auth } = usePage().props;
    const isAdmin = Boolean(auth?.user?.is_admin);
    const { t } = usePreferences();

    const [searchQuery, setSearchQuery] = useState('');
    const [showForm, setShowForm] = useState(false);

    const groupForm = useForm({
        name: '',
        code: '',
        description: '',
        color: '#4f46e5',
        teacher_id: '',
        is_active: true,
    });

    const filteredGroups = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return groups;
        return groups.filter(
            (g) =>
                g.name.toLowerCase().includes(q) ||
                g.code.toLowerCase().includes(q) ||
                (g.description ?? '').toLowerCase().includes(q) ||
                (g.teacher?.name ?? '').toLowerCase().includes(q)
        );
    }, [groups, searchQuery]);

    const openCreate = () => {
        groupForm.setData({
            name: '',
            code: '',
            description: '',
            color: '#4f46e5',
            teacher_id: '',
            is_active: true,
        });
        groupForm.clearErrors();
        setShowForm(true);
    };

    const submitCreateGroup = (e) => {
        e.preventDefault();
        groupForm.post('/studio/groups', {
            preserveScroll: true,
            onSuccess: () => {
                setShowForm(false);
                groupForm.reset();
            },
        });
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    return (
        <AppLayout>
            <Head title={`${t('teacher.title')} · ${t('groups.title')}`} />

            <TeacherSidebar
                activeSection="groups"
                counts={{
                    ...sidebarCounts,
                    groups: groups.length,
                }}
            >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-5 shadow-sm">
                    <div>
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                            <FolderKanban className="h-3.5 w-3.5" />
                            {t('teacher.section_teaching')}
                        </div>
                        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                            {t('groups.heading')}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t('groups.sub')}</p>
                    </div>

                    <button
                        type="button"
                        onClick={() => (showForm ? setShowForm(false) : openCreate())}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors cursor-pointer"
                    >
                        {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        {showForm ? t('teacher.close_form') : t('groups.new_group')}
                    </button>
                </div>

                {/* Create Group Form */}
                {showForm && (
                    <form
                        onSubmit={submitCreateGroup}
                        className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('groups.create_group')}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowForm(false)}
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
                                    placeholder={t('groups.name_placeholder')}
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
                                    placeholder="CS-Y1"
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
                                    onClick={() => setShowForm(false)}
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

                {/* Search */}
                <div className="relative max-w-sm">
                    <Search className="h-4 w-4 text-slate-400 absolute start-3 top-2.5" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={t('groups.search_placeholder')}
                        className={`${inputClass} ps-9`}
                    />
                </div>

                {/* Clickable Groups Directory Grid */}
                {filteredGroups.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                        {t('groups.empty')}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {filteredGroups.map((grp) => (
                            <Link
                                key={grp.id}
                                href={`/teacher/groups/${grp.id}`}
                                className="min-w-0 overflow-hidden group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm hover:border-indigo-400 dark:hover:border-indigo-600 hover:shadow-md transition-all"
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span
                                                className="h-3 w-3 rounded-full shrink-0"
                                                style={{ backgroundColor: grp.color || '#4f46e5' }}
                                            />
                                            <h2 className="font-bold text-base text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                                                {grp.name}
                                            </h2>
                                        </div>
                                        <span className="font-mono text-[10px] rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-600 dark:text-slate-300 shrink-0">
                                            {grp.code}
                                        </span>
                                    </div>

                                    {!grp.is_active && (
                                        <span className="inline-block mt-2 rounded-full bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 uppercase">
                                            {t('detail.inactive')}
                                        </span>
                                    )}

                                    {grp.description && (
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 line-clamp-2">
                                            {grp.description}
                                        </p>
                                    )}
                                </div>

                                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                                    <div className="inline-flex items-center gap-1.5 min-w-0">
                                        <Users className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                                        <span className="truncate">
                                            {t('groups.students_count', { count: grp.students_count })} ·{' '}
                                            {t('teacher.assignments_count', { count: grp.assignments_count ?? 0 })}
                                        </span>
                                    </div>
                                    <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 shrink-0 whitespace-nowrap">
                                        {t('groups.open_details')}
                                        <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                                    </span>
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
            </TeacherSidebar>
        </AppLayout>
    );
}
