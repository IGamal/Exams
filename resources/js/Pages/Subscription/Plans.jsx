import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowRight,
    Check,
    CheckCircle2,
    CreditCard,
    Crown,
    GraduationCap,
    Minus,
    Receipt,
    ShieldCheck,
    Sparkles,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

const AUDIENCE_FILTERS = ['all', 'student', 'teacher'];

function formatPrice(amount, currency = 'USD', locale = 'en', freeLabel = 'Free') {
    const val = Number(amount ?? 0);
    if (!Number.isFinite(val) || val <= 0) {
        return freeLabel;
    }
    const clean = Number.isInteger(val) ? String(val) : val.toFixed(2);
    return locale === 'ar' ? `${clean} ${currency}` : `${currency} ${clean}`;
}

export default function SubscriptionPlans({
    tiers = [],
    features = [],
    categories = [],
    current = null,
    usage = null,
    paymentHistory = [],
    paymob = {},
    isAdminAccount = false,
}) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();
    const { auth } = usePage().props;
    const user = auth?.user;

    const [billingCycle, setBillingCycle] = useState('monthly');
    const [audienceFilter, setAudienceFilter] = useState('all');
    const [confirmTier, setConfirmTier] = useState(null);
    const [cancelling, setCancelling] = useState(false);

    const subForm = useForm({
        tier_id: '',
        billing_cycle: 'monthly',
    });

    useEffect(() => {
        if (!confirmTier) return undefined;
        const onEsc = (e) => {
            if (e.key === 'Escape') {
                setConfirmTier(null);
            }
        };
        window.addEventListener('keydown', onEsc);
        return () => window.removeEventListener('keydown', onEsc);
    }, [confirmTier]);

    const visibleTiers = useMemo(() => {
        if (audienceFilter === 'all') {
            return tiers;
        }
        return tiers.filter(
            (tier) => tier.audience === 'all' || tier.audience === audienceFilter
        );
    }, [tiers, audienceFilter]);

    const featuresByCategory = useMemo(() => {
        const map = new Map();
        for (const cat of categories) {
            map.set(cat, []);
        }
        for (const feat of features) {
            const list = map.get(feat.category) ?? [];
            list.push(feat);
            map.set(feat.category, list);
        }
        return Array.from(map.entries()).filter(([, list]) => list.length > 0);
    }, [features, categories]);

    const currentTierId = current?.tier?.id ?? null;
    const isCurrentlyPro = Boolean(current?.is_pro);

    const canUserPickTier = (tier) => {
        if (!user) return false;
        if (isAdminAccount) return true;
        if (tier.audience === 'teacher' && !user.is_instructor) return false;
        if (tier.audience === 'student' && user.is_instructor) return false;
        return true;
    };

    const getIneligibleReason = (tier) => {
        if (!user || isAdminAccount) return '';
        if (tier.audience === 'teacher' && !user.is_instructor) {
            return t('subscription.teacher_only_hint');
        }
        if (tier.audience === 'student' && user.is_instructor) {
            return t('subscription.student_only_hint');
        }
        return '';
    };

    const openSubscribeModal = (tier) => {
        subForm.clearErrors();
        subForm.setData({
            tier_id: tier.id,
            billing_cycle: billingCycle,
        });
        setConfirmTier(tier);
    };

    const submitSubscribe = (e) => {
        e.preventDefault();
        subForm.post('/subscription/subscribe', {
            preserveScroll: true,
            onSuccess: () => {
                setConfirmTier(null);
            },
        });
    };

    const handleCancelToFree = async () => {
        if (cancelling) return;
        const ok = await confirm({
            title: t('confirm.action_title'),
            message: t('subscription.cancel_confirm'),
            confirmText: t('subscription.cancel_btn'),
            tone: 'warning',
        });
        if (ok) {
            setCancelling(true);
            router.post(
                '/subscription/cancel',
                {},
                {
                    preserveScroll: true,
                    onFinish: () => setCancelling(false),
                }
            );
        }
    };

    const currentTierName = current?.tier
        ? locale === 'ar'
            ? current.tier.name_ar || current.tier.name_en
            : current.tier.name_en || current.tier.name_ar
        : t('account.plan_free_default');

    return (
        <AppLayout>
            <Head title={t('subscription.page_title')} />

            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
                {/* Hero / Page Header */}
                <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-indigo-50/80 via-white to-amber-50/60 dark:from-indigo-950/35 dark:via-slate-900 dark:to-amber-950/20 p-6 sm:p-8 shadow-sm space-y-6">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                        <div className="space-y-2.5 max-w-2xl">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 dark:bg-amber-950/60 px-3 py-1 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                                <Crown className="h-3.5 w-3.5 text-amber-500" />
                                {t('subscription.page_title')}
                            </span>
                            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                                {t('subscription.heading')}
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                {t('subscription.sub')}
                            </p>
                        </div>

                        {/* Monthly / Yearly Billing Toggle + Audience Filter */}
                        <div className="flex flex-col sm:items-end gap-3 shrink-0">
                            <div className="inline-flex items-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 shadow-xs">
                                <button
                                    type="button"
                                    onClick={() => setBillingCycle('monthly')}
                                    className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                                        billingCycle === 'monthly'
                                            ? 'bg-indigo-600 text-white shadow-xs'
                                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    {t('subscription.billing_monthly')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setBillingCycle('yearly')}
                                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
                                        billingCycle === 'yearly'
                                            ? 'bg-indigo-600 text-white shadow-xs'
                                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    <span>{t('subscription.billing_yearly')}</span>
                                    <span
                                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                                            billingCycle === 'yearly'
                                                ? 'bg-emerald-400/25 text-white'
                                                : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                                        }`}
                                    >
                                        {t('subscription.yearly_save_badge')}
                                    </span>
                                </button>
                            </div>

                            <div className="inline-flex flex-wrap items-center gap-1.5">
                                {AUDIENCE_FILTERS.map((aud) => (
                                    <button
                                        key={aud}
                                        type="button"
                                        onClick={() => setAudienceFilter(aud)}
                                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                                            audienceFilter === aud
                                                ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                                                : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                        }`}
                                    >
                                        {t(`subscription.audience_${aud}`)}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Signed-in User Current Plan & Usage Summary */}
                    {user && current && (
                        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-3 min-w-0">
                                <span
                                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-white shrink-0 shadow-xs"
                                    style={{ backgroundColor: current.tier?.badge_color || '#4f46e5' }}
                                >
                                    <Crown className="h-5 w-5" />
                                </span>
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                            {t('account.plan_current_badge')}:
                                        </span>
                                        <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                            {currentTierName}
                                        </span>
                                        <span
                                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                                isCurrentlyPro
                                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                            }`}
                                        >
                                            {isCurrentlyPro ? t('account.plan_pro_badge') : t('account.plan_free_badge')}
                                        </span>
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                        {isAdminAccount
                                            ? t('subscription.admin_unlimited_note')
                                            : current.tier?.expires_at
                                              ? t('account.plan_expires', {
                                                    date: new Date(current.tier.expires_at).toLocaleDateString(
                                                        locale === 'ar' ? 'ar-EG' : 'en-US'
                                                    ),
                                                })
                                              : t('account.plan_no_expiry')}
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                                {usage && (
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                        <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200">
                                            <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                            <span>{t('account.plan_ai_used')}:</span>
                                            <strong className="font-mono" dir="ltr">
                                                {usage.ai_month_used ?? 0} /{' '}
                                                {usage.ai_monthly_limit ?? t('account.plan_unlimited')}
                                            </strong>
                                        </span>
                                        <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200">
                                            <GraduationCap className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                            <span>{t('account.plan_practice_used')}:</span>
                                            <strong className="font-mono" dir="ltr">
                                                {usage.practice_30d_used ?? 0} /{' '}
                                                {usage.unlimited_practice || !usage.practice_limit
                                                    ? t('account.plan_unlimited')
                                                    : usage.practice_limit}
                                            </strong>
                                        </span>
                                    </div>
                                )}

                                {!isAdminAccount && isCurrentlyPro && (
                                    <button
                                        type="button"
                                        disabled={cancelling}
                                        onClick={handleCancelToFree}
                                        className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50 cursor-pointer"
                                    >
                                        {t('subscription.cancel_btn')}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </section>

                {/* Tier Pricing Cards */}
                <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
                    {visibleTiers.map((tier) => {
                        const isCurrent = currentTierId !== null && currentTierId === tier.id;
                        const tierName =
                            locale === 'ar' ? tier.name_ar || tier.name_en : tier.name_en || tier.name_ar;
                        const tierDesc =
                            locale === 'ar'
                                ? tier.description_ar || tier.description_en
                                : tier.description_en || tier.description_ar;
                        const activePrice = billingCycle === 'yearly' ? tier.price_yearly : tier.price_monthly;
                        const eligible = canUserPickTier(tier);
                        const ineligibleMsg = getIneligibleReason(tier);

                        const highlightedFeatures = features
                            .filter((feat) => tier.features?.[feat.key]?.enabled)
                            .sort((a, b) => Number(b.is_pro_only) - Number(a.is_pro_only))
                            .slice(0, 7);

                        return (
                            <article
                                key={tier.id}
                                className={`relative rounded-2xl border p-6 flex flex-col justify-between gap-5 transition-shadow ${
                                    isCurrent
                                        ? 'border-indigo-500 bg-white dark:bg-slate-900 ring-2 ring-indigo-500/25 shadow-md'
                                        : tier.is_featured
                                          ? 'border-amber-400/80 dark:border-amber-600/80 bg-white dark:bg-slate-900 shadow-md'
                                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm'
                                }`}
                            >
                                <div className="space-y-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span
                                                className="inline-block h-3 w-3 rounded-full shrink-0"
                                                style={{ backgroundColor: tier.badge_color || '#4f46e5' }}
                                            />
                                            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                                                {tierName}
                                            </h2>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1 justify-end shrink-0">
                                            {isCurrent && (
                                                <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                                                    {t('account.plan_current_badge')}
                                                </span>
                                            )}
                                            {!isCurrent && tier.is_featured && (
                                                <span className="rounded-full bg-amber-100 dark:bg-amber-950/70 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                                    {t('subscription.recommended_badge')}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between gap-2">
                                        <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                            {t(`subscription.audience_badge_${tier.audience}`)}
                                        </span>
                                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                            {t('account.plan_features_count', {
                                                count: tier.enabled_features_count ?? 0,
                                            })}
                                        </span>
                                    </div>

                                    <div className="pt-1">
                                        <div className="flex items-baseline gap-1.5">
                                            <span
                                                className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white"
                                                dir="ltr"
                                            >
                                                {formatPrice(
                                                    activePrice,
                                                    tier.currency,
                                                    locale,
                                                    t('subscription.free_price')
                                                )}
                                            </span>
                                            {activePrice > 0 && (
                                                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                                    {billingCycle === 'yearly'
                                                        ? t('account.plan_per_year')
                                                        : t('account.plan_per_month')}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {tierDesc && (
                                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                            {tierDesc}
                                        </p>
                                    )}

                                    <ul className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                        {highlightedFeatures.map((feat) => {
                                            const featName =
                                                locale === 'ar'
                                                    ? feat.name_ar || feat.name_en
                                                    : feat.name_en || feat.name_ar;
                                            const limitVal = tier.features?.[feat.key]?.limit_value;
                                            return (
                                                <li
                                                    key={feat.key}
                                                    className="flex items-start justify-between gap-2 text-xs text-slate-700 dark:text-slate-200"
                                                >
                                                    <span className="flex items-start gap-2 min-w-0">
                                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                                                        <span className="leading-snug">{featName}</span>
                                                    </span>
                                                    {feat.value_type === 'limit' && (
                                                        <span
                                                            className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200 shrink-0"
                                                            dir="ltr"
                                                        >
                                                            {limitVal !== null && limitVal !== undefined
                                                                ? limitVal
                                                                : t('account.plan_unlimited')}
                                                        </span>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </div>

                                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                                    {!user ? (
                                        <Link
                                            href="/login"
                                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 transition-colors"
                                        >
                                            <span>{t('subscription.login_to_subscribe')}</span>
                                            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                                        </Link>
                                    ) : isAdminAccount ? (
                                        <div className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                                            <ShieldCheck className="h-3.5 w-3.5" />
                                            <span>{t('account.plan_current_badge')}</span>
                                        </div>
                                    ) : isCurrent ? (
                                        <button
                                            type="button"
                                            disabled
                                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50 dark:bg-indigo-950/40 px-4 py-2.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 cursor-default"
                                        >
                                            <Check className="h-3.5 w-3.5" />
                                            <span>{t('subscription.active_plan_btn')}</span>
                                        </button>
                                    ) : !eligible ? (
                                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 px-3 py-2 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                            {ineligibleMsg}
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => openSubscribeModal(tier)}
                                            className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-95 cursor-pointer ${
                                                tier.is_pro
                                                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600'
                                                    : 'bg-slate-800 dark:bg-slate-700'
                                            }`}
                                        >
                                            {tier.is_pro && <Crown className="h-3.5 w-3.5 text-amber-300" />}
                                            <span>
                                                {currentTierId
                                                    ? t('subscription.switch_plan_btn')
                                                    : t('subscription.subscribe_btn')}
                                            </span>
                                        </button>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </section>

                {/* Complete Feature Matrix */}
                {featuresByCategory.length > 0 && visibleTiers.length > 0 && (
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                        <div className="p-6 border-b border-slate-100 dark:border-slate-800">
                            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                                {t('subscription.matrix_heading')}
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {t('subscription.matrix_sub')}
                            </p>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-start border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60">
                                        <th className="py-3.5 px-5 text-start font-bold text-slate-700 dark:text-slate-200 min-w-[220px]">
                                            {t('subscription.matrix_feature_col')}
                                        </th>
                                        {visibleTiers.map((tier) => (
                                            <th
                                                key={tier.id}
                                                className="py-3.5 px-4 text-center font-bold text-slate-900 dark:text-white min-w-[130px]"
                                            >
                                                <div className="flex items-center justify-center gap-1.5">
                                                    <span
                                                        className="h-2.5 w-2.5 rounded-full shrink-0"
                                                        style={{ backgroundColor: tier.badge_color || '#4f46e5' }}
                                                    />
                                                    <span>
                                                        {locale === 'ar'
                                                            ? tier.name_ar || tier.name_en
                                                            : tier.name_en || tier.name_ar}
                                                    </span>
                                                </div>
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {featuresByCategory.map(([catKey, catFeatures]) => (
                                        <FeatureCategoryRows
                                            key={catKey}
                                            categoryKey={catKey}
                                            features={catFeatures}
                                            tiers={visibleTiers}
                                            locale={locale}
                                            t={t}
                                        />
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                {/* Paymob Payment & Receipt History */}
                {user && paymentHistory.length > 0 && (
                    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                    <Receipt className="h-5 w-5" />
                                </span>
                                <div>
                                    <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                                        {t('subscription.payments_heading')}
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {t('subscription.payments_sub')}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-start border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        <th className="py-3 px-4 text-start">{t('subscription.col_order')}</th>
                                        <th className="py-3 px-4 text-start">{t('subscription.col_plan')}</th>
                                        <th className="py-3 px-4 text-start">{t('subscription.col_amount')}</th>
                                        <th className="py-3 px-4 text-start">{t('subscription.col_status')}</th>
                                        <th className="py-3 px-4 text-start">{t('subscription.col_txn')}</th>
                                        <th className="py-3 px-4 text-end">{t('subscription.col_date')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {paymentHistory.map((p) => {
                                        const tierLabel = p.tier
                                            ? locale === 'ar'
                                                ? p.tier.name_ar || p.tier.name_en
                                                : p.tier.name_en || p.tier.name_ar
                                            : '—';
                                        const statusStyle =
                                            p.status === 'paid'
                                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                                : p.status === 'pending'
                                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                                  : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300';
                                        return (
                                            <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/20">
                                                <td className="py-3 px-4 font-mono font-semibold text-slate-800 dark:text-slate-200" dir="ltr">
                                                    {p.merchant_order_id}
                                                </td>
                                                <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-200">
                                                    <span>{tierLabel}</span>{' '}
                                                    <span className="text-[10px] text-slate-400">
                                                        ({t(`subscription.billing_${p.billing_cycle}`)})
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                                                    {formatPrice(p.amount, p.currency, locale, t('subscription.free_price'))}
                                                </td>
                                                <td className="py-3 px-4">
                                                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${statusStyle}`}>
                                                        {t(`subscription.status_${p.status}`) || p.status}
                                                    </span>
                                                    {p.failure_reason && p.status === 'failed' && (
                                                        <div className="text-[10px] text-rose-500 mt-0.5 max-w-[180px] truncate">
                                                            {p.failure_reason}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3 px-4 font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                                                    {p.paymob_transaction_id || '—'}
                                                </td>
                                                <td className="py-3 px-4 text-end text-slate-500 dark:text-slate-400" dir="ltr">
                                                    {(p.paid_at || p.created_at)
                                                        ? new Date(p.paid_at || p.created_at).toLocaleDateString(
                                                              locale === 'ar' ? 'ar-EG' : 'en-US'
                                                          )
                                                        : '—'}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}
            </div>

            {/* Checkout / Plan Confirmation Modal */}
            {confirmTier && (() => {
                const isFreeConfirmTier =
                    Boolean(confirmTier.is_default) ||
                    (Number(confirmTier.price_monthly) <= 0 && Number(confirmTier.price_yearly) <= 0);
                const selectedPrice =
                    subForm.data.billing_cycle === 'yearly'
                        ? confirmTier.price_yearly
                        : confirmTier.price_monthly;
                const paymobChargeAmount =
                    subForm.data.billing_cycle === 'yearly'
                        ? confirmTier.paymob_yearly_amount ?? confirmTier.price_yearly
                        : confirmTier.paymob_monthly_amount ?? confirmTier.price_monthly;
                const paymobCurrency = confirmTier.paymob_currency || paymob.currency || confirmTier.currency;
                const showConvertedCharge =
                    !isFreeConfirmTier &&
                    paymobCurrency &&
                    String(paymobCurrency).toUpperCase() !== String(confirmTier.currency).toUpperCase();

                return (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={t('subscription.modal_title')}
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setConfirmTier(null);
                    }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
                >
                    <form
                        onSubmit={submitSubscribe}
                        className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                                    <Crown className="h-4 w-4 text-amber-500" />
                                    {t('subscription.modal_title')}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t('subscription.modal_sub')}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setConfirmTier(null)}
                                aria-label={t('teacher.close_form')}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                                    {locale === 'ar'
                                        ? confirmTier.name_ar || confirmTier.name_en
                                        : confirmTier.name_en || confirmTier.name_ar}
                                </span>
                                <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                                    {t('account.plan_features_count', {
                                        count: confirmTier.enabled_features_count ?? 0,
                                    })}
                                </span>
                            </div>

                            {!isFreeConfirmTier && (
                                    <div>
                                        <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                                            {t('subscription.modal_cycle_label')}
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {['monthly', 'yearly'].map((cycle) => {
                                                const active = subForm.data.billing_cycle === cycle;
                                                const priceVal =
                                                    cycle === 'yearly'
                                                        ? confirmTier.price_yearly
                                                        : confirmTier.price_monthly;
                                                return (
                                                    <button
                                                        key={cycle}
                                                        type="button"
                                                        onClick={() => subForm.setData('billing_cycle', cycle)}
                                                        className={`rounded-xl border px-3 py-2 text-start transition-colors cursor-pointer ${
                                                            active
                                                                ? 'border-indigo-600 bg-white dark:bg-slate-900 ring-2 ring-indigo-600/20'
                                                                : 'border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-800/50'
                                                        }`}
                                                    >
                                                        <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                                                            {t(`subscription.billing_${cycle}`)}
                                                        </div>
                                                        <div
                                                            className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300 mt-0.5"
                                                            dir="ltr"
                                                        >
                                                            {formatPrice(
                                                                priceVal,
                                                                confirmTier.currency,
                                                                locale,
                                                                t('subscription.free_price')
                                                            )}
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                            <div className="pt-2 border-t border-indigo-200/70 dark:border-indigo-800/50 space-y-1.5 text-xs">
                                <div className="flex items-center justify-between">
                                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                                        {t('subscription.modal_total_label')}
                                    </span>
                                    <span className="text-sm font-extrabold text-slate-900 dark:text-white" dir="ltr">
                                        {formatPrice(
                                            selectedPrice,
                                            confirmTier.currency,
                                            locale,
                                            t('subscription.free_price')
                                        )}
                                    </span>
                                </div>
                                {showConvertedCharge && (
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                                            {t('subscription.paymob_charge_label')}
                                        </span>
                                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300" dir="ltr">
                                            ≈ {formatPrice(paymobChargeAmount, paymobCurrency, locale)}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {!isFreeConfirmTier && (
                            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                                <span className="inline-flex items-center gap-1.5 font-bold">
                                    <CreditCard className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    {t('subscription.paymob_badge')}
                                </span>
                                {paymob.configured && (
                                    <span className="font-mono text-[10px] uppercase opacity-80" dir="ltr">
                                        {paymob.mode}
                                    </span>
                                )}
                            </div>
                        )}

                        {!isFreeConfirmTier && !paymob.configured && (
                            <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/35 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
                                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                                <span>{t('subscription.paymob_unconfigured_hint')}</span>
                            </div>
                        )}

                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                            {isFreeConfirmTier
                                ? t('subscription.modal_instant_note')
                                : t('subscription.paymob_redirect_note')}
                        </p>

                        {subForm.errors.tier_id && (
                            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                                {subForm.errors.tier_id}
                            </p>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setConfirmTier(null)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                                {t('teacher.cancel')}
                            </button>
                            <button
                                type="submit"
                                disabled={subForm.processing || (!isFreeConfirmTier && !paymob.configured)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                            >
                                {isFreeConfirmTier ? (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                ) : (
                                    <CreditCard className="h-3.5 w-3.5" />
                                )}
                                <span>
                                    {isFreeConfirmTier
                                        ? t('subscription.modal_confirm_btn')
                                        : t('subscription.paymob_checkout_btn')}
                                </span>
                            </button>
                        </div>
                    </form>
                </div>
                );
            })()}
        </AppLayout>
    );
}

function FeatureCategoryRows({ categoryKey, features, tiers, locale, t }) {
    return (
        <>
            <tr className="bg-slate-50/60 dark:bg-slate-800/30">
                <td
                    colSpan={tiers.length + 1}
                    className="py-2 px-5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300"
                >
                    {t(`subscription.cat_${categoryKey}`)}
                </td>
            </tr>
            {features.map((feat) => {
                const featName =
                    locale === 'ar' ? feat.name_ar || feat.name_en : feat.name_en || feat.name_ar;
                return (
                    <tr key={feat.key} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/20">
                        <td className="py-3 px-5 text-slate-700 dark:text-slate-200">
                            <div className="flex items-center gap-2">
                                <span className="font-semibold">{featName}</span>
                                {feat.is_pro_only && (
                                    <span className="rounded bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 dark:text-amber-300 shrink-0">
                                        PRO
                                    </span>
                                )}
                            </div>
                        </td>
                        {tiers.map((tier) => {
                            const entry = tier.features?.[feat.key];
                            const enabled = Boolean(entry?.enabled);
                            const limitVal = entry?.limit_value;
                            return (
                                <td key={tier.id} className="py-3 px-4 text-center">
                                    {!enabled ? (
                                        <Minus className="h-4 w-4 text-slate-300 dark:text-slate-600 mx-auto" />
                                    ) : feat.value_type === 'limit' ? (
                                        <span
                                            className="inline-flex rounded-md bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
                                            dir="ltr"
                                        >
                                            {limitVal !== null && limitVal !== undefined
                                                ? limitVal
                                                : t('account.plan_unlimited')}
                                        </span>
                                    ) : (
                                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mx-auto" />
                                    )}
                                </td>
                            );
                        })}
                    </tr>
                );
            })}
        </>
    );
}
