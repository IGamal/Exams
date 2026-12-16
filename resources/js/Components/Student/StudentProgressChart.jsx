import { useState } from 'react';
import { usePreferences } from '../../Contexts/PreferencesContext';

export default function StudentProgressChart({ history = [], height = 240 }) {
    const [hovered, setHovered] = useState(null);
    const [pinned, setPinned] = useState(null);
    const activeItem = pinned ?? hovered;
    const { isDark, t } = usePreferences();

    if (!history.length) {
        return (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('student_hub.progress_empty')}
            </div>
        );
    }

    const width = 720;
    const pad = { top: 22, right: 28, bottom: 38, left: 46 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const minY = -3.0;
    const maxY = 3.0;
    const count = history.length;

    const xFor = (idx) => {
        if (count === 1) return pad.left + plotW / 2;
        return pad.left + (idx / (count - 1)) * plotW;
    };

    const yFor = (val) => {
        const clamped = Math.max(minY, Math.min(maxY, val));
        return pad.top + ((maxY - clamped) / (maxY - minY)) * plotH;
    };

    const linePoints = history.map((item, idx) => `${xFor(idx)},${yFor(item.theta)}`).join(' ');
    const upperBand = history.map((item, idx) => `${xFor(idx)},${yFor(item.theta + (item.se ?? 0))}`);
    const lowerBand = [...history]
        .reverse()
        .map((item, revIdx) => {
            const origIdx = count - 1 - revIdx;
            return `${xFor(origIdx)},${yFor(item.theta - (item.se ?? 0))}`;
        });
    const bandPoints = [...upperBand, ...lowerBand].join(' ');

    const yTicks = [-3, -2, -1, 0, 1, 2, 3];
    const zeroStroke = isDark ? '#475569' : '#cbd5e1';
    const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
    const nodeStroke = isDark ? '#0f172a' : '#ffffff';

    return (
        <div className="relative w-full" dir="ltr">
            <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-auto overflow-visible select-none"
                role="img"
                aria-label="Student Longitudinal Ability Progression"
            >
                {yTicks.map((tick) => {
                    const y = yFor(tick);
                    return (
                        <g key={tick}>
                            <line
                                x1={pad.left}
                                x2={width - pad.right}
                                y1={y}
                                y2={y}
                                stroke={tick === 0 ? zeroStroke : gridStroke}
                                strokeDasharray={tick === 0 ? '4 4' : undefined}
                                strokeWidth={1}
                            />
                            <text
                                x={pad.left - 10}
                                y={y + 4}
                                textAnchor="end"
                                className="fill-slate-400 text-[11px] font-mono"
                            >
                                {tick > 0 ? `+${tick}` : tick}
                            </text>
                        </g>
                    );
                })}

                {count > 1 && (
                    <polygon
                        points={bandPoints}
                        fill={isDark ? 'rgba(129, 140, 248, 0.14)' : 'rgba(79, 70, 229, 0.10)'}
                    />
                )}

                {count > 1 && (
                    <polyline
                        fill="none"
                        stroke={isDark ? '#818cf8' : '#4f46e5'}
                        strokeWidth={2.75}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={linePoints}
                    />
                )}

                {history.map((item, idx) => {
                    const cx = xFor(idx);
                    const cy = yFor(item.theta);
                    return (
                        <g key={item.attempt_id ?? idx}>
                            <text
                                x={cx}
                                y={height - 10}
                                textAnchor="middle"
                                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                            >
                                #{idx + 1} ({item.date_label})
                            </text>
                            <circle
                                cx={cx}
                                cy={cy}
                                r={activeItem?.attempt_id === item.attempt_id ? 7 : 5}
                                fill={item.passed ? '#10b981' : '#f43f5e'}
                                stroke={nodeStroke}
                                strokeWidth={2}
                                className="cursor-pointer transition-all"
                                onMouseEnter={() => setHovered(item)}
                                onMouseLeave={() => setHovered(null)}
                                onClick={() =>
                                    setPinned((prev) => (prev?.attempt_id === item.attempt_id ? null : item))
                                }
                            />
                        </g>
                    );
                })}
            </svg>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                        {t('dash.passed_badge')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                        {t('results.failed')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-4 rounded-sm bg-indigo-600/20 dark:bg-indigo-400/25" />
                        {t('chart.se_band')}
                    </span>
                </div>

                {activeItem && (
                    <div className="rounded-lg bg-slate-900 dark:bg-slate-800 px-3 py-1 text-white font-mono text-[11px] shadow-sm">
                        {activeItem.exam_title} · θ={activeItem.theta >= 0 ? `+${activeItem.theta}` : activeItem.theta} (±
                        {activeItem.se}) · {activeItem.final_score}%
                    </div>
                )}
            </div>
        </div>
    );
}
