import { usePreferences } from '../../Contexts/PreferencesContext';

export default function ThetaDistributionChart({
    distribution = [],
    title = null,
    subtitle = null,
}) {
    const { t } = usePreferences();
    const maxCount = Math.max(1, ...distribution.map((d) => d.count));
    const total = distribution.reduce((acc, d) => acc + d.count, 0);

    const barColors = {
        very_low: 'bg-rose-500 dark:bg-rose-400',
        low: 'bg-amber-500 dark:bg-amber-400',
        mid: 'bg-indigo-500 dark:bg-indigo-400',
        high: 'bg-cyan-500 dark:bg-cyan-400',
        very_high: 'bg-emerald-500 dark:bg-emerald-400',
    };

    return (
        <div className="h-full flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {title ?? t('teacher.theta_dist_title')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        {subtitle ?? t('teacher.theta_dist_sub', { count: total })}
                    </p>
                </div>
                <span
                    dir="ltr"
                    className="font-mono text-[11px] rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0"
                >
                    θ ∈ [-3.0, +3.0]
                </span>
            </div>

            {/* Mobile horizontal layout (< sm) prevents 5-column label truncation on narrow screens */}
            <div className="sm:hidden space-y-2.5 pt-1">
                {distribution.map((item) => {
                    const widthPct = total > 0 ? Math.max(item.count > 0 ? 6 : 0, Math.round((item.count / maxCount) * 100)) : 0;
                    const sharePct = total > 0 ? Math.round((item.count / total) * 100) : 0;
                    const compactRange = String(item.range ?? '').replace(/\s+\.\.\s+/g, '..');

                    return (
                        <div key={item.bucket} className="space-y-1">
                            <div className="flex items-baseline justify-between gap-2 text-xs">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">
                                    {t(`teacher.bucket_${item.bucket}`)}{' '}
                                    <span dir="ltr" className="text-[10px] font-mono font-normal text-slate-400">
                                        ({compactRange})
                                    </span>
                                </span>
                                <span dir="ltr" className="font-mono font-bold text-slate-700 dark:text-slate-200 shrink-0">
                                    {item.count} <span className="text-[10px] font-normal text-slate-400">({sharePct}%)</span>
                                </span>
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800/70 overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                        item.count > 0
                                            ? barColors[item.bucket] || 'bg-indigo-500'
                                            : 'bg-slate-200 dark:bg-slate-700/50'
                                    }`}
                                    style={{ width: `${widthPct}%` }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="hidden sm:grid sm:grid-cols-5 sm:gap-3 flex-1 min-h-[12rem] pt-2" dir="ltr">
                {distribution.map((item) => {
                    const heightPct = total > 0 ? Math.max(10, Math.round((item.count / maxCount) * 100)) : 8;
                    const sharePct = total > 0 ? Math.round((item.count / total) * 100) : 0;
                    const compactRange = String(item.range ?? '').replace(/\s+\.\.\s+/g, '..');

                    return (
                        <div key={item.bucket} className="flex flex-col items-center gap-2 h-full min-w-0">
                            <span
                                dir="ltr"
                                className="text-[11px] font-bold text-slate-700 dark:text-slate-200 font-mono text-center leading-tight"
                            >
                                {item.count}{' '}
                                <span className="text-[10px] font-normal text-slate-400">({sharePct}%)</span>
                            </span>

                            <div className="w-full max-w-[52px] flex-1 min-h-[7rem] flex items-end bg-slate-100 dark:bg-slate-800/70 rounded-xl overflow-hidden p-1">
                                <div
                                    className={`w-full rounded-lg transition-all duration-300 ${
                                        item.count > 0
                                            ? barColors[item.bucket] || 'bg-indigo-500'
                                            : 'bg-slate-200 dark:bg-slate-700/50'
                                    }`}
                                    style={{ height: item.count > 0 ? `${heightPct}%` : '4px' }}
                                />
                            </div>

                            <div className="w-full text-center leading-tight space-y-0.5">
                                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                                    {t(`teacher.bucket_${item.bucket}`)}
                                </div>
                                <div
                                    className="text-[10px] font-mono tracking-tight text-slate-400 whitespace-nowrap"
                                    dir="ltr"
                                >
                                    {compactRange}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
