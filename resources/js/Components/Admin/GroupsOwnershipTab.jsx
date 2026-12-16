import { Link, router } from '@inertiajs/react';
import { ArrowRightLeft, ExternalLink, Layers, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function GroupsOwnershipTab({ groups = [], users = [] }) {
    const { t } = usePreferences();
    const [transferringId, setTransferringId] = useState(null);
    const [selectedOwnerId, setSelectedOwnerId] = useState('');
    const [busy, setBusy] = useState(false);

    const eligibleOwners = useMemo(
        () =>
            users.filter(
                (u) => u.is_active && (u.role === 'instructor' || u.role === 'teacher' || u.role === 'admin')
            ),
        [users]
    );

    const openTransfer = (group) => {
        setTransferringId(group.id);
        const fallbackOwner = eligibleOwners.find((u) => u.id !== group.teacher_id);
        setSelectedOwnerId(fallbackOwner ? String(fallbackOwner.id) : String(group.teacher_id ?? ''));
    };

    const submitTransfer = (groupId) => {
        if (!selectedOwnerId) return;
        setBusy(true);
        router.patch(
            `/admin/groups/${groupId}/transfer-owner`,
            { new_owner_id: Number(selectedOwnerId) },
            {
                preserveScroll: true,
                onSuccess: () => setTransferringId(null),
                onFinish: () => setBusy(false),
            }
        );
    };

    return (
        <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
                        <Layers className="h-5 w-5" />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t('admin.groups_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t('admin.groups_sub')}
                        </p>
                    </div>
                </div>

                <Link
                    href="/teacher/groups"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                    <span>{t('groups.manage_btn', { count: groups.length })}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                </Link>
            </div>

            {groups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    {t('admin.groups_empty')}
                </div>
            ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shadow-sm">
                    <table className="w-full text-sm">
                        <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <tr>
                                <th className="text-start px-5 py-3">{t('admin.groups_col_group')}</th>
                                <th className="text-start px-5 py-3">{t('admin.groups_col_owner')}</th>
                                <th className="text-start px-5 py-3">{t('admin.groups_col_members')}</th>
                                <th className="text-start px-5 py-3">{t('admin.groups_col_assignments')}</th>
                                <th className="text-end px-5 py-3">{t('admin.col_actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {groups.map((grp) => (
                                <tr key={grp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                    <td className="px-5 py-3.5">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                                style={{ backgroundColor: grp.color || '#4f46e5' }}
                                            />
                                            <Link
                                                href={`/teacher/groups/${grp.id}`}
                                                className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
                                            >
                                                {grp.name}
                                            </Link>
                                        </div>
                                        {grp.code && (
                                            <div className="font-mono text-[11px] text-slate-400 mt-0.5" dir="ltr">
                                                {grp.code}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-5 py-3.5">
                                        <div className="font-semibold text-xs text-slate-800 dark:text-slate-200">
                                            {grp.teacher?.name ?? '—'}
                                        </div>
                                        <div className="text-[11px] text-slate-400" dir="ltr">
                                            {grp.teacher?.email}
                                        </div>
                                    </td>
                                    <td className="px-5 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                                        <span className="inline-flex items-center gap-1">
                                            <Users className="h-3.5 w-3.5 text-slate-400" />
                                            {grp.members_count ?? grp.active_members_count ?? 0}
                                        </span>
                                    </td>
                                    <td className="px-5 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                                        {grp.assignments_count ?? 0}
                                    </td>
                                    <td className="px-5 py-3.5 text-end">
                                        {transferringId === grp.id ? (
                                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                                <select
                                                    value={selectedOwnerId}
                                                    onChange={(e) => setSelectedOwnerId(e.target.value)}
                                                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-100"
                                                >
                                                    <option value="">{t('admin.transfer_select_teacher')}</option>
                                                    {eligibleOwners.map((owner) => (
                                                        <option key={owner.id} value={owner.id}>
                                                            {owner.name} ({owner.email})
                                                        </option>
                                                    ))}
                                                </select>
                                                <button
                                                    type="button"
                                                    disabled={busy || !selectedOwnerId}
                                                    onClick={() => submitTransfer(grp.id)}
                                                    className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                                                >
                                                    {t('admin.transfer_confirm_btn')}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setTransferringId(null)}
                                                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-xs text-slate-500 dark:text-slate-300 cursor-pointer"
                                                >
                                                    {t('teacher.cancel')}
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => openTransfer(grp)}
                                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 cursor-pointer"
                                            >
                                                <ArrowRightLeft className="h-3 w-3" />
                                                <span>{t('admin.transfer_owner')}</span>
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
