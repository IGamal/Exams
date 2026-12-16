import { Link } from '@inertiajs/react';
import { BarChart3, Users } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function GroupComparisonCard({ groups = [], title = null, subtitle = null }) {
    const { t } = usePreferences();

    return (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
                    <BarChart3 className="h-4 w-4" />
                </span>
                <div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        {title || t('comparison.title')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        {subtitle || t('comparison.sub')}
                    </p>
                </div>
            </div>

            {groups.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {t('comparison.empty')}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {groups.map((grp) => {
                        const scoreWidth =
                            grp.avg_score !== null && grp.avg_score !== undefined
                                ? Math.max(4, Math.min(100, Number(grp.avg_score)))
                                : 0;

                        return (
                            <div
                                key={grp.id}
                                className="min-w-0 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span
                                            className="h-2.5 w-2.5 rounded-full shrink-0"
                                            style={{ backgroundColor: grp.color || '#4f46e5' }}
                                        />
                                        {grp.id !== 'ungrouped' ? (
                                            <Link
                                                href={`/teacher/groups/${grp.id}`}
                                                className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline truncate"
                                            >
                                                {grp.name}
                                            </Link>
                                        ) : (
                                            <span className="font-bold text-xs sm:text-sm text-slate-700 dark:text-slate-300 truncate">
                                                {t('detail.ungrouped_students')}
                                            </span>
                                        )}
                                    </div>
                                    {grp.code && (
                                        <span className="font-mono text-[10px] rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-slate-600 dark:text-slate-300 shrink-0">
                                            {grp.code}
                                        </span>
                                    )}
                                </div>

                                <div className="grid grid-cols-3 gap-2 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-100 dark:border-slate-800 p-2.5 text-center">
                                    <div>
                                        <div className="text-[10px] font-semibold uppercase text-slate-400 truncate">
                                            {t('teacher.pass_rate')}
                                        </div>
                                        <div
                                            className="text-xs sm:text-sm font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5"
                                            dir="ltr"
                                        >
                                            {grp.pass_rate !== null && grp.pass_rate !== undefined
                                                ? `${grp.pass_rate}%`
                                                : '—'}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] font-semibold uppercase text-slate-400 truncate">
                                            {t('teacher.avg_score')}
                                        </div>
                                        <div
                                            className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white mt-0.5"
                                            dir="ltr"
                                        >
                                            {grp.avg_score !== null && grp.avg_score !== undefined
                                                ? `${grp.avg_score}/100`
                                                : '—'}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] font-semibold uppercase text-slate-400 truncate">
                                            {t('teacher.avg_theta')}
                                        </div>
                                        <div
                                            className="text-xs sm:text-sm font-mono font-bold text-indigo-600 dark:text-indigo-400 mt-0.5"
                                            dir="ltr"
                                        >
                                            {grp.avg_theta !== null && grp.avg_theta !== undefined
                                                ? grp.avg_theta >= 0
                                                    ? `+${grp.avg_theta}`
                                                    : grp.avg_theta
                                                : '—'}
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/70 overflow-hidden">
                                        <div
                                            className="h-full rounded-full transition-all"
                                            style={{
                                                width: `${scoreWidth}%`,
                                                backgroundColor: grp.color || '#4f46e5',
                                            }}
                                        />
                                    </div>
                                    <div
                                        className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400"
                                        dir="ltr"
                                    >
                                        <span className="inline-flex items-center gap-1">
                                            <Users className="h-3 w-3 text-slate-400" />
                                            {grp.students_count ?? grp.total_students ?? 0} {t('comparison.col_students')}
                                        </span>
                                        <span className="font-mono">
                                            {grp.attempts_count ?? grp.completed_students ?? 0}{' '}
                                            {t('comparison.col_attempts')}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
