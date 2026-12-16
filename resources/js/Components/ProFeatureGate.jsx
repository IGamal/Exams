import { Link } from '@inertiajs/react';
import { ArrowRight, Crown, Lock } from 'lucide-react';
import { usePreferences } from '../Contexts/PreferencesContext';

/**
 * Wraps a Pro-gated UI region. When `allowed` is true, renders children untouched.
 * When `allowed` is false, visually blurs the underlying UI (non-interactive via fieldset disabled)
 * and renders a frosted upgrade overlay directing the user to `/subscription`.
 */
export default function ProFeatureGate({
    allowed = true,
    title = '',
    description = '',
    planLabel = '',
    ctaHref = '/subscription',
    compact = false,
    className = '',
    children,
}) {
    const { t } = usePreferences();

    if (allowed) {
        return <>{children}</>;
    }

    return (
        <div
            className={`relative overflow-hidden rounded-2xl ${
                compact ? 'min-h-[74px]' : 'min-h-[190px]'
            } ${className}`}
        >
            <fieldset
                disabled
                aria-hidden="true"
                className="min-w-0 w-full border-0 p-0 m-0 blur-[4px] select-none pointer-events-none opacity-65"
            >
                {children}
            </fieldset>

            <div
                className={`absolute inset-0 z-10 flex items-center justify-center bg-white/45 dark:bg-slate-950/55 backdrop-blur-[2px] ${
                    compact ? 'p-2.5' : 'p-4 sm:p-6'
                }`}
            >
                {compact ? (
                    <div className="w-full rounded-xl border border-amber-300/80 dark:border-amber-700/70 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2.5 shadow-md flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/70 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-300 shrink-0">
                                <Crown className="h-3 w-3 text-amber-500" />
                                <span>{planLabel || 'PRO'}</span>
                            </span>
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                                {title || description || t('subscription.locked_overlay_desc')}
                            </span>
                        </div>
                        <Link
                            href={ctaHref}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs hover:opacity-95 shrink-0"
                        >
                            <Lock className="h-3 w-3" />
                            <span>{t('subscription.unlock_cta')}</span>
                        </Link>
                    </div>
                ) : (
                    <div className="w-full max-w-md rounded-2xl border border-amber-300/80 dark:border-amber-700/70 bg-white/95 dark:bg-slate-900/95 p-5 shadow-lg text-center space-y-2.5">
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 dark:bg-amber-950/70 px-3 py-1 text-[11px] font-extrabold text-amber-800 dark:text-amber-300">
                            <Crown className="h-3.5 w-3.5 text-amber-500" />
                            <span>{planLabel || t('subscription.pro_badge')}</span>
                        </div>

                        {title && (
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                                {title}
                            </h3>
                        )}

                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {description || t('subscription.locked_overlay_desc')}
                        </p>

                        <div className="pt-1">
                            <Link
                                href={ctaHref}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 transition-opacity"
                            >
                                <Lock className="h-3.5 w-3.5" />
                                <span>{t('subscription.unlock_cta')}</span>
                                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                            </Link>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
