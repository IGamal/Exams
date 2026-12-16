import { useForm } from '@inertiajs/react';
import { Bell, Megaphone, Send, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function BroadcastNotificationsTab({
    users = [],
    groups = [],
    recentBroadcasts = [],
}) {
    const { t, locale } = usePreferences();
    const [userFilter, setUserFilter] = useState('');

    const activeUsers = useMemo(() => users.filter((u) => u.is_active), [users]);
    const activeStudents = useMemo(
        () => activeUsers.filter((u) => u.role === 'student'),
        [activeUsers]
    );
    const activeInstructors = useMemo(
        () => activeUsers.filter((u) => u.role === 'instructor' || u.role === 'teacher'),
        [activeUsers]
    );

    const form = useForm({
        audience: 'all',
        group_id: groups[0]?.id ? String(groups[0].id) : '',
        target_user_id: activeUsers[0]?.id ? String(activeUsers[0].id) : '',
        title_en: '',
        title_ar: '',
        body_en: '',
        body_ar: '',
        action_url: '',
    });

    const filteredUsers = useMemo(() => {
        const q = userFilter.trim().toLowerCase();
        if (!q) return users;
        return users.filter(
            (u) =>
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q)
        );
    }, [users, userFilter]);

    const estimatedRecipients = useMemo(() => {
        if (form.data.audience === 'all') return activeUsers.length;
        if (form.data.audience === 'students') return activeStudents.length;
        if (form.data.audience === 'instructors') return activeInstructors.length;
        if (form.data.audience === 'group') {
            const grp = groups.find((g) => String(g.id) === String(form.data.group_id));
            return grp?.active_members_count ?? 0;
        }
        return form.data.target_user_id ? 1 : 0;
    }, [
        form.data.audience,
        form.data.group_id,
        form.data.target_user_id,
        activeUsers.length,
        activeStudents.length,
        activeInstructors.length,
        groups,
    ]);

    const submit = (e) => {
        e.preventDefault();
        form.post('/admin/notifications/broadcast', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset('title_en', 'title_ar', 'body_en', 'body_ar', 'action_url');
            },
        });
    };

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    const audienceOptions = [
        { id: 'all', label: t('admin.broadcast_aud_all', { count: activeUsers.length }) },
        { id: 'students', label: t('admin.broadcast_aud_students', { count: activeStudents.length }) },
        { id: 'instructors', label: t('admin.broadcast_aud_instructors', { count: activeInstructors.length }) },
        { id: 'group', label: t('admin.broadcast_aud_group') },
        { id: 'user', label: t('admin.broadcast_aud_user') },
    ];

    return (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
            <form
                onSubmit={submit}
                className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5"
            >
                <div className="flex items-start gap-3">
                    <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <Megaphone className="h-5 w-5" />
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t('admin.broadcast_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('admin.broadcast_sub')}
                        </p>
                    </div>
                </div>

                <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {t('admin.broadcast_audience')}
                    </label>
                    <div className="flex flex-wrap gap-2">
                        {audienceOptions.map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => form.setData('audience', opt.id)}
                                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                                    form.data.audience === opt.id
                                        ? 'border-indigo-600 bg-indigo-600 text-white'
                                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                {form.data.audience === 'group' && (
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('admin.broadcast_select_group')}
                        </label>
                        <select
                            value={form.data.group_id}
                            onChange={(e) => form.setData('group_id', e.target.value)}
                            className={inputClass}
                            required
                        >
                            <option value="">{t('admin.broadcast_select_group_ph')}</option>
                            {groups.map((grp) => (
                                <option key={grp.id} value={grp.id}>
                                    {grp.name} ({t('admin.broadcast_members_count', { count: grp.active_members_count ?? 0 })})
                                </option>
                            ))}
                        </select>
                        {form.errors.group_id && (
                            <p className="text-xs text-rose-600 mt-1">{form.errors.group_id}</p>
                        )}
                    </div>
                )}

                {form.data.audience === 'user' && (
                    <div className="space-y-2">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {t('admin.broadcast_find_user')}
                        </label>
                        <input
                            type="text"
                            value={userFilter}
                            onChange={(e) => setUserFilter(e.target.value)}
                            placeholder={t('admin.broadcast_find_user_ph')}
                            className={inputClass}
                        />
                        <select
                            value={form.data.target_user_id}
                            onChange={(e) => form.setData('target_user_id', e.target.value)}
                            className={inputClass}
                            required
                        >
                            <option value="">{t('admin.broadcast_select_user_ph')}</option>
                            {filteredUsers.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.name} — {u.email} ({t(`role.${u.role}`)})
                                </option>
                            ))}
                        </select>
                        {form.errors.target_user_id && (
                            <p className="text-xs text-rose-600 mt-1">{form.errors.target_user_id}</p>
                        )}
                    </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('admin.broadcast_title_en')}
                        </label>
                        <input
                            type="text"
                            value={form.data.title_en}
                            onChange={(e) => form.setData('title_en', e.target.value)}
                            placeholder={t('admin.broadcast_title_en_ph')}
                            className={inputClass}
                            dir="ltr"
                            maxLength={180}
                            required
                        />
                        {form.errors.title_en && (
                            <p className="text-xs text-rose-600 mt-1">{form.errors.title_en}</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('admin.broadcast_title_ar')}
                        </label>
                        <input
                            type="text"
                            value={form.data.title_ar}
                            onChange={(e) => form.setData('title_ar', e.target.value)}
                            placeholder={t('admin.broadcast_title_ar_ph')}
                            className={inputClass}
                            dir="rtl"
                            maxLength={180}
                            required
                        />
                        {form.errors.title_ar && (
                            <p className="text-xs text-rose-600 mt-1">{form.errors.title_ar}</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('admin.broadcast_body_en')}
                        </label>
                        <textarea
                            rows={3}
                            value={form.data.body_en}
                            onChange={(e) => form.setData('body_en', e.target.value)}
                            placeholder={t('admin.broadcast_body_en_ph')}
                            className={inputClass}
                            dir="ltr"
                            maxLength={400}
                            required
                        />
                        {form.errors.body_en && (
                            <p className="text-xs text-rose-600 mt-1">{form.errors.body_en}</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('admin.broadcast_body_ar')}
                        </label>
                        <textarea
                            rows={3}
                            value={form.data.body_ar}
                            onChange={(e) => form.setData('body_ar', e.target.value)}
                            placeholder={t('admin.broadcast_body_ar_ph')}
                            className={inputClass}
                            dir="rtl"
                            maxLength={400}
                            required
                        />
                        {form.errors.body_ar && (
                            <p className="text-xs text-rose-600 mt-1">{form.errors.body_ar}</p>
                        )}
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        {t('admin.broadcast_action_url')}
                    </label>
                    <input
                        type="text"
                        value={form.data.action_url}
                        onChange={(e) => form.setData('action_url', e.target.value)}
                        placeholder="/"
                        className={`${inputClass} font-mono text-xs`}
                        dir="ltr"
                        maxLength={255}
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                        {t('admin.broadcast_action_hint')}
                    </p>
                    {form.errors.action_url && (
                        <p className="text-xs text-rose-600 mt-1">{form.errors.action_url}</p>
                    )}
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                        type="submit"
                        disabled={form.processing || estimatedRecipients === 0}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                    >
                        <Send className="h-4 w-4" />
                        {t('admin.broadcast_send_btn', { count: estimatedRecipients })}
                    </button>
                </div>
            </form>

            <div className="lg:col-span-5 space-y-5">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        {t('admin.broadcast_preview')}
                    </h3>

                    <div className="space-y-3">
                        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-indigo-50/40 dark:bg-indigo-950/25 p-3.5 space-y-1" dir="ltr">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                                {t('admin.broadcast_preview_en')}
                            </div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                                {form.data.title_en || t('admin.broadcast_title_en_ph')}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                                {form.data.body_en || t('admin.broadcast_body_en_ph')}
                            </div>
                        </div>

                        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-1" dir="rtl">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                {t('admin.broadcast_preview_ar')}
                            </div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                                {form.data.title_ar || t('admin.broadcast_title_ar_ph')}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                                {form.data.body_ar || t('admin.broadcast_body_ar_ph')}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                    <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <Users className="h-4 w-4 text-slate-500" />
                            {t('admin.broadcast_history')}
                        </h3>
                    </div>

                    {recentBroadcasts.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-400">
                            {t('admin.broadcast_history_empty')}
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                            {recentBroadcasts.map((item) => (
                                <div key={item.id} className="px-5 py-3.5 space-y-1">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                                            {locale === 'ar' ? item.title_ar : item.title_en}
                                        </div>
                                        <span className="rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                                            {t('admin.broadcast_sent_count', { count: item.recipients_count })}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                        <span>{item.audience_label || item.audience}</span>
                                        {item.created_at && (
                                            <span className="font-mono" dir="ltr">
                                                · {new Date(item.created_at).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
