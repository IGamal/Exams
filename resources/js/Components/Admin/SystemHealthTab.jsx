import { router } from '@inertiajs/react';
import {
    CheckCircle2,
    Clock,
    Cpu,
    Database,
    Mail,
    Play,
    RefreshCw,
    RotateCcw,
    Server,
    Settings,
    Sparkles,
    Trash2,
    Wrench,
} from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function SystemHealthTab({ systemHealth = {}, onOpenSettings }) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();
    const [busyAction, setBusyAction] = useState(null);
    const [smtpTarget, setSmtpTarget] = useState('');

    const ai = systemHealth.ai ?? {};
    const queue = systemHealth.queue ?? {};
    const env = systemHealth.environment ?? {};
    const scheduler = systemHealth.scheduler ?? [];
    const failedJobs = queue.failed_jobs ?? [];

    const runAiDiagnostic = () => {
        setBusyAction('ai');
        router.post('/admin/system/test-ai', {}, {
            preserveScroll: true,
            onFinish: () => setBusyAction(null),
        });
    };

    const runSmtpDiagnostic = (e) => {
        e.preventDefault();
        setBusyAction('smtp');
        router.post('/admin/system/test-smtp', { to_email: smtpTarget || null }, {
            preserveScroll: true,
            onFinish: () => setBusyAction(null),
        });
    };

    const runSchedulerTask = (command) => {
        setBusyAction(`cmd-${command}`);
        router.post('/admin/system/run-command', { command }, {
            preserveScroll: true,
            onFinish: () => setBusyAction(null),
        });
    };

    const retryJob = (uuid) => {
        setBusyAction(`retry-${uuid}`);
        router.post(`/admin/system/failed-jobs/${uuid}/retry`, {}, {
            preserveScroll: true,
            onFinish: () => setBusyAction(null),
        });
    };

    const retryAllJobs = () => {
        setBusyAction('retry-all');
        router.post('/admin/system/failed-jobs/retry-all', {}, {
            preserveScroll: true,
            onFinish: () => setBusyAction(null),
        });
    };

    const forgetJob = async (uuid) => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('admin.sys_forget_confirm', { uuid: uuid.slice(0, 8) }),
            tone: 'danger',
        });
        if (!ok) {
            return;
        }
        setBusyAction(`forget-${uuid}`);
        router.delete(`/admin/system/failed-jobs/${uuid}`, {
            preserveScroll: true,
            onFinish: () => setBusyAction(null),
        });
    };

    const flushJobs = async () => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('admin.sys_flush_confirm', { count: failedJobs.length }),
            tone: 'danger',
        });
        if (!ok) {
            return;
        }
        setBusyAction('flush');
        router.delete('/admin/system/failed-jobs', {
            preserveScroll: true,
            onFinish: () => setBusyAction(null),
        });
    };

    return (
        <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                        <Server className="h-5 w-5" />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t('admin.sys_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t('admin.sys_sub')}
                        </p>
                    </div>
                </div>

                {onOpenSettings && (
                    <button
                        type="button"
                        onClick={onOpenSettings}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                        <Settings className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>{t('admin.sys_defaults_btn')}</span>
                    </button>
                )}
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
                {/* AI QUESTION GENERATOR STATUS */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                                <Sparkles className="h-4 w-4" />
                            </span>
                            <div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                    {t('admin.sys_ai_heading')}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {ai.gemini_configured ? t('admin.sys_ai_gemini_hint') : t('admin.sys_ai_local_hint')}
                                </p>
                            </div>
                        </div>

                        <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${
                                ai.gemini_configured
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                        >
                            {ai.gemini_configured ? t('admin.sys_ai_gemini') : t('admin.sys_ai_local')}
                        </span>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3.5 text-xs">
                        <div>
                            <div className="text-[10px] font-semibold uppercase text-slate-400">
                                {t('admin.sys_ai_model')}
                            </div>
                            <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5" dir="ltr">
                                {ai.gemini_model || 'gemini-2.5-flash'}
                            </div>
                        </div>
                        <div>
                            <div className="text-[10px] font-semibold uppercase text-slate-400">
                                Provider Mode
                            </div>
                            <div className="font-mono font-bold text-indigo-600 dark:text-indigo-400 mt-0.5" dir="ltr">
                                {ai.active_provider || 'local_synthesizer'}
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end">
                        <button
                            type="button"
                            disabled={busyAction === 'ai'}
                            onClick={runAiDiagnostic}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                        >
                            <Cpu className="h-3.5 w-3.5" />
                            <span>{t('admin.sys_ai_test_btn')}</span>
                        </button>
                    </div>
                </div>

                {/* SMTP EMAIL DIAGNOSTIC CARD */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                <Mail className="h-4 w-4" />
                            </span>
                            <div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                    {t('admin.sys_smtp_heading')}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('admin.sys_smtp_sub')}
                                </p>
                            </div>
                        </div>
                        <span className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200" dir="ltr">
                            {env.mail_mailer || 'log'}
                        </span>
                    </div>

                    <form onSubmit={runSmtpDiagnostic} className="space-y-3">
                        <input
                            type="email"
                            value={smtpTarget}
                            onChange={(e) => setSmtpTarget(e.target.value)}
                            placeholder={t('admin.sys_smtp_ph')}
                            dir="ltr"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={busyAction === 'smtp'}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                                <Mail className="h-3.5 w-3.5" />
                                <span>{t('admin.sys_smtp_btn')}</span>
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            {/* AUTOMATED SCHEDULER TASKS */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400">
                        <Clock className="h-4 w-4" />
                    </span>
                    <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {t('admin.sys_scheduler_heading')}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t('admin.sys_scheduler_sub')}
                        </p>
                    </div>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {scheduler.map((task) => (
                        <div
                            key={task.command}
                            className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                            <div>
                                <div className="font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                                    {task.command}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {task.schedule}
                                    {task.last_run?.ran_at && (
                                        <>
                                            {' · '}
                                            <span className="text-emerald-600 dark:text-emerald-400">
                                                {new Date(task.last_run.ran_at).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}
                                            </span>
                                            {task.last_run.message ? ` (${task.last_run.message})` : ''}
                                        </>
                                    )}
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={busyAction === `cmd-${task.command}`}
                                onClick={() => runSchedulerTask(task.command)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 disabled:opacity-50 cursor-pointer"
                            >
                                <Play className="h-3 w-3" />
                                <span>{t('admin.sys_run_now')}</span>
                            </button>
                        </div>
                    ))}
                </div>
            </div>

            {/* RUNTIME, MAIL & STORAGE */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-50 dark:bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
                                <Database className="h-4 w-4" />
                            </span>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('admin.sys_env_heading')}
                            </h3>
                        </div>

                        <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                env.storage_linked
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                        >
                            <CheckCircle2 className="h-3 w-3" />
                            {env.storage_linked ? t('admin.sys_storage_ok') : t('admin.sys_storage_missing')}
                        </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs" dir="ltr">
                        {[
                            { label: 'PHP / Laravel', value: `${env.php_version} · v${env.laravel_version}` },
                            { label: 'Environment', value: env.app_env },
                            { label: 'Database', value: env.db_connection },
                            { label: 'Cache / Session', value: `${env.cache_store} / ${env.session_driver}` },
                            { label: 'Mail Driver', value: env.mail_mailer },
                            { label: 'Mail From', value: env.mail_from || '—' },
                        ].map((item) => (
                            <div
                                key={item.label}
                                className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-2.5"
                            >
                                <div className="text-[10px] font-semibold uppercase text-slate-400">
                                    {item.label}
                                </div>
                                <div className="font-mono font-bold text-slate-800 dark:text-slate-100 truncate mt-0.5">
                                    {item.value}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

            {/* QUEUE & FAILED JOBS */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400">
                            <Wrench className="h-4 w-4" />
                        </span>
                        <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('admin.sys_queue_heading')}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                {t('admin.sys_queue_driver')}: <span dir="ltr">{queue.connection}</span> · {t('admin.sys_queue_pending')}:{' '}
                                {queue.pending_jobs_count ?? 0} · {t('admin.sys_queue_failed')}:{' '}
                                {queue.failed_jobs_count ?? 0}
                            </p>
                        </div>
                    </div>

                    {failedJobs.length > 0 && (
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={busyAction === 'retry-all'}
                                onClick={retryAllJobs}
                                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                                <RefreshCw className="h-3.5 w-3.5" />
                                <span>{t('admin.sys_retry_all')}</span>
                            </button>
                            <button
                                type="button"
                                disabled={busyAction === 'flush'}
                                onClick={flushJobs}
                                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50 cursor-pointer"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{t('admin.sys_flush')}</span>
                            </button>
                        </div>
                    )}
                </div>

                {failedJobs.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        {t('admin.sys_no_failed')}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead className="bg-slate-50 dark:bg-slate-800/70 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                <tr>
                                    <th className="text-start px-5 py-3">UUID</th>
                                    <th className="text-start px-4 py-3">Queue</th>
                                    <th className="text-start px-4 py-3">Exception</th>
                                    <th className="text-start px-4 py-3">Failed At</th>
                                    <th className="text-end px-5 py-3">{t('admin.col_actions')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {failedJobs.map((job) => (
                                    <tr key={job.uuid} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                                        <td className="px-5 py-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap" dir="ltr">
                                            {job.uuid.slice(0, 8)}…
                                        </td>
                                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400" dir="ltr">
                                            {job.connection}/{job.queue}
                                        </td>
                                        <td className="px-4 py-3 text-rose-700 dark:text-rose-300 max-w-md truncate" dir="ltr">
                                            {job.summary}
                                        </td>
                                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap" dir="ltr">
                                            {job.failed_at}
                                        </td>
                                        <td className="px-5 py-3 text-end whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={busyAction === `retry-${job.uuid}`}
                                                    onClick={() => retryJob(job.uuid)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800/60 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                                                >
                                                    <RotateCcw className="h-3 w-3" />
                                                    <span>{t('admin.sys_retry')}</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyAction === `forget-${job.uuid}`}
                                                    onClick={() => forgetJob(job.uuid)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/60 px-2.5 py-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                    <span>{t('admin.sys_forget')}</span>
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
