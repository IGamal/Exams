import { usePage } from '@inertiajs/react';
import { Bell, Camera, Crown, KeyRound, ShieldAlert, Ticket } from 'lucide-react';
import { usePreferences } from '../../Contexts/PreferencesContext';
import ProFeatureGate from '../ProFeatureGate';

export default function ExamIntegritySettingsFields({ data, setData, errors = {} }) {
    const { t } = usePreferences();
    const { auth } = usePage().props;
    const features = auth?.user?.subscription?.features ?? {};
    const canEnhancedProctor =
        features.proctoring_lockdown !== false && features.enhanced_proctoring !== false;
    const canVouchers = features.paid_exam_vouchers !== false;

    const compactInputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none';

    return (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-4 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <ShieldAlert className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>{t('proctor.settings_heading')}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={Boolean(data.shuffle_options)}
                        onChange={(e) => setData('shuffle_options', e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>{t('proctor.shuffle_options')}</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={Boolean(data.proctoring_enabled)}
                        onChange={(e) => setData('proctoring_enabled', e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>{t('proctor.enable_monitoring')}</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={Boolean(data.require_fullscreen)}
                        disabled={!data.proctoring_enabled}
                        onChange={(e) => setData('require_fullscreen', e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 disabled:opacity-40"
                    />
                    <span>{t('proctor.require_fullscreen')}</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={Boolean(data.hide_results_until_close)}
                        onChange={(e) => setData('hide_results_until_close', e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>{t('results_lock.setting_label')}</span>
                </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        {t('proctor.max_violations')}
                    </label>
                    <input
                        type="number"
                        min={1}
                        max={25}
                        disabled={!data.proctoring_enabled}
                        value={data.max_violations ?? ''}
                        onChange={(e) => setData('max_violations', e.target.value)}
                        placeholder={t('proctor.max_violations_placeholder')}
                        className={`${compactInputClass} disabled:opacity-45`}
                    />
                    {errors.max_violations && (
                        <p className="text-[11px] text-rose-500 mt-1">{errors.max_violations}</p>
                    )}
                </div>

                <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 flex items-center gap-1">
                        <KeyRound className="h-3 w-3 text-amber-500" />
                        <span>{t('pin.setting_label')}</span>
                    </label>
                    <input
                        type="text"
                        dir="ltr"
                        maxLength={32}
                        value={data.access_pin ?? ''}
                        onChange={(e) => setData('access_pin', e.target.value)}
                        placeholder={t('pin.setting_placeholder')}
                        className={`${compactInputClass} font-mono`}
                    />
                    {errors.access_pin && (
                        <p className="text-[11px] text-rose-500 mt-1">{errors.access_pin}</p>
                    )}
                </div>
            </div>

            {/* Pro Integrity, Webcam Proctoring & Access Control */}
            <div className="border-t border-slate-200 dark:border-slate-700/80 pt-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        <Crown className="h-3.5 w-3.5" />
                        {t('pro.exam_settings_heading')}
                    </span>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={data.auto_reminders_enabled !== false}
                            onChange={(e) => setData('auto_reminders_enabled', e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                        />
                        <Bell className="h-3.5 w-3.5 text-slate-400" />
                        <span>{t('pro.auto_reminders_label')}</span>
                    </label>
                </div>

                <ProFeatureGate
                    compact
                    allowed={canEnhancedProctor && canVouchers}
                    title={t('pro.exam_settings_heading')}
                    description={t('pro.locked_integrity_pro')}
                    planLabel="Teacher Pro"
                >
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                    <div className="sm:col-span-1">
                        <label
                            className={`inline-flex items-center gap-2 text-xs font-medium cursor-pointer ${
                                canEnhancedProctor
                                    ? 'text-slate-700 dark:text-slate-200'
                                    : 'text-slate-400 dark:text-slate-500'
                            }`}
                        >
                            <input
                                type="checkbox"
                                checked={Boolean(data.require_webcam)}
                                disabled={!canEnhancedProctor}
                                onChange={(e) => {
                                    const checked = e.target.checked;
                                    setData('require_webcam', checked);
                                    if (checked && !data.proctoring_enabled) {
                                        setData('proctoring_enabled', true);
                                    }
                                }}
                                className="rounded border-slate-300 text-indigo-600 disabled:opacity-40"
                            />
                            <Camera className="h-3.5 w-3.5 text-indigo-500" />
                            <span>{t('pro.require_webcam')}</span>
                            {!canEnhancedProctor && (
                                <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                    PRO
                                </span>
                            )}
                        </label>
                    </div>

                    <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {t('pro.webcam_interval')}
                        </label>
                        <select
                            disabled={!canEnhancedProctor || !data.require_webcam}
                            value={data.webcam_interval_seconds ?? 60}
                            onChange={(e) => setData('webcam_interval_seconds', Number(e.target.value))}
                            className={`${compactInputClass} disabled:opacity-45`}
                        >
                            <option value={15}>15s</option>
                            <option value={30}>30s</option>
                            <option value={60}>60s</option>
                            <option value={120}>120s</option>
                        </select>
                    </div>

                    <div className="sm:col-span-2 lg:col-span-2 flex flex-wrap items-center gap-3">
                        <label
                            className={`inline-flex items-center gap-2 text-xs font-medium cursor-pointer ${
                                canVouchers
                                    ? 'text-slate-700 dark:text-slate-200'
                                    : 'text-slate-400 dark:text-slate-500'
                            }`}
                        >
                            <input
                                type="checkbox"
                                checked={Boolean(data.requires_voucher)}
                                disabled={!canVouchers}
                                onChange={(e) => setData('requires_voucher', e.target.checked)}
                                className="rounded border-slate-300 text-indigo-600 disabled:opacity-40"
                            />
                            <Ticket className="h-3.5 w-3.5 text-emerald-500" />
                            <span>{t('pro.requires_voucher')}</span>
                            {!canVouchers && (
                                <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                    PRO
                                </span>
                            )}
                        </label>

                        {Boolean(data.requires_voucher) && canVouchers && (
                            <div className="flex items-center gap-2 flex-1 min-w-[190px]">
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    dir="ltr"
                                    value={data.access_price ?? ''}
                                    onChange={(e) => setData('access_price', e.target.value)}
                                    placeholder={t('pro.access_price_placeholder')}
                                    className={`${compactInputClass} font-mono`}
                                />
                                <select
                                    dir="ltr"
                                    value={data.access_currency ?? 'USD'}
                                    onChange={(e) => setData('access_currency', e.target.value)}
                                    className={`${compactInputClass} w-24 font-mono`}
                                >
                                    <option value="USD">USD</option>
                                    <option value="EGP">EGP</option>
                                    <option value="SAR">SAR</option>
                                    <option value="AED">AED</option>
                                    <option value="EUR">EUR</option>
                                </select>
                            </div>
                        )}
                    </div>
                </div>
                </ProFeatureGate>
            </div>
        </div>
    );
}
