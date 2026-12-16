import { router } from '@inertiajs/react';
import { BookOpen, FileQuestion, Layers, RotateCcw, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function TrashTab({ trashItems = {} }) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();
    const [activeType, setActiveType] = useState('users');
    const [busyKey, setBusyKey] = useState(null);

    const categories = [
        { id: 'users', icon: Users, label: t('admin.trash_users'), items: trashItems.users ?? [] },
        { id: 'exams', icon: BookOpen, label: t('admin.trash_exams'), items: trashItems.exams ?? [] },
        { id: 'questions', icon: FileQuestion, label: t('admin.trash_questions'), items: trashItems.questions ?? [] },
        { id: 'groups', icon: Layers, label: t('admin.trash_groups'), items: trashItems.groups ?? [] },
    ];

    const currentItems = categories.find((c) => c.id === activeType)?.items ?? [];
    const totalTrashed = categories.reduce((acc, c) => acc + c.items.length, 0);

    const restoreItem = (type, id) => {
        setBusyKey(`restore-${type}-${id}`);
        router.post(`/admin/trash/${type}/${id}/restore`, {}, {
            preserveScroll: true,
            onFinish: () => setBusyKey(null),
        });
    };

    const forceDeleteItem = async (type, id, title) => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('admin.trash_force_confirm', { name: title }),
            tone: 'danger',
        });
        if (!ok) {
            return;
        }
        setBusyKey(`force-${type}-${id}`);
        router.delete(`/admin/trash/${type}/${id}/force`, {
            preserveScroll: true,
            onFinish: () => setBusyKey(null),
        });
    };

    return (
        <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 shrink-0">
                        <Trash2 className="h-5 w-5" />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t('admin.trash_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t('admin.trash_sub')}
                        </p>
                    </div>
                </div>
                <span className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                    {t('admin.trash_total', { count: totalTrashed })}
                </span>
            </div>

            <div className="flex flex-wrap gap-2">
                {categories.map((cat) => {
                    const Icon = cat.icon;
                    const active = activeType === cat.id;
                    return (
                        <button
                            key={cat.id}
                            type="button"
                            onClick={() => setActiveType(cat.id)}
                            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                active
                                    ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-sm'
                                    : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{cat.label}</span>
                            <span
                                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                    active
                                        ? 'bg-white/20 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                            >
                                {cat.items.length}
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                {currentItems.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                        {t('admin.trash_empty')}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead className="bg-slate-50 dark:bg-slate-800/70 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                <tr>
                                    <th className="text-start px-5 py-3">#</th>
                                    <th className="text-start px-4 py-3">{t('admin.trash_col_item')}</th>
                                    <th className="text-start px-4 py-3">{t('admin.trash_col_deleted_at')}</th>
                                    <th className="text-end px-5 py-3">{t('admin.col_actions')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {currentItems.map((item) => (
                                    <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                                        <td className="px-5 py-3 font-mono text-slate-400" dir="ltr">
                                            #{item.id}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-semibold text-slate-900 dark:text-white">
                                                {item.title}
                                            </div>
                                            {item.subtitle && (
                                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                    {item.subtitle}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap" dir="ltr">
                                            {item.deleted_at
                                                ? new Date(item.deleted_at).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')
                                                : '—'}
                                        </td>
                                        <td className="px-5 py-3 text-end whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `restore-${activeType}-${item.id}`}
                                                    onClick={() => restoreItem(activeType, item.id)}
                                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                                >
                                                    <RotateCcw className="h-3 w-3" />
                                                    <span>{t('admin.trash_restore')}</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `force-${activeType}-${item.id}`}
                                                    onClick={() => forceDeleteItem(activeType, item.id, item.title)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50/60 dark:bg-rose-950/30 px-3 py-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50 cursor-pointer"
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                    <span>{t('admin.trash_force_delete')}</span>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
