import { AlertTriangle, CheckCircle2, Info, Sparkles } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function TestInformationChart({ tifProfile, topics = [] }) {
    const { t } = usePreferences();

    if (!tifProfile) {
        return null;
    }

    const curve = Array.isArray(tifProfile.curve) ? tifProfile.curve : [];
    const buckets = tifProfile.buckets || {
        foundational: 0,
        intermediate: 0,
        advanced: 0,
        expert: 0,
    };
    const gaps = Array.isArray(tifProfile.gaps) ? tifProfile.gaps : [];

    const topicMap = Object.fromEntries((topics || []).map((tp) => [Number(tp.id), tp.name]));

    const width = 620;
    const height = 220;
    const padL = 44;
    const padR = 44;
    const padT = 18;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxInfo = Math.max(2.0, ...curve.map((pt) => Number(pt.information || 0)));
    const maxSe = 2.5;

    const xForTheta = (theta) => padL + ((Number(theta) + 3.0) / 6.0) * plotW;
    const yForInfo = (info) => padT + plotH - (Math.min(maxInfo, Number(info || 0)) / maxInfo) * plotH;
    const yForSe = (se) => padT + plotH - (Math.min(maxSe, Number(se || 0)) / maxSe) * plotH;

    const infoLinePoints = curve.map((pt) => `${xForTheta(pt.theta).toFixed(1)},${yForInfo(pt.information).toFixed(1)}`).join(' ');
    const infoAreaPath =
        curve.length > 0
            ? `M ${xForTheta(curve[0].theta).toFixed(1)},${(padT + plotH).toFixed(1)} ` +
              curve.map((pt) => `L ${xForTheta(pt.theta).toFixed(1)},${yForInfo(pt.information).toFixed(1)}`).join(' ') +
              ` L ${xForTheta(curve[curve.length - 1].theta).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
            : '';

    const seLinePoints = curve.map((pt) => `${xForTheta(pt.theta).toFixed(1)},${yForSe(pt.expected_se).toFixed(1)}`).join(' ');

    const passingX = xForTheta(tifProfile.passing_theta ?? 0);
    const targetSeY = yForSe(tifProfile.target_se ?? 0.4);

    const totalActive = Math.max(1, Number(tifProfile.active_count || 0));
    const bucketDefs = [
        {
            key: 'foundational',
            label: t('tif.bucket_foundational'),
            range: 'b < -1.0',
            count: buckets.foundational ?? 0,
            barClass: 'bg-sky-500',
        },
        {
            key: 'intermediate',
            label: t('tif.bucket_intermediate'),
            range: '-1.0 .. +0.25',
            count: buckets.intermediate ?? 0,
            barClass: 'bg-emerald-500',
        },
        {
            key: 'advanced',
            label: t('tif.bucket_advanced'),
            range: '+0.25 .. +1.25',
            count: buckets.advanced ?? 0,
            barClass: 'bg-amber-500',
        },
        {
            key: 'expert',
            label: t('tif.bucket_expert'),
            range: 'b ≥ +1.25',
            count: buckets.expert ?? 0,
            barClass: 'bg-rose-500',
        },
    ];

    const renderGapMessage = (gap) => {
        if (gap.code === 'blueprint_shortfall') {
            const topicName = topicMap[Number(gap.topic_id)] || `#${gap.topic_id}`;
            return t('tif.gap_blueprint_shortfall', {
                topic: topicName,
                current: gap.current,
                target: gap.target,
            });
        }
        return t(`tif.gap_${gap.code}`, {
            current: gap.current,
            target: gap.target,
        });
    };

    return (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        {t('tif.title')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t('tif.subtitle')}</p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                        <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                        {t('tif.legend_info')}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                        <span className="h-0.5 w-3.5 border-t-2 border-dashed border-amber-500" />
                        {t('tif.legend_se')}
                    </span>
                </div>
            </div>

            {/* Key TIF Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{t('tif.peak_info')}</div>
                    <div className="text-base font-extrabold font-mono text-indigo-600 dark:text-indigo-400 mt-0.5" dir="ltr">
                        {Number(tifProfile.peak_information ?? 0).toFixed(2)}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400" dir="ltr">
                        @ θ = {tifProfile.peak_theta >= 0 ? `+${tifProfile.peak_theta}` : tifProfile.peak_theta}
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{t('tif.passing_se')}</div>
                    <div
                        className={`text-base font-extrabold font-mono mt-0.5 ${
                            tifProfile.passing_expected_se <= (tifProfile.target_se ?? 0.45) + 0.1
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                        }`}
                        dir="ltr"
                    >
                        {Number(tifProfile.passing_expected_se ?? 0).toFixed(2)}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400" dir="ltr">
                        θ_pass = {tifProfile.passing_theta >= 0 ? `+${tifProfile.passing_theta}` : tifProfile.passing_theta}
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{t('tif.avg_core_info')}</div>
                    <div className="text-base font-extrabold font-mono text-slate-900 dark:text-white mt-0.5" dir="ltr">
                        {Number(tifProfile.avg_core_information ?? 0).toFixed(2)}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400" dir="ltr">
                        θ ∈ [-1.5, +1.5]
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{t('tif.coverage_health')}</div>
                    <div
                        className={`text-base font-extrabold mt-0.5 ${
                            gaps.length === 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                        }`}
                    >
                        {gaps.length === 0 ? t('tif.balanced') : t('tif.gaps_count', { count: gaps.length })}
                    </div>
                    <div className="text-[10px] text-slate-400">
                        {t('tif.active_items', { count: tifProfile.active_count ?? 0 })}
                    </div>
                </div>
            </div>

            {/* SVG TIF & SE Curve */}
            <div className="overflow-x-auto" dir="ltr">
                <svg
                    viewBox={`0 0 ${width} ${height}`}
                    className="w-full min-w-[440px] h-auto select-none"
                    role="img"
                    aria-label={t('tif.title')}
                >
                    <defs>
                        <linearGradient id="tifAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.32" />
                            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
                        </linearGradient>
                    </defs>

                    {/* Horizontal Grid Lines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                        const y = padT + plotH * (1 - ratio);
                        const infoVal = (maxInfo * ratio).toFixed(1);
                        const seVal = (maxSe * ratio).toFixed(1);
                        return (
                            <g key={ratio}>
                                <line
                                    x1={padL}
                                    x2={width - padR}
                                    y1={y}
                                    y2={y}
                                    className="stroke-slate-200 dark:stroke-slate-800"
                                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                                />
                                <text
                                    x={padL - 6}
                                    y={y + 3}
                                    textAnchor="end"
                                    className="fill-indigo-500 dark:fill-indigo-400 text-[9px] font-mono"
                                >
                                    {infoVal}
                                </text>
                                <text
                                    x={width - padR + 6}
                                    y={y + 3}
                                    textAnchor="start"
                                    className="fill-amber-500 dark:fill-amber-400 text-[9px] font-mono"
                                >
                                    {seVal}
                                </text>
                            </g>
                        );
                    })}

                    {/* Target SE horizontal reference */}
                    <line
                        x1={padL}
                        x2={width - padR}
                        y1={targetSeY}
                        y2={targetSeY}
                        stroke="#10b981"
                        strokeWidth="1"
                        strokeDasharray="4 3"
                    />
                    <text
                        x={width - padR - 4}
                        y={targetSeY - 4}
                        textAnchor="end"
                        className="fill-emerald-600 dark:fill-emerald-400 text-[9px] font-mono font-bold"
                    >
                        Target SE ({tifProfile.target_se})
                    </text>

                    {/* Passing Theta vertical line */}
                    <line
                        x1={passingX}
                        x2={passingX}
                        y1={padT}
                        y2={padT + plotH}
                        stroke="#ec4899"
                        strokeWidth="1.2"
                        strokeDasharray="3 3"
                    />
                    <text
                        x={passingX + 4}
                        y={padT + 11}
                        className="fill-pink-600 dark:fill-pink-400 text-[9px] font-mono font-bold"
                    >
                        Pass θ={tifProfile.passing_theta}
                    </text>

                    {/* TIF Area & Curve */}
                    {infoAreaPath && <path d={infoAreaPath} fill="url(#tifAreaGrad)" />}
                    {infoLinePoints && (
                        <polyline
                            fill="none"
                            stroke="#6366f1"
                            strokeWidth="2.4"
                            strokeLinejoin="round"
                            points={infoLinePoints}
                        />
                    )}

                    {/* Expected SE Curve */}
                    {seLinePoints && (
                        <polyline
                            fill="none"
                            stroke="#f59e0b"
                            strokeWidth="1.8"
                            strokeDasharray="5 3"
                            strokeLinejoin="round"
                            points={seLinePoints}
                        />
                    )}

                    {/* X-Axis Theta Labels */}
                    {[-3, -2, -1, 0, 1, 2, 3].map((tick) => {
                        const x = xForTheta(tick);
                        return (
                            <g key={tick}>
                                <line
                                    x1={x}
                                    x2={x}
                                    y1={padT + plotH}
                                    y2={padT + plotH + 4}
                                    className="stroke-slate-300 dark:stroke-slate-700"
                                />
                                <text
                                    x={x}
                                    y={height - 10}
                                    textAnchor="middle"
                                    className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                                >
                                    {tick > 0 ? `+${tick}` : tick}
                                </text>
                            </g>
                        );
                    })}
                </svg>
            </div>

            {/* Difficulty Coverage Buckets */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {bucketDefs.map((b) => {
                    const pct = Math.min(100, Math.round((b.count / totalActive) * 100));
                    return (
                        <div
                            key={b.key}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-3 space-y-1.5"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{b.label}</span>
                                <span className="text-xs font-extrabold font-mono text-slate-900 dark:text-white">
                                    {b.count}
                                </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                <div className={`h-full rounded-full ${b.barClass}`} style={{ width: `${pct}%` }} />
                            </div>
                            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400" dir="ltr">
                                <span>{b.range}</span>
                                <span>{pct}%</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Actionable Difficulty & Blueprint Gap Alerts */}
            {gaps.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{t('tif.no_gaps')}</span>
                </div>
            ) : (
                <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200">{t('tif.gaps_heading')}</div>
                    {gaps.map((gap, idx) => {
                        const isCritical = gap.severity === 'critical';
                        const isWarn = gap.severity === 'warning';
                        const Icon = isCritical || isWarn ? AlertTriangle : Info;
                        const boxClass = isCritical
                            ? 'border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                            : isWarn
                              ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                              : 'border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/30 text-sky-800 dark:text-sky-300';

                        return (
                            <div
                                key={`${gap.code}-${gap.topic_id || idx}`}
                                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium ${boxClass}`}
                            >
                                <Icon className="h-4 w-4 shrink-0 mt-0.5" />
                                <span>{renderGapMessage(gap)}</span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
