import { useForm } from '@inertiajs/react';
import { Activity, AlertTriangle, CheckCircle2, Cpu, Save, ShieldAlert, Sparkles } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function AiGovernanceTab({ aiGovernance = {} }) {
    const { t, locale } = usePreferences();
    const summary = aiGovernance.summary ?? {};
    const topUsers = aiGovernance.topUsers ?? [];
    const recentLogs = aiGovernance.recentLogs ?? [];
    const availableModels = summary.available_models ?? [
        'gemini-2.5-flash',
        'gemini-2.5-pro',
        'gemini-2.5-flash-lite',
        'gemini-2.0-flash',
    ];

    const form = useForm({
        ai_enabled: Boolean(summary.ai_enabled ?? true),
        ai_model: summary.ai_model ?? 'gemini-2.5-flash',
        ai_daily_quota: summary.ai_daily_quota ?? 30,
        ai_monthly_quota: summary.ai_monthly_quota ?? 300,
    });

    const submit = (e) => {
        e.preventDefault();
        form.patch('/admin/ai-governance', { preserveScroll: true });
    };

    const statusBadgeClass = {
        success: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        fallback: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300',
        blocked_quota: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300',
        disabled: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300',
        failed: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300',
    };

    return (
        <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
                        <Sparkles className="h-5 w-5" />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t('admin.ai_gov_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t('admin.ai_gov_sub')}
                        </p>
                    </div>
                </div>
                <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                        form.data.ai_enabled
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                >
                    {form.data.ai_enabled ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                        <ShieldAlert className="h-3.5 w-3.5" />
                    )}
                    {form.data.ai_enabled ? t('admin.ai_status_on') : t('admin.ai_status_off')}
                </span>
            </div>

            {/* KPI STRIP */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                    {
                        label: t('admin.ai_kpi_today'),
                        value: summary.requests_today ?? 0,
                        tone: 'text-indigo-600 dark:text-indigo-400',
                    },
                    {
                        label: t('admin.ai_kpi_month'),
                        value: summary.requests_month ?? 0,
                        tone: 'text-emerald-600 dark:text-emerald-400',
                    },
                    {
                        label: t('admin.ai_kpi_tokens'),
                        value: (summary.estimated_tokens_month ?? 0).toLocaleString(
                            locale === 'ar' ? 'ar-EG' : 'en-US'
                        ),
                        tone: 'text-slate-900 dark:text-white',
                    },
                    {
                        label: t('admin.ai_kpi_blocked'),
                        value: (summary.blocked_count ?? 0) + (summary.failed_count ?? 0),
                        tone: 'text-amber-600 dark:text-amber-400',
                    },
                ].map((card, i) => (
                    <div
                        key={i}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm"
                    >
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {card.label}
                        </div>
                        <div className={`mt-1 text-2xl font-extrabold font-mono ${card.tone}`} dir="ltr">
                            {card.value}
                        </div>
                    </div>
                ))}
            </div>

            {/* QUOTA & KILL SWITCH POLICY FORM */}
            <form
                onSubmit={submit}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5"
            >
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Cpu className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        {t('admin.ai_policy_heading')}
                    </h3>
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={form.data.ai_enabled}
                            onChange={(e) => form.setData('ai_enabled', e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                        />
                        {t('admin.ai_enable_switch')}
                    </label>
                </div>

                {!form.data.ai_enabled && (
                    <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{t('admin.ai_disabled_warning')}</span>
                    </div>
                )}

                <div className="grid sm:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('admin.sys_ai_model')}
                        </label>
                        <select
                            value={form.data.ai_model}
                            onChange={(e) => form.setData('ai_model', e.target.value)}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono"
                            dir="ltr"
                        >
                            {availableModels.map((m) => (
                                <option key={m} value={m}>
                                    {m}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('admin.ai_daily_quota')}
                        </label>
                        <input
                            type="number"
                            min={0}
                            max={10000}
                            value={form.data.ai_daily_quota}
                            onChange={(e) => form.setData('ai_daily_quota', Number(e.target.value))}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono"
                            dir="ltr"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('admin.ai_monthly_quota')}
                        </label>
                        <input
                            type="number"
                            min={0}
                            max={100000}
                            value={form.data.ai_monthly_quota}
                            onChange={(e) => form.setData('ai_monthly_quota', Number(e.target.value))}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono"
                            dir="ltr"
                        />
                    </div>
                </div>

                <div className="flex justify-end">
                    <button
                        type="submit"
                        disabled={form.processing}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                    >
                        <Save className="h-3.5 w-3.5" />
                        {t('admin.save_settings')}
                    </button>
                </div>
            </form>

            {/* TOP CONSUMERS + RECENT LOGS */}
            <div className="grid lg:grid-cols-5 gap-6">
                <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                            {t('admin.ai_top_users')}
                        </h3>
                    </div>
                    {topUsers.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-400">
                            {t('admin.ai_no_logs')}
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {topUsers.map((u) => (
                                <div key={u.user_id} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                                    <div className="min-w-0">
                                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                                            {u.name}
                                        </div>
                                        <div className="text-[11px] text-slate-400 truncate" dir="ltr">
                                            {u.email}
                                        </div>
                                    </div>
                                    <div className="text-end shrink-0 font-mono" dir="ltr">
                                        <div className="font-bold text-indigo-600 dark:text-indigo-400">
                                            {u.requests_count} req
                                        </div>
                                        <div className="text-[10px] text-slate-400">
                                            {u.items_count} items
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {t('admin.ai_recent_logs')}
                        </h3>
                    </div>
                    {recentLogs.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-400">
                            {t('admin.ai_no_logs')}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead className="bg-slate-50 dark:bg-slate-800/70 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    <tr>
                                        <th className="text-start px-4 py-2.5">{t('admin.col_user')}</th>
                                        <th className="text-start px-3 py-2.5">{t('admin.ai_col_context')}</th>
                                        <th className="text-start px-3 py-2.5">{t('admin.col_status')}</th>
                                        <th className="text-end px-4 py-2.5">{t('admin.ai_col_time')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {recentLogs.map((log) => (
                                        <tr key={log.id}>
                                            <td className="px-4 py-2.5">
                                                <div className="font-semibold text-slate-800 dark:text-slate-100">
                                                    {log.user_name ?? 'System'}
                                                </div>
                                                <div className="text-[10px] font-mono text-slate-400" dir="ltr">
                                                    {log.model} · {log.provider}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <div className="font-medium text-slate-700 dark:text-slate-200">
                                                    {log.context}
                                                </div>
                                                {log.error_message && (
                                                    <div className="text-[10px] text-rose-600 dark:text-rose-400 truncate max-w-[180px]">
                                                        {log.error_message}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <span
                                                    className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                        statusBadgeClass[log.status] ?? statusBadgeClass.success
                                                    }`}
                                                >
                                                    {log.status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-2.5 text-end font-mono text-[10px] text-slate-400 whitespace-nowrap" dir="ltr">
                                                {log.created_at
                                                    ? new Date(log.created_at).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')
                                                    : '—'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
