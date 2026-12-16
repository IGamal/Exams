import { Flame } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';

function masteryTone(accuracy) {
    if (accuracy >= 80) {
        return {
            badge: 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
            border: 'border-emerald-200/80 dark:border-emerald-800/50',
            labelKey: 'mastery.strong',
        };
    }
    if (accuracy >= 60) {
        return {
            badge: 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300',
            border: 'border-indigo-200/80 dark:border-indigo-800/50',
            labelKey: 'mastery.proficient',
        };
    }
    if (accuracy >= 40) {
        return {
            badge: 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300',
            border: 'border-amber-200/80 dark:border-amber-800/50',
            labelKey: 'mastery.developing',
        };
    }
    return {
        badge: 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300',
        border: 'border-rose-200/80 dark:border-rose-800/50',
        labelKey: 'mastery.needs_review',
    };
}

export default function TopicMasteryHeatmap({ topics = [], title = null, subtitle = null }) {
    const { t } = usePreferences();

    return (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                        <Flame className="h-4 w-4" />
                    </span>
                    <div>
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                            {title || t('mastery.title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {subtitle || t('mastery.sub')}
                        </p>
                    </div>
                </div>
            </div>

            {topics.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {t('mastery.empty')}
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {topics.map((item) => {
                        const tone = masteryTone(Number(item.accuracy ?? 0));
                        return (
                            <div
                                key={`${item.topic_id ?? 'g'}-${item.topic}`}
                                className={`rounded-xl border ${tone.border} bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2.5`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                                        {item.topic}
                                    </span>
                                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${tone.badge}`}>
                                        {t(tone.labelKey)}
                                    </span>
                                </div>

                                <div className="flex items-baseline justify-between gap-2">
                                    <span className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white" dir="ltr">
                                        {item.accuracy}%
                                    </span>
                                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                                        {item.correct}/{item.total} · b̄={item.avg_difficulty >= 0 ? `+${item.avg_difficulty}` : item.avg_difficulty}
                                    </span>
                                </div>

                                <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/70 overflow-hidden">
                                    <div
                                        className="h-full rounded-full transition-all"
                                        style={{
                                            width: `${Math.min(100, Math.max(4, Number(item.accuracy ?? 0)))}%`,
                                            backgroundColor: item.color || '#4f46e5',
                                        }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
