import { usePreferences } from '../Contexts/PreferencesContext';

export default function IccCurvePreview({
    difficulty = 0,
    discrimination = 1.2,
    guessing = 0.25,
    mode = 'irt_3pl',
}) {
    const { isDark, t } = usePreferences();

    const a = Math.max(0.1, Number(discrimination) || 1.2);
    const b = Number(difficulty) || 0;
    const c = mode === 'irt_2pl' ? 0 : Math.min(0.45, Math.max(0, Number(guessing) || 0));

    const width = 420;
    const height = 180;
    const pad = { top: 16, right: 16, bottom: 26, left: 36 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const prob = (theta) => {
        const exp = Math.max(-20, Math.min(20, -a * (theta - b)));
        return c + (1 - c) / (1 + Math.exp(exp));
    };

    const info = (theta) => {
        const p = prob(theta);
        const q = 1 - p;
        if (p <= 1e-6 || q <= 1e-6 || 1 - c <= 1e-6) return 0;
        return (a * a * Math.pow(p - c, 2) * q) / (Math.pow(1 - c, 2) * p);
    };

    const steps = [];
    for (let tStep = -3; tStep <= 3.001; tStep += 0.15) {
        steps.push(Number(tStep.toFixed(2)));
    }

    const xFor = (thetaVal) => pad.left + ((thetaVal + 3) / 6) * plotW;
    const yForProb = (p) => pad.top + (1 - p) * plotH;
    const maxInfo = Math.max(1.2, ...steps.map(info));
    const yForInfo = (val) => pad.top + (1 - val / maxInfo) * plotH;

    const iccPoints = steps.map((thetaVal) => `${xFor(thetaVal)},${yForProb(prob(thetaVal))}`).join(' ');
    const infoPoints = steps.map((thetaVal) => `${xFor(thetaVal)},${yForInfo(info(thetaVal))}`).join(' ');

    const gridStroke = isDark ? '#334155' : '#e2e8f0';

    return (
        <div
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-3"
            dir="ltr"
        >
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                <span>{t('chart.icc_title')}</span>
                <span className="font-mono text-indigo-700 dark:text-indigo-300">
                    b={b.toFixed(2)} · a={a.toFixed(2)} · c={c.toFixed(2)}
                </span>
            </div>
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
                {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
                    <g key={tick}>
                        <line
                            x1={pad.left}
                            x2={width - pad.right}
                            y1={yForProb(tick)}
                            y2={yForProb(tick)}
                            stroke={gridStroke}
                            strokeWidth={1}
                        />
                        <text
                            x={pad.left - 6}
                            y={yForProb(tick) + 3}
                            textAnchor="end"
                            className="fill-slate-400 text-[9px] font-mono"
                        >
                            {tick.toFixed(2)}
                        </text>
                    </g>
                ))}

                <line
                    x1={xFor(Math.max(-3, Math.min(3, b)))}
                    x2={xFor(Math.max(-3, Math.min(3, b)))}
                    y1={pad.top}
                    y2={height - pad.bottom}
                    stroke="#94a3b8"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                />

                <polyline
                    fill="none"
                    stroke="#10b981"
                    strokeWidth={1.75}
                    strokeDasharray="4 3"
                    points={infoPoints}
                />

                <polyline
                    fill="none"
                    stroke={isDark ? '#818cf8' : '#4f46e5'}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    points={iccPoints}
                />

                {[-3, -2, -1, 0, 1, 2, 3].map((thetaVal) => (
                    <text
                        key={thetaVal}
                        x={xFor(thetaVal)}
                        y={height - 8}
                        textAnchor="middle"
                        className="fill-slate-400 text-[9px] font-mono"
                    >
                        {thetaVal > 0 ? `+${thetaVal}` : thetaVal}
                    </text>
                ))}
            </svg>
            <div className="flex items-center gap-4 text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                <span className="inline-flex items-center gap-1">
                    <span className="h-0.5 w-3 bg-indigo-600 dark:bg-indigo-400 inline-block" />{' '}
                    {t('chart.p_correct')}
                </span>
                <span className="inline-flex items-center gap-1">
                    <span className="h-0.5 w-3 bg-emerald-500 inline-block" /> {t('chart.fisher_info')}
                </span>
            </div>
        </div>
    );
}
