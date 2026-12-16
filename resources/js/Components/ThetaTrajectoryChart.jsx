import { useState } from 'react';
import { usePreferences } from '../Contexts/PreferencesContext';

export default function ThetaTrajectoryChart({ trajectory = [], passingTheta = null, height = 270 }) {
    const [hovered, setHovered] = useState(null);
    const [pinned, setPinned] = useState(null);
    const activePoint = pinned ?? hovered;
    const { isDark, t } = usePreferences();

    if (!trajectory.length) {
        return null;
    }

    const width = 720;
    const pad = { top: 24, right: 28, bottom: 38, left: 48 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const minY = -3.0;
    const maxY = 3.0;
    const maxStep = Math.max(1, trajectory.length - 1);

    const xFor = (step) => pad.left + (step / maxStep) * plotW;
    const yFor = (val) => {
        const clamped = Math.max(minY, Math.min(maxY, val));
        return pad.top + ((maxY - clamped) / (maxY - minY)) * plotH;
    };

    const thetaLinePoints = trajectory.map((p) => `${xFor(p.step)},${yFor(p.theta)}`).join(' ');

    const upperBand = trajectory.map((p) => `${xFor(p.step)},${yFor(p.theta + (p.se ?? 0))}`);
    const lowerBand = [...trajectory]
        .reverse()
        .map((p) => `${xFor(p.step)},${yFor(p.theta - (p.se ?? 0))}`);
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
                aria-label="Adaptive Ability Theta Trajectory"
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

                {passingTheta !== null && (
                    <g>
                        <line
                            x1={pad.left}
                            x2={width - pad.right}
                            y1={yFor(passingTheta)}
                            y2={yFor(passingTheta)}
                            stroke="#10b981"
                            strokeDasharray="6 4"
                            strokeWidth={1.5}
                        />
                        <text
                            x={width - pad.right}
                            y={yFor(passingTheta) - 6}
                            textAnchor="end"
                            className="fill-emerald-600 dark:fill-emerald-400 text-[10px] font-semibold"
                        >
                            {t('chart.passing_theta', {
                                val: passingTheta >= 0 ? `+${passingTheta}` : passingTheta,
                            })}
                        </text>
                    </g>
                )}

                <polygon
                    points={bandPoints}
                    fill={isDark ? 'rgba(129, 140, 248, 0.16)' : 'rgba(79, 70, 229, 0.12)'}
                />

                <polyline
                    fill="none"
                    stroke={isDark ? '#818cf8' : '#4f46e5'}
                    strokeWidth={2.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={thetaLinePoints}
                />

                {trajectory.map((p) => {
                    const cx = xFor(p.step);
                    const cyTheta = yFor(p.theta);

                    return (
                        <g key={p.step}>
                            <text
                                x={cx}
                                y={height - 10}
                                textAnchor="middle"
                                className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono"
                            >
                                {p.step === 0 ? t('chart.start') : `Q${p.step}`}
                            </text>

                            {p.difficulty !== null && p.difficulty !== undefined && (
                                <>
                                    <line
                                        x1={cx}
                                        x2={cx}
                                        y1={cyTheta}
                                        y2={yFor(p.difficulty)}
                                        stroke={zeroStroke}
                                        strokeWidth={1}
                                        strokeDasharray="2 2"
                                    />
                                    <circle
                                        cx={cx}
                                        cy={yFor(p.difficulty)}
                                        r={5}
                                        fill={p.is_correct ? '#10b981' : '#f43f5e'}
                                        stroke={nodeStroke}
                                        strokeWidth={1.5}
                                    />
                                </>
                            )}

                            <circle
                                cx={cx}
                                cy={cyTheta}
                                r={activePoint?.step === p.step ? 6.5 : 4.5}
                                fill={isDark ? '#818cf8' : '#4f46e5'}
                                stroke={nodeStroke}
                                strokeWidth={2}
                                className="cursor-pointer transition-all"
                                onMouseEnter={() => setHovered(p)}
                                onMouseLeave={() => setHovered(null)}
                                onClick={() => setPinned((prev) => (prev?.step === p.step ? null : p))}
                            />
                        </g>
                    );
                })}
            </svg>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
                        {t('chart.est_ability')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-4 rounded-sm bg-indigo-600/20 dark:bg-indigo-400/25" />
                        {t('chart.se_band')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                        {t('chart.diff_correct')}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                        {t('chart.diff_incorrect')}
                    </span>
                </div>

                {activePoint && (
                    <div className="rounded-lg bg-slate-900 dark:bg-slate-800 px-3 py-1 text-white font-mono text-[11px] shadow-sm">
                        {activePoint.step === 0 ? t('chart.initial_prior') : `Q${activePoint.step}`} · θ=
                        {Number(activePoint.theta).toFixed(2)} · SE={Number(activePoint.se).toFixed(2)}
                        {activePoint.difficulty !== null && activePoint.difficulty !== undefined
                            ? ` · b=${Number(activePoint.difficulty).toFixed(2)} (${activePoint.is_correct ? '✓' : '✕'})`
                            : ''}
                    </div>
                )}
            </div>
        </div>
    );
}
