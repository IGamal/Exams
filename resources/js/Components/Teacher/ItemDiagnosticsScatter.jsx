import { useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import RichTextRenderer from '../RichTextRenderer';

export default function ItemDiagnosticsScatter({ questions = [], onSelectQuestion }) {
    const { isDark, t } = usePreferences();
    const [hovered, setHovered] = useState(null);
    const [pinned, setPinned] = useState(null);
    const activePoint = pinned ?? hovered;

    const calibratedItems = questions.filter((q) => q.empirical_p !== null && q.responses_count > 0);

    const width = 640;
    const height = 260;
    const pad = { top: 20, right: 24, bottom: 34, left: 48 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const xFor = (b) => pad.left + ((Math.max(-3, Math.min(3, b)) + 3) / 6) * plotW;
    const yFor = (pPct) => pad.top + (1 - Math.max(0, Math.min(100, pPct)) / 100) * plotH;

    // Reference expected P(theta=0) curve across b in [-3, 3] for a=1.35, c=0.20
    const refSteps = [];
    for (let b = -3; b <= 3.01; b += 0.2) {
        const expected = (0.2 + 0.8 / (1 + Math.exp(1.35 * b))) * 100;
        refSteps.push(`${xFor(b)},${yFor(expected)}`);
    }

    const pointColor = (q) => {
        if (q.diagnostic_flags.includes('miscalibrated')) return '#f43f5e';
        if (q.diagnostic_flags.includes('low_discrimination')) return '#f59e0b';
        if (q.diagnostic_flags.includes('high_exposure')) return '#06b6d4';
        return '#10b981';
    };

    const gridStroke = isDark ? '#334155' : '#e2e8f0';

    return (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {t('teacher.diag_scatter_title')}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t('teacher.diag_scatter_sub', { count: calibratedItems.length })}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                        {t('teacher.diag_healthy')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                        {t('teacher.diag_low_a')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-cyan-500" />
                        {t('teacher.diag_high_exp')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                        {t('teacher.diag_miscalibrated')}
                    </span>
                </div>
            </div>

            {calibratedItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {t('teacher.diag_no_responses')}
                </div>
            ) : (
                <div dir="ltr" className="relative">
                    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
                        {[0, 25, 50, 75, 100].map((pct) => (
                            <g key={pct}>
                                <line
                                    x1={pad.left}
                                    x2={width - pad.right}
                                    y1={yFor(pct)}
                                    y2={yFor(pct)}
                                    stroke={gridStroke}
                                    strokeWidth={1}
                                />
                                <text
                                    x={pad.left - 8}
                                    y={yFor(pct) + 3}
                                    textAnchor="end"
                                    className="fill-slate-400 text-[10px] font-mono"
                                >
                                    {pct}%
                                </text>
                            </g>
                        ))}

                        {[-3, -2, -1, 0, 1, 2, 3].map((bTick) => (
                            <g key={bTick}>
                                <line
                                    x1={xFor(bTick)}
                                    x2={xFor(bTick)}
                                    y1={pad.top}
                                    y2={height - pad.bottom}
                                    stroke={bTick === 0 ? (isDark ? '#475569' : '#cbd5e1') : gridStroke}
                                    strokeDasharray={bTick === 0 ? '4 4' : undefined}
                                    strokeWidth={1}
                                />
                                <text
                                    x={xFor(bTick)}
                                    y={height - 10}
                                    textAnchor="middle"
                                    className="fill-slate-400 text-[10px] font-mono"
                                >
                                    b={bTick > 0 ? `+${bTick}` : bTick}
                                </text>
                            </g>
                        ))}

                        <polyline
                            fill="none"
                            stroke={isDark ? '#818cf8' : '#4f46e5'}
                            strokeWidth={1.75}
                            strokeDasharray="5 4"
                            opacity={0.7}
                            points={refSteps.join(' ')}
                        />

                        {calibratedItems.map((q) => {
                            const cx = xFor(Number(q.difficulty));
                            const cy = yFor(Number(q.empirical_p));
                            const radius = Math.min(10, Math.max(4.5, 4 + Math.sqrt(q.responses_count)));
                            const isSelected = activePoint?.id === q.id;

                            return (
                                <circle
                                    key={q.id}
                                    cx={cx}
                                    cy={cy}
                                    r={isSelected ? radius + 2 : radius}
                                    fill={pointColor(q)}
                                    fillOpacity={0.85}
                                    stroke={isDark ? '#0f172a' : '#ffffff'}
                                    strokeWidth={1.5}
                                    className="cursor-pointer transition-all"
                                    onMouseEnter={() => setHovered(q)}
                                    onMouseLeave={() => setHovered(null)}
                                    onClick={() => {
                                        setPinned((prev) => (prev?.id === q.id ? null : q));
                                        onSelectQuestion?.(q);
                                    }}
                                />
                            );
                        })}
                    </svg>

                    {activePoint && (
                        <div className="mt-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                                <div className="font-semibold text-slate-900 dark:text-white truncate">
                                    <RichTextRenderer text={activePoint.stem} inline />
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {activePoint.exam?.title}
                                </div>
                            </div>
                            <div className="font-mono text-[11px] text-indigo-700 dark:text-indigo-300 shrink-0">
                                b={activePoint.difficulty} · a={activePoint.discrimination} · P={activePoint.empirical_p}% (exp{' '}
                                {activePoint.expected_p}%) · n={activePoint.responses_count}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
