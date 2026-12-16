import { Activity, BarChart3, Layers } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import ThetaDistributionChart from '../Teacher/ThetaDistributionChart';

export default function OverviewAnalyticsCharts({ analytics = {} }) {
    const { t } = usePreferences();
    const dailyTrend = analytics.dailyTrend ?? [];
    const topicPerformance = analytics.topicPerformance ?? [];
    const thetaDistribution = analytics.thetaDistribution ?? [];

    const maxTrendValue = Math.max(
        1,
        ...dailyTrend.flatMap((d) => [d.registrations ?? 0, d.attempts ?? 0])
    );

    const totalCompleted = thetaDistribution.reduce((sum, item) => sum + (item.count ?? 0), 0);
    const totalRegistrations14d = dailyTrend.reduce((sum, d) => sum + (d.registrations ?? 0), 0);
    const totalAttempts14d = dailyTrend.reduce((sum, d) => sum + (d.attempts ?? 0), 0);

    return (
        <div className="space-y-6">
            {/* 14-DAY REGISTRATIONS & ATTEMPTS TREND */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                            <BarChart3 className="h-4 w-4" />
                        </span>
                        <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('admin.analytics_trend_title')}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('admin.analytics_trend_sub')}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-1 font-semibold text-indigo-700 dark:text-indigo-300">
                            <span className="h-2 w-2 rounded-full bg-indigo-600 dark:bg-indigo-400" />
                            {t('admin.analytics_registrations')}: <span className="font-mono font-bold">{totalRegistrations14d}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-300">
                            <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                            {t('admin.analytics_attempts')}: <span className="font-mono font-bold">{totalAttempts14d}</span>
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-14 gap-1.5 sm:gap-2 items-end h-44 pt-4" dir="ltr">
                    {dailyTrend.map((day) => {
                        const regHeight =
                            day.registrations > 0
                                ? Math.max(10, Math.round((day.registrations / maxTrendValue) * 100))
                                : 4;
                        const attHeight =
                            day.attempts > 0
                                ? Math.max(10, Math.round((day.attempts / maxTrendValue) * 100))
                                : 4;

                        return (
                            <div
                                key={day.date}
                                className="group flex flex-col items-center justify-end h-full gap-1.5 min-w-0"
                                title={`${day.date} — ${t('admin.analytics_registrations')}: ${day.registrations}, ${t('admin.analytics_attempts')}: ${day.attempts}`}
                            >
                                <div className="w-full flex-1 flex items-end justify-center gap-0.5 sm:gap-1 bg-slate-50 dark:bg-slate-800/50 rounded-lg px-0.5 sm:px-1 py-1">
                                    <div
                                        className={`w-1/2 rounded-t transition-all ${
                                            day.registrations > 0
                                                ? 'bg-indigo-500 dark:bg-indigo-400 group-hover:bg-indigo-600'
                                                : 'bg-slate-200 dark:bg-slate-700/50'
                                        }`}
                                        style={{ height: `${regHeight}%` }}
                                    />
                                    <div
                                        className={`w-1/2 rounded-t transition-all ${
                                            day.attempts > 0
                                                ? 'bg-emerald-500 dark:bg-emerald-400 group-hover:bg-emerald-600'
                                                : 'bg-slate-200 dark:bg-slate-700/50'
                                        }`}
                                        style={{ height: `${attHeight}%` }}
                                    />
                                </div>
                                <span className="text-[9px] font-mono text-slate-400 truncate max-w-full">
                                    {day.date.slice(5)}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
                {/* TOPIC PERFORMANCE & PASS RATES */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                    <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-50 dark:bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
                            <Layers className="h-4 w-4" />
                        </span>
                        <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('admin.analytics_topics_title')}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('admin.analytics_topics_sub')}
                            </p>
                        </div>
                    </div>

                    {topicPerformance.length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-400">
                            {t('admin.analytics_topic_empty')}
                        </div>
                    ) : (
                        <div className="space-y-3.5">
                            {topicPerformance.map((tp) => (
                                <div key={tp.topic_id ?? tp.name} className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-2 text-xs">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span
                                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                                style={{ backgroundColor: tp.color || '#4f46e5' }}
                                            />
                                            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                                {tp.name}
                                            </span>
                                            <span className="text-[11px] font-mono text-slate-400 shrink-0">
                                                ({tp.attempts_count})
                                            </span>
                                        </div>
                                        <div className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300 shrink-0" dir="ltr">
                                            {tp.pass_rate}% · avg {tp.avg_score}
                                        </div>
                                    </div>
                                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                        <div
                                            className="h-full rounded-full transition-all duration-300"
                                            style={{
                                                width: `${Math.max(3, tp.pass_rate)}%`,
                                                backgroundColor: tp.color || '#4f46e5',
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* PLATFORM-WIDE THETA DISTRIBUTION */}
                <ThetaDistributionChart
                    distribution={thetaDistribution}
                    title={t('admin.analytics_theta_title')}
                    subtitle={t('admin.analytics_theta_sub', {
                        count: totalCompleted,
                        avg: analytics.avgTheta ?? 0,
                    })}
                />
            </div>
        </div>
    );
}
