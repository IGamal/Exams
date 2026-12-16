import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Award,
    Check,
    Copy,
    Crown,
    Globe,
    Key,
    Lock,
    Palette,
    Plus,
    Radio,
    Save,
    Send,
    ShieldCheck,
    Trash2,
    Upload,
    Webhook,
    X,
} from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';
import { copyTextToClipboard } from '../../utils/clipboard';
import ProFeatureGate from '../ProFeatureGate';

const INPUT_CLASS =
    'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

export default function ProAcademySuiteTab({ proSuite = {} }) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();
    const { auth, flash } = usePage().props;

    const subscription = auth?.user?.subscription ?? {};
    const features = subscription.features ?? {};
    const canBranding = features.custom_branding !== false;
    const canWebhooksApi = features.webhooks_api !== false;
    const tierInfo = subscription.tier;

    const branding = proSuite.branding ?? {};
    const webhooks = proSuite.webhooks ?? [];
    const supportedEvents = proSuite.supported_webhook_events ?? [
        'attempt.completed',
        'certificate.issued',
        'proctoring.violation_limit',
        'voucher.redeemed',
    ];
    const apiTokens = proSuite.api_tokens ?? [];
    const supportedAbilities = proSuite.supported_api_abilities ?? [
        'exams:read',
        'results:read',
        'groups:read',
        'vouchers:write',
    ];

    const [copiedValue, setCopiedValue] = useState(null);
    const [busyKey, setBusyKey] = useState(null);

    const copyText = async (val, key) => {
        const ok = await copyTextToClipboard(val);
        if (ok) {
            setCopiedValue(key);
            setTimeout(() => setCopiedValue(null), 2000);
        }
    };

    const brandingForm = useForm({
        academy_name: branding.academy_name ?? '',
        academy_tagline: branding.academy_tagline ?? '',
        brand_color: branding.brand_color || '#4f46e5',
        certificate_signer_name: branding.certificate_signer_name ?? '',
        certificate_signer_title: branding.certificate_signer_title ?? '',
        report_footer_note: branding.report_footer_note ?? '',
        show_platform_branding: branding.show_platform_branding !== false,
        logo: null,
        certificate_signature: null,
        remove_logo: false,
        remove_certificate_signature: false,
    });

    const webhookForm = useForm({
        name: '',
        url: '',
        events: ['attempt.completed', 'certificate.issued'],
    });

    const tokenForm = useForm({
        name: '',
        abilities: ['exams:read', 'results:read', 'groups:read', 'vouchers:write'],
        expires_days: 90,
    });

    const submitBranding = (e) => {
        e.preventDefault();
        brandingForm.post('/studio/pro/branding', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                brandingForm.setData((prev) => ({
                    ...prev,
                    logo: null,
                    certificate_signature: null,
                    remove_logo: false,
                    remove_certificate_signature: false,
                }));
            },
        });
    };

    const toggleWebhookEvent = (ev) => {
        const current = webhookForm.data.events ?? [];
        const exists = current.includes(ev);
        webhookForm.setData(
            'events',
            exists ? current.filter((item) => item !== ev) : [...current, ev]
        );
    };

    const submitWebhook = (e) => {
        e.preventDefault();
        webhookForm.post('/studio/pro/webhooks', {
            preserveScroll: true,
            onSuccess: () => webhookForm.reset('name', 'url'),
        });
    };

    const pingWebhook = (wh) => {
        setBusyKey(`ping-${wh.id}`);
        router.post(
            `/studio/pro/webhooks/${wh.id}/ping`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyKey(null),
            }
        );
    };

    const toggleWebhook = (wh) => {
        setBusyKey(`toggle-wh-${wh.id}`);
        router.patch(
            `/studio/pro/webhooks/${wh.id}/toggle`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyKey(null),
            }
        );
    };

    const deleteWebhook = async (wh) => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('pro.delete_webhook_confirm', { name: wh.name }),
            tone: 'danger',
        });
        if (!ok) {
            return;
        }
        setBusyKey(`del-wh-${wh.id}`);
        router.delete(`/studio/pro/webhooks/${wh.id}`, {
            preserveScroll: true,
            onFinish: () => setBusyKey(null),
        });
    };

    const toggleTokenAbility = (ability) => {
        const current = tokenForm.data.abilities ?? [];
        const exists = current.includes(ability);
        tokenForm.setData(
            'abilities',
            exists ? current.filter((item) => item !== ability) : [...current, ability]
        );
    };

    const submitToken = (e) => {
        e.preventDefault();
        tokenForm.post('/studio/pro/api-tokens', {
            preserveScroll: true,
            onSuccess: () => tokenForm.reset('name'),
        });
    };

    const revokeToken = async (tk) => {
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('pro.revoke_token_confirm', { name: tk.name }),
            tone: 'danger',
        });
        if (!ok) {
            return;
        }
        setBusyKey(`del-tk-${tk.id}`);
        router.delete(`/studio/pro/api-tokens/${tk.id}`, {
            preserveScroll: true,
            onFinish: () => setBusyKey(null),
        });
    };

    const tierLabel = tierInfo
        ? locale === 'ar'
            ? tierInfo.name_ar || tierInfo.name_en
            : tierInfo.name_en || tierInfo.name_ar
        : t('pro.free_plan_label');

    return (
        <div className="space-y-6">
            {/* SUBSCRIPTION STATUS BANNER */}
            <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/50 bg-gradient-to-r from-amber-50/80 via-white to-indigo-50/70 dark:from-amber-950/25 dark:via-slate-900 dark:to-indigo-950/25 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm shrink-0">
                        <Crown className="h-5 w-5" />
                    </span>
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                                {t('pro.suite_title')}
                            </h2>
                            <span
                                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                                style={{ backgroundColor: tierInfo?.badge_color || '#4f46e5' }}
                            >
                                {tierLabel}
                            </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            {t('pro.suite_sub')}
                        </p>
                    </div>
                </div>

                {!subscription.is_pro && (
                    <Link
                        href="/subscription"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95"
                    >
                        <Crown className="h-3.5 w-3.5" />
                        <span>{t('subscription.manage_plans_btn')}</span>
                    </Link>
                )}
            </div>

            {/* ONE-TIME SECRET BANNERS */}
            {flash?.new_api_token && (
                <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 p-4 space-y-2">
                    <div className="text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                        <Key className="h-4 w-4" />
                        {t('pro.new_token_notice')}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <code
                            dir="ltr"
                            className="flex-1 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 break-all"
                        >
                            {flash.new_api_token}
                        </code>
                        <button
                            type="button"
                            onClick={() => copyText(flash.new_api_token, 'new_api_token')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                            {copiedValue === 'new_api_token' ? (
                                <Check className="h-3.5 w-3.5" />
                            ) : (
                                <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedValue === 'new_api_token' ? t('teacher.copied') : t('pro.copy')}
                        </button>
                    </div>
                </div>
            )}

            {flash?.new_webhook_secret && (
                <div className="rounded-2xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 p-4 space-y-2">
                    <div className="text-xs font-bold text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4" />
                        {t('pro.new_webhook_secret_notice')}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <code
                            dir="ltr"
                            className="flex-1 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 break-all"
                        >
                            {flash.new_webhook_secret}
                        </code>
                        <button
                            type="button"
                            onClick={() => copyText(flash.new_webhook_secret, 'new_webhook_secret')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
                        >
                            {copiedValue === 'new_webhook_secret' ? (
                                <Check className="h-3.5 w-3.5" />
                            ) : (
                                <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiedValue === 'new_webhook_secret' ? t('teacher.copied') : t('pro.copy')}
                        </button>
                    </div>
                </div>
            )}

            {/* ============================================================
                SECTION 1: CUSTOM BRANDING & WHITE-LABEL CERTIFICATES
            ============================================================ */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div className="flex items-center gap-3">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                            <Palette className="h-5 w-5" />
                        </span>
                        <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                {t('pro.branding_title')}
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                    <Crown className="h-2.5 w-2.5" />
                                    Pro
                                </span>
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('pro.branding_sub')}
                            </p>
                        </div>
                    </div>
                </div>

                <ProFeatureGate
                    allowed={canBranding}
                    title={t('pro.branding_title')}
                    description={t('pro.locked_branding')}
                    planLabel="Teacher Pro"
                >
                    <div className="grid lg:grid-cols-3 gap-6">
                        <form onSubmit={submitBranding} className="lg:col-span-2 space-y-4">
                            <div className="grid sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('pro.academy_name')}
                                    </label>
                                    <input
                                        type="text"
                                        value={brandingForm.data.academy_name}
                                        onChange={(e) => brandingForm.setData('academy_name', e.target.value)}
                                        placeholder="e.g. Apex CS Academy"
                                        className={INPUT_CLASS}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('pro.brand_color')}
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="color"
                                            value={brandingForm.data.brand_color || '#4f46e5'}
                                            onChange={(e) => brandingForm.setData('brand_color', e.target.value)}
                                            className="h-9 w-12 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent"
                                        />
                                        <input
                                            type="text"
                                            dir="ltr"
                                            value={brandingForm.data.brand_color}
                                            onChange={(e) => brandingForm.setData('brand_color', e.target.value)}
                                            className={`${INPUT_CLASS} font-mono`}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('pro.academy_tagline')}
                                </label>
                                <input
                                    type="text"
                                    value={brandingForm.data.academy_tagline}
                                    onChange={(e) => brandingForm.setData('academy_tagline', e.target.value)}
                                    className={INPUT_CLASS}
                                />
                            </div>

                            <div className="grid sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('pro.signer_name')}
                                    </label>
                                    <input
                                        type="text"
                                        value={brandingForm.data.certificate_signer_name}
                                        onChange={(e) =>
                                            brandingForm.setData('certificate_signer_name', e.target.value)
                                        }
                                        className={INPUT_CLASS}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('pro.signer_title')}
                                    </label>
                                    <input
                                        type="text"
                                        value={brandingForm.data.certificate_signer_title}
                                        onChange={(e) =>
                                            brandingForm.setData('certificate_signer_title', e.target.value)
                                        }
                                        className={INPUT_CLASS}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('pro.report_footer')}
                                </label>
                                <input
                                    type="text"
                                    value={brandingForm.data.report_footer_note}
                                    onChange={(e) => brandingForm.setData('report_footer_note', e.target.value)}
                                    className={INPUT_CLASS}
                                />
                            </div>

                            <div className="grid sm:grid-cols-2 gap-4">
                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                        {t('pro.academy_logo')}
                                    </div>
                                    {branding.logo_url && !brandingForm.data.remove_logo && (
                                        <div className="flex items-center justify-between gap-2">
                                            <img
                                                src={branding.logo_url}
                                                alt="Logo"
                                                className="h-10 max-w-[140px] object-contain rounded"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => brandingForm.setData('remove_logo', true)}
                                                className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                                            >
                                                {t('pro.remove')}
                                            </button>
                                        </div>
                                    )}
                                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer">
                                        <Upload className="h-3.5 w-3.5" />
                                        <span>{t('pro.upload_image')}</span>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0] ?? null;
                                                brandingForm.setData('logo', file);
                                                if (file) brandingForm.setData('remove_logo', false);
                                            }}
                                        />
                                    </label>
                                    {brandingForm.data.logo && (
                                        <div className="text-[11px] text-emerald-600 truncate">
                                            {brandingForm.data.logo.name}
                                        </div>
                                    )}
                                </div>

                                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                        {t('pro.cert_signature')}
                                    </div>
                                    {branding.certificate_signature_url &&
                                        !brandingForm.data.remove_certificate_signature && (
                                            <div className="flex items-center justify-between gap-2">
                                                <img
                                                    src={branding.certificate_signature_url}
                                                    alt="Signature"
                                                    className="h-10 max-w-[140px] object-contain rounded"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        brandingForm.setData('remove_certificate_signature', true)
                                                    }
                                                    className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                                                >
                                                    {t('pro.remove')}
                                                </button>
                                            </div>
                                        )}
                                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer">
                                        <Upload className="h-3.5 w-3.5" />
                                        <span>{t('pro.upload_image')}</span>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0] ?? null;
                                                brandingForm.setData('certificate_signature', file);
                                                if (file) {
                                                    brandingForm.setData('remove_certificate_signature', false);
                                                }
                                            }}
                                        />
                                    </label>
                                    {brandingForm.data.certificate_signature && (
                                        <div className="text-[11px] text-emerald-600 truncate">
                                            {brandingForm.data.certificate_signature.name}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={Boolean(brandingForm.data.show_platform_branding)}
                                    onChange={(e) =>
                                        brandingForm.setData('show_platform_branding', e.target.checked)
                                    }
                                    className="rounded border-slate-300 text-indigo-600"
                                />
                                <span>{t('pro.show_platform_branding')}</span>
                            </label>

                            {Object.keys(brandingForm.errors).length > 0 && (
                                <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                                    {Object.values(brandingForm.errors).map((err, idx) => (
                                        <div key={idx}>{err}</div>
                                    ))}
                                </div>
                            )}

                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={brandingForm.processing}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                                >
                                    <Save className="h-3.5 w-3.5" />
                                    {t('teacher.save_changes')}
                                </button>
                            </div>
                        </form>

                        {/* LIVE WHITE-LABEL PREVIEW CARD */}
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex flex-col justify-between gap-4">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                {t('pro.live_preview')}
                            </div>
                            <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
                                <div
                                    className="absolute inset-x-0 top-0 h-1.5"
                                    style={{ backgroundColor: brandingForm.data.brand_color || '#4f46e5' }}
                                />
                                <div className="flex items-center gap-2.5 pt-1">
                                    {branding.logo_url && !brandingForm.data.remove_logo ? (
                                        <img
                                            src={branding.logo_url}
                                            alt=""
                                            className="h-9 w-9 object-contain rounded-lg border border-slate-100 dark:border-slate-800"
                                        />
                                    ) : (
                                        <span
                                            className="h-9 w-9 rounded-lg flex items-center justify-center text-white shrink-0"
                                            style={{ backgroundColor: brandingForm.data.brand_color || '#4f46e5' }}
                                        >
                                            <Award className="h-4 w-4" />
                                        </span>
                                    )}
                                    <div className="min-w-0">
                                        <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                            {brandingForm.data.academy_name || t('pro.academy_placeholder')}
                                        </div>
                                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                            {brandingForm.data.academy_tagline || t('cert.heading')}
                                        </div>
                                    </div>
                                </div>

                                <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-3 text-center space-y-1">
                                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                                        {t('cert.awarded_to')}
                                    </div>
                                    <div className="text-sm font-black text-slate-900 dark:text-white">
                                        {auth?.user?.name}
                                    </div>
                                </div>

                                <div className="border-t border-slate-100 dark:border-slate-800 pt-2 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                                    <div>
                                        <div className="font-bold text-slate-700 dark:text-slate-200">
                                            {brandingForm.data.certificate_signer_name || 'Lead Instructor'}
                                        </div>
                                        <div>
                                            {brandingForm.data.certificate_signer_title || 'Director'}
                                        </div>
                                    </div>
                                    <span className="font-mono" dir="ltr">
                                        CERT-XXXX
                                    </span>
                                </div>
                            </div>
                            {brandingForm.data.report_footer_note && (
                                <div className="text-[10px] text-center text-slate-400">
                                    {brandingForm.data.report_footer_note}
                                </div>
                            )}
                        </div>
                    </div>
                </ProFeatureGate>
            </section>

            {/* ============================================================
                SECTION 2: LMS WEBHOOKS & REST API TOKENS
            ============================================================ */}
            <div className="grid lg:grid-cols-2 gap-6">
                {/* WEBHOOKS */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
                    <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400">
                            <Webhook className="h-5 w-5" />
                        </span>
                        <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('pro.webhooks_title')}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('pro.webhooks_sub')}
                            </p>
                        </div>
                    </div>

                    <ProFeatureGate
                        allowed={canWebhooksApi}
                        title={t('pro.webhooks_title')}
                        description={t('pro.locked_api')}
                        planLabel="Teacher Pro"
                    >
                        <div className="space-y-4">
                            <form onSubmit={submitWebhook} className="space-y-3">
                                <div className="grid sm:grid-cols-2 gap-3">
                                    <input
                                        type="text"
                                        value={webhookForm.data.name}
                                        onChange={(e) => webhookForm.setData('name', e.target.value)}
                                        placeholder={t('pro.webhook_name_ph')}
                                        className={INPUT_CLASS}
                                        required
                                    />
                                    <input
                                        type="url"
                                        dir="ltr"
                                        value={webhookForm.data.url}
                                        onChange={(e) => webhookForm.setData('url', e.target.value)}
                                        placeholder="https://lms.example.com/hook"
                                        className={`${INPUT_CLASS} font-mono text-xs`}
                                        required
                                    />
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    {supportedEvents.map((ev) => {
                                        const checked = (webhookForm.data.events ?? []).includes(ev);
                                        return (
                                            <label
                                                key={ev}
                                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-mono cursor-pointer ${
                                                    checked
                                                        ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200'
                                                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                                }`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleWebhookEvent(ev)}
                                                    className="rounded border-slate-300 text-indigo-600"
                                                />
                                                <span dir="ltr">{ev}</span>
                                            </label>
                                        );
                                    })}
                                </div>

                                {Object.keys(webhookForm.errors).length > 0 && (
                                    <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-2.5 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                                        {Object.values(webhookForm.errors).map((err, idx) => (
                                            <div key={idx}>{err}</div>
                                        ))}
                                    </div>
                                )}

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={webhookForm.processing}
                                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        {t('pro.add_webhook')}
                                    </button>
                                </div>
                            </form>

                            <div className="space-y-2.5">
                                {webhooks.length === 0 ? (
                                    <div className="text-xs text-slate-400 text-center py-4">
                                        {t('pro.no_webhooks')}
                                    </div>
                                ) : (
                                    webhooks.map((wh) => (
                                        <div
                                            key={wh.id}
                                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                                                        <span>{wh.name}</span>
                                                        <span
                                                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                                wh.is_active
                                                                    ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                                            }`}
                                                        >
                                                            {wh.is_active ? t('admin.sub_status_active') : t('admin.sub_status_inactive')}
                                                        </span>
                                                    </div>
                                                    <div className="text-[11px] font-mono text-slate-500 truncate mt-0.5" dir="ltr">
                                                        {wh.url}
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1 shrink-0">
                                                    <button
                                                        type="button"
                                                        disabled={busyKey === `ping-${wh.id}`}
                                                        onClick={() => pingWebhook(wh)}
                                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                                    >
                                                        <Send className="h-3 w-3 text-indigo-500" />
                                                        {t('pro.ping')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busyKey === `toggle-wh-${wh.id}`}
                                                        onClick={() => toggleWebhook(wh)}
                                                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                                    >
                                                        {wh.is_active ? t('admin.sub_deactivate') : t('admin.sub_activate')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busyKey === `del-wh-${wh.id}`}
                                                        onClick={() => deleteWebhook(wh)}
                                                        className="rounded-lg border border-rose-200 dark:border-rose-800/60 p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                                {(wh.events ?? []).map((ev) => (
                                                    <span
                                                        key={ev}
                                                        dir="ltr"
                                                        className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-slate-600 dark:text-slate-300"
                                                    >
                                                        {ev}
                                                    </span>
                                                ))}
                                                {wh.last_status_code && (
                                                    <span className="font-mono text-emerald-600 dark:text-emerald-400 ms-auto" dir="ltr">
                                                        HTTP {wh.last_status_code}
                                                    </span>
                                                )}
                                                {wh.last_error && (
                                                    <span className="text-rose-600 dark:text-rose-400 ms-auto truncate max-w-[200px]">
                                                        {wh.last_error}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </ProFeatureGate>
                </section>

                {/* REST API TOKENS */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
                    <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400">
                            <Key className="h-5 w-5" />
                        </span>
                        <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('pro.api_title')}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t('pro.api_sub')}
                            </p>
                        </div>
                    </div>

                    <ProFeatureGate
                        allowed={canWebhooksApi}
                        title={t('pro.api_title')}
                        description={t('pro.locked_api')}
                        planLabel="Teacher Pro"
                    >
                        <div className="space-y-4">
                            <form onSubmit={submitToken} className="space-y-3">
                                <div className="grid sm:grid-cols-3 gap-3">
                                    <div className="sm:col-span-2">
                                        <input
                                            type="text"
                                            value={tokenForm.data.name}
                                            onChange={(e) => tokenForm.setData('name', e.target.value)}
                                            placeholder={t('pro.token_name_ph')}
                                            className={INPUT_CLASS}
                                            required
                                        />
                                    </div>
                                    <input
                                        type="number"
                                        min="1"
                                        max="365"
                                        dir="ltr"
                                        value={tokenForm.data.expires_days}
                                        onChange={(e) => tokenForm.setData('expires_days', Number(e.target.value))}
                                        className={`${INPUT_CLASS} font-mono`}
                                        title={t('pro.token_expires_days')}
                                    />
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    {supportedAbilities.map((ab) => {
                                        const checked = (tokenForm.data.abilities ?? []).includes(ab);
                                        return (
                                            <label
                                                key={ab}
                                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-mono cursor-pointer ${
                                                    checked
                                                        ? 'border-violet-400 bg-violet-50 dark:bg-violet-500/20 text-violet-700 dark:text-violet-200'
                                                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                                }`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleTokenAbility(ab)}
                                                    className="rounded border-slate-300 text-violet-600"
                                                />
                                                <span dir="ltr">{ab}</span>
                                            </label>
                                        );
                                    })}
                                </div>

                                {Object.keys(tokenForm.errors).length > 0 && (
                                    <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 p-2.5 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                                        {Object.values(tokenForm.errors).map((err, idx) => (
                                            <div key={idx}>{err}</div>
                                        ))}
                                    </div>
                                )}

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={tokenForm.processing}
                                        className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-700 cursor-pointer"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        {t('pro.create_token')}
                                    </button>
                                </div>
                            </form>

                            <div className="space-y-2">
                                {apiTokens.length === 0 ? (
                                    <div className="text-xs text-slate-400 text-center py-4">
                                        {t('pro.no_tokens')}
                                    </div>
                                ) : (
                                    apiTokens.map((tk) => (
                                        <div
                                            key={tk.id}
                                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3"
                                        >
                                            <div className="min-w-0">
                                                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                                    <span>{tk.name}</span>
                                                    <code
                                                        dir="ltr"
                                                        className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-600 dark:text-slate-300"
                                                    >
                                                        {tk.token_prefix}...
                                                    </code>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-slate-400">
                                                    {(tk.abilities ?? []).map((ab) => (
                                                        <span key={ab} dir="ltr" className="font-mono">
                                                            {ab}
                                                        </span>
                                                    ))}
                                                    {tk.last_used_at && (
                                                        <span>
                                                            · {t('pro.last_used')}:{' '}
                                                            {new Date(tk.last_used_at).toLocaleDateString(
                                                                locale === 'ar' ? 'ar-EG' : 'en-US'
                                                            )}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={busyKey === `del-tk-${tk.id}`}
                                                onClick={() => revokeToken(tk)}
                                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/60 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                                            >
                                                <Trash2 className="h-3 w-3" />
                                                {t('pro.revoke')}
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>

                            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3 space-y-1 text-[11px] font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                                <div className="font-sans font-bold text-[10px] uppercase tracking-wider text-slate-400">
                                    {t('pro.api_endpoints_heading')}
                                </div>
                                <div>GET /api/v1/studio/exams</div>
                                <div>GET /api/v1/studio/exams/{'{id}'}/results</div>
                                <div>GET /api/v1/studio/groups</div>
                                <div>POST /api/v1/studio/exams/{'{id}'}/vouchers</div>
                            </div>
                        </div>
                    </ProFeatureGate>
                </section>
            </div>
        </div>
    );
}
