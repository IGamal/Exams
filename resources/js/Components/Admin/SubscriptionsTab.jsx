import { router, useForm } from '@inertiajs/react';
import {
    Check,
    CheckCircle2,
    Crown,
    Edit3,
    Grid3X3,
    Layers,
    Lock,
    Plus,
    Power,
    Save,
    Search,
    SlidersHorizontal,
    Sparkles,
    Star,
    Trash2,
    Unlock,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';

const INPUT_CLASS =
    'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

export default function SubscriptionsTab({ subscriptions = {} }) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();

    const tiers = subscriptions.tiers ?? [];
    const features = subscriptions.features ?? [];
    const summary = subscriptions.summary ?? {};
    const categories = subscriptions.categories ?? [
        'ai',
        'proctoring',
        'psychometrics',
        'authoring',
        'student',
        'limits',
        'branding',
        'general',
    ];
    const audiences = subscriptions.audiences ?? ['all', 'teacher', 'student'];
    const currencies = subscriptions.currencies ?? ['USD', 'EUR', 'SAR', 'AED', 'EGP', 'GBP'];

    const [subView, setSubView] = useState('tiers'); // 'tiers' | 'features' | 'matrix'
    const [billingPreview, setBillingPreview] = useState('monthly'); // 'monthly' | 'yearly'

    // Tier form state
    const [showTierForm, setShowTierForm] = useState(false);
    const [editingTier, setEditingTier] = useState(null);
    const [tierFeatureSearch, setTierFeatureSearch] = useState('');

    // Feature form state
    const [showFeatureForm, setShowFeatureForm] = useState(false);
    const [editingFeature, setEditingFeature] = useState(null);
    const [featureSearch, setFeatureSearch] = useState('');
    const [featureCategoryFilter, setFeatureCategoryFilter] = useState('all');
    const [featureAccessFilter, setFeatureAccessFilter] = useState('all'); // 'all' | 'pro' | 'free'

    // Matrix state
    const [matrixDraft, setMatrixDraft] = useState({});
    const [matrixDirty, setMatrixDirty] = useState(false);
    const [matrixSaving, setMatrixSaving] = useState(false);
    const [matrixCategoryFilter, setMatrixCategoryFilter] = useState('all');
    const [busyKey, setBusyKey] = useState(null);

    const localized = (en, ar) => (locale === 'ar' ? ar || en : en || ar);

    const buildInitialMatrix = () => {
        const next = {};
        tiers.forEach((tier) => {
            next[tier.id] = {};
            features.forEach((feat) => {
                const existing = tier.feature_assignments?.[String(feat.id)];
                next[tier.id][feat.id] = {
                    is_enabled: Boolean(existing?.is_enabled),
                    limit_value:
                        existing?.limit_value !== null && existing?.limit_value !== undefined
                            ? String(existing.limit_value)
                            : '',
                };
            });
        });
        return next;
    };

    useEffect(() => {
        setMatrixDraft(buildInitialMatrix());
        setMatrixDirty(false);
    }, [tiers, features]);

    const tierForm = useForm({
        name_en: '',
        name_ar: '',
        slug: '',
        description_en: '',
        description_ar: '',
        audience: 'all',
        price_monthly: 0,
        price_yearly: 0,
        currency: 'USD',
        badge_color: '#4f46e5',
        is_pro: true,
        is_featured: false,
        is_default: false,
        is_active: true,
        sort_order: 1,
        features: [],
    });

    const featureForm = useForm({
        key: '',
        name_en: '',
        name_ar: '',
        description_en: '',
        description_ar: '',
        category: 'ai',
        value_type: 'boolean',
        is_pro_only: true,
        is_active: true,
        sort_order: 1,
        tier_ids: [],
    });

    const openCreateTier = () => {
        setSubView('tiers');
        setEditingTier(null);
        setTierFeatureSearch('');
        const initialFeatures = features.map((feat) => ({
            feature_id: feat.id,
            is_enabled: Boolean(feat.is_pro_only),
            limit_value: '',
        }));
        tierForm.setData({
            name_en: '',
            name_ar: '',
            slug: '',
            description_en: '',
            description_ar: '',
            audience: 'teacher',
            price_monthly: 19,
            price_yearly: 190,
            currency: 'USD',
            badge_color: '#4f46e5',
            is_pro: true,
            is_featured: false,
            is_default: false,
            is_active: true,
            sort_order: tiers.length + 1,
            features: initialFeatures,
        });
        tierForm.clearErrors();
        setShowTierForm(true);
    };

    const openEditTier = (tier) => {
        setSubView('tiers');
        setEditingTier(tier);
        setTierFeatureSearch('');
        const mappedFeatures = features.map((feat) => {
            const existing = tier.feature_assignments?.[String(feat.id)];
            return {
                feature_id: feat.id,
                is_enabled: Boolean(existing?.is_enabled),
                limit_value:
                    existing?.limit_value !== null && existing?.limit_value !== undefined
                        ? String(existing.limit_value)
                        : '',
            };
        });
        tierForm.setData({
            name_en: tier.name_en ?? '',
            name_ar: tier.name_ar ?? '',
            slug: tier.slug ?? '',
            description_en: tier.description_en ?? '',
            description_ar: tier.description_ar ?? '',
            audience: tier.audience ?? 'all',
            price_monthly: tier.price_monthly ?? 0,
            price_yearly: tier.price_yearly ?? 0,
            currency: tier.currency ?? 'USD',
            badge_color: tier.badge_color ?? '#4f46e5',
            is_pro: Boolean(tier.is_pro),
            is_featured: Boolean(tier.is_featured),
            is_default: Boolean(tier.is_default),
            is_active: Boolean(tier.is_active),
            sort_order: tier.sort_order ?? 0,
            features: mappedFeatures,
        });
        tierForm.clearErrors();
        setShowTierForm(true);
    };

    const updateTierFeatureItem = (featureId, patch) => {
        const list = [...(tierForm.data.features ?? [])];
        const idx = list.findIndex((item) => item.feature_id === featureId);
        if (idx >= 0) {
            list[idx] = { ...list[idx], ...patch };
        } else {
            list.push({ feature_id: featureId, is_enabled: false, limit_value: '', ...patch });
        }
        tierForm.setData('features', list);
    };

    const bulkSelectTierFeatures = (mode) => {
        const next = features.map((feat) => {
            const existing = (tierForm.data.features ?? []).find((f) => f.feature_id === feat.id);
            const blocked = feat.is_pro_only && !tierForm.data.is_pro;
            let isEnabled = false;
            if (mode === 'all') {
                isEnabled = !blocked;
            } else if (mode === 'pro') {
                isEnabled = !blocked && feat.is_pro_only;
            } else if (mode === 'free') {
                isEnabled = !feat.is_pro_only;
            }
            return {
                feature_id: feat.id,
                is_enabled: isEnabled,
                limit_value: existing?.limit_value ?? '',
            };
        });
        tierForm.setData('features', next);
    };

    const submitTier = (e) => {
        e.preventDefault();
        const normalizedFeatures = (tierForm.data.features ?? []).map((item) => ({
            feature_id: item.feature_id,
            is_enabled: Boolean(item.is_enabled),
            limit_value:
                item.limit_value !== '' && item.limit_value !== null && item.limit_value !== undefined
                    ? Number(item.limit_value)
                    : null,
        }));

        tierForm.transform((data) => ({
            ...data,
            price_monthly: Number(data.price_monthly || 0),
            price_yearly: Number(data.price_yearly || 0),
            sort_order: Number(data.sort_order || 0),
            features: normalizedFeatures,
        }));

        if (editingTier) {
            tierForm.put(`/admin/subscriptions/tiers/${editingTier.id}`, {
                preserveScroll: true,
                onSuccess: () => {
                    setShowTierForm(false);
                    setEditingTier(null);
                },
            });
        } else {
            tierForm.post('/admin/subscriptions/tiers', {
                preserveScroll: true,
                onSuccess: () => {
                    setShowTierForm(false);
                },
            });
        }
    };

    const toggleTierStatus = (tier) => {
        setBusyKey(`tier-toggle-${tier.id}`);
        router.patch(
            `/admin/subscriptions/tiers/${tier.id}/toggle`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setBusyKey(null),
            }
        );
    };

    const deleteTier = async (tier) => {
        const label = localized(tier.name_en, tier.name_ar);
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('admin.sub_delete_tier_confirm', { name: label }),
            tone: 'danger',
        });
        if (!ok) {
            return;
        }
        setBusyKey(`tier-delete-${tier.id}`);
        router.delete(`/admin/subscriptions/tiers/${tier.id}`, {
            preserveScroll: true,
            onFinish: () => setBusyKey(null),
        });
    };

    const openCreateFeature = () => {
        setSubView('features');
        setEditingFeature(null);
        const defaultProTierIds = tiers.filter((tier) => tier.is_pro && tier.is_active).map((tier) => tier.id);
        featureForm.setData({
            key: '',
            name_en: '',
            name_ar: '',
            description_en: '',
            description_ar: '',
            category: 'ai',
            value_type: 'boolean',
            is_pro_only: true,
            is_active: true,
            sort_order: features.length + 1,
            tier_ids: defaultProTierIds,
        });
        featureForm.clearErrors();
        setShowFeatureForm(true);
    };

    const openEditFeature = (feat) => {
        setSubView('features');
        setEditingFeature(feat);
        const assignedTierIds = tiers
            .filter((tier) => Boolean(tier.feature_assignments?.[String(feat.id)]?.is_enabled))
            .map((tier) => tier.id);
        featureForm.setData({
            key: feat.key ?? '',
            name_en: feat.name_en ?? '',
            name_ar: feat.name_ar ?? '',
            description_en: feat.description_en ?? '',
            description_ar: feat.description_ar ?? '',
            category: feat.category ?? 'general',
            value_type: feat.value_type ?? 'boolean',
            is_pro_only: Boolean(feat.is_pro_only),
            is_active: Boolean(feat.is_active),
            sort_order: feat.sort_order ?? 0,
            tier_ids: assignedTierIds,
        });
        featureForm.clearErrors();
        setShowFeatureForm(true);
    };

    const toggleFeatureFormTier = (tierId) => {
        const current = featureForm.data.tier_ids ?? [];
        const exists = current.includes(tierId);
        featureForm.setData(
            'tier_ids',
            exists ? current.filter((id) => id !== tierId) : [...current, tierId]
        );
    };

    const submitFeature = (e) => {
        e.preventDefault();
        featureForm.transform((data) => ({
            ...data,
            sort_order: Number(data.sort_order || 0),
        }));

        if (editingFeature) {
            featureForm.put(`/admin/subscriptions/features/${editingFeature.id}`, {
                preserveScroll: true,
                onSuccess: () => {
                    setShowFeatureForm(false);
                    setEditingFeature(null);
                },
            });
        } else {
            featureForm.post('/admin/subscriptions/features', {
                preserveScroll: true,
                onSuccess: () => {
                    setShowFeatureForm(false);
                },
            });
        }
    };

    const toggleFeaturePro = (feat) => {
        setBusyKey(`feat-pro-${feat.id}`);
        router.patch(
            `/admin/subscriptions/features/${feat.id}/toggle-pro`,
            { is_pro_only: !feat.is_pro_only },
            {
                preserveScroll: true,
                onFinish: () => setBusyKey(null),
            }
        );
    };

    const deleteFeature = async (feat) => {
        const label = localized(feat.name_en, feat.name_ar);
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('admin.sub_delete_feature_confirm', { name: label }),
            tone: 'danger',
        });
        if (!ok) {
            return;
        }
        setBusyKey(`feat-delete-${feat.id}`);
        router.delete(`/admin/subscriptions/features/${feat.id}`, {
            preserveScroll: true,
            onFinish: () => setBusyKey(null),
        });
    };

    const updateMatrixCell = (tierId, featureId, patch) => {
        setMatrixDraft((prev) => ({
            ...prev,
            [tierId]: {
                ...(prev[tierId] ?? {}),
                [featureId]: {
                    ...(prev[tierId]?.[featureId] ?? { is_enabled: false, limit_value: '' }),
                    ...patch,
                },
            },
        }));
        setMatrixDirty(true);
    };

    const saveMatrix = () => {
        const assignments = [];
        tiers.forEach((tier) => {
            features.forEach((feat) => {
                const cell = matrixDraft[tier.id]?.[feat.id] ?? { is_enabled: false, limit_value: '' };
                const blocked = feat.is_pro_only && !tier.is_pro;
                assignments.push({
                    tier_id: tier.id,
                    feature_id: feat.id,
                    is_enabled: blocked ? false : Boolean(cell.is_enabled),
                    limit_value:
                        feat.value_type === 'limit' && cell.limit_value !== '' && cell.limit_value !== null
                            ? Number(cell.limit_value)
                            : null,
                });
            });
        });

        if (assignments.length === 0) {
            return;
        }

        setMatrixSaving(true);
        router.post(
            '/admin/subscriptions/matrix',
            { assignments },
            {
                preserveScroll: true,
                onSuccess: () => setMatrixDirty(false),
                onFinish: () => setMatrixSaving(false),
            }
        );
    };

    const filteredFeatures = useMemo(() => {
        const q = featureSearch.trim().toLowerCase();
        return features.filter((feat) => {
            const matchesCategory = featureCategoryFilter === 'all' || feat.category === featureCategoryFilter;
            const matchesAccess =
                featureAccessFilter === 'all' ||
                (featureAccessFilter === 'pro' && feat.is_pro_only) ||
                (featureAccessFilter === 'free' && !feat.is_pro_only);
            const matchesQuery =
                !q ||
                (feat.name_en ?? '').toLowerCase().includes(q) ||
                (feat.name_ar ?? '').toLowerCase().includes(q) ||
                (feat.key ?? '').toLowerCase().includes(q) ||
                (feat.description_en ?? '').toLowerCase().includes(q) ||
                (feat.description_ar ?? '').toLowerCase().includes(q);
            return matchesCategory && matchesAccess && matchesQuery;
        });
    }, [features, featureSearch, featureCategoryFilter, featureAccessFilter]);

    const groupedPickerFeatures = useMemo(() => {
        const q = tierFeatureSearch.trim().toLowerCase();
        const groups = {};
        features.forEach((feat) => {
            if (
                q &&
                !(feat.name_en ?? '').toLowerCase().includes(q) &&
                !(feat.name_ar ?? '').toLowerCase().includes(q) &&
                !(feat.key ?? '').toLowerCase().includes(q)
            ) {
                return;
            }
            const cat = feat.category || 'general';
            if (!groups[cat]) groups[cat] = [];
            groups[cat].push(feat);
        });
        return groups;
    }, [features, tierFeatureSearch]);

    const matrixFeatures = useMemo(() => {
        return features.filter(
            (feat) => matrixCategoryFilter === 'all' || feat.category === matrixCategoryFilter
        );
    }, [features, matrixCategoryFilter]);

    const categoryBadgeClass = {
        ai: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
        proctoring: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300',
        psychometrics: 'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300',
        authoring: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300',
        student: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        limits: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300',
        branding: 'bg-fuchsia-50 dark:bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300',
        general: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
    };

    const formatPrice = (amount, currency) => {
        const num = Number(amount || 0);
        if (num <= 0) {
            return t('admin.sub_free_price');
        }
        return `${currency} ${num % 1 === 0 ? num.toFixed(0) : num.toFixed(2)}`;
    };

    const yearlySavingsPercent = (monthly, yearly) => {
        const m = Number(monthly || 0);
        const y = Number(yearly || 0);
        if (m <= 0 || y <= 0 || y >= m * 12) return 0;
        return Math.round(((m * 12 - y) / (m * 12)) * 100);
    };

    return (
        <div className="space-y-6">
            {/* HEADER BANNER */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                        <Crown className="h-5 w-5" />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                            {t('admin.sub_title')}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t('admin.sub_subtitle')}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={openCreateFeature}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                        <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                        {t('admin.sub_add_feature')}
                    </button>
                    <button
                        type="button"
                        onClick={openCreateTier}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer shadow-xs"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        {t('admin.sub_add_tier')}
                    </button>
                </div>
            </div>

            {/* KPI STRIP */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                    {
                        label: t('admin.sub_kpi_tiers'),
                        value: summary.total_tiers ?? tiers.length,
                        sub: t('admin.sub_kpi_tiers_sub', { active: summary.active_tiers ?? 0 }),
                        tone: 'text-slate-900 dark:text-white',
                    },
                    {
                        label: t('admin.sub_kpi_pro_tiers'),
                        value: summary.pro_tiers ?? tiers.filter((x) => x.is_pro).length,
                        sub: t('admin.sub_kpi_pro_tiers_sub'),
                        tone: 'text-amber-600 dark:text-amber-400',
                    },
                    {
                        label: t('admin.sub_kpi_features'),
                        value: summary.total_features ?? features.length,
                        sub: t('admin.sub_kpi_features_sub', { free: summary.free_features ?? 0 }),
                        tone: 'text-indigo-600 dark:text-indigo-400',
                    },
                    {
                        label: t('admin.sub_kpi_pro_features'),
                        value: summary.pro_only_features ?? features.filter((x) => x.is_pro_only).length,
                        sub: t('admin.sub_kpi_pro_features_sub'),
                        tone: 'text-emerald-600 dark:text-emerald-400',
                    },
                ].map((card, i) => (
                    <div
                        key={i}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm"
                    >
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {card.label}
                        </div>
                        <div className={`mt-1 text-2xl font-extrabold font-mono ${card.tone}`} dir="ltr">
                            {card.value}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                            {card.sub}
                        </div>
                    </div>
                ))}
            </div>

            {/* SUB-VIEW SWITCHER */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                    {[
                        { id: 'tiers', icon: Layers, label: t('admin.sub_view_tiers'), count: tiers.length },
                        { id: 'features', icon: SlidersHorizontal, label: t('admin.sub_view_features'), count: features.length },
                        { id: 'matrix', icon: Grid3X3, label: t('admin.sub_view_matrix') },
                    ].map((tab) => {
                        const Icon = tab.icon;
                        const active = subView === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setSubView(tab.id)}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                                    active
                                        ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-sm'
                                        : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                <span>{tab.label}</span>
                                {tab.count !== undefined && (
                                    <span
                                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold font-mono ${
                                            active
                                                ? 'bg-white/20 text-white'
                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                        }`}
                                    >
                                        {tab.count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {subView === 'tiers' && (
                    <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1">
                        {['monthly', 'yearly'].map((cycle) => (
                            <button
                                key={cycle}
                                type="button"
                                onClick={() => setBillingPreview(cycle)}
                                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                                    billingPreview === cycle
                                        ? 'bg-indigo-600 text-white'
                                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                {t(`admin.sub_billing_${cycle}`)}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* ============================================================
                SUB-VIEW 1: SUBSCRIPTION TIERS (CRUD)
            ============================================================ */}
            {subView === 'tiers' && (
                <div className="space-y-5">
                    {showTierForm && (
                        <form
                            onSubmit={submitTier}
                            className="rounded-2xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5"
                        >
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                                <div className="flex items-center gap-2">
                                    <Crown className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                        {editingTier ? t('admin.sub_edit_tier') : t('admin.sub_add_tier')}
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowTierForm(false);
                                        setEditingTier(null);
                                    }}
                                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>

                            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_tier_name_en')}
                                    </label>
                                    <input
                                        type="text"
                                        value={tierForm.data.name_en}
                                        onChange={(e) => tierForm.setData('name_en', e.target.value)}
                                        placeholder="e.g. Teacher Pro"
                                        className={INPUT_CLASS}
                                        required
                                    />
                                    {tierForm.errors.name_en && (
                                        <p className="text-xs text-rose-600 mt-1">{tierForm.errors.name_en}</p>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_tier_name_ar')}
                                    </label>
                                    <input
                                        type="text"
                                        dir="rtl"
                                        value={tierForm.data.name_ar}
                                        onChange={(e) => tierForm.setData('name_ar', e.target.value)}
                                        placeholder="مثال: احترافي للمعلمين"
                                        className={INPUT_CLASS}
                                        required
                                    />
                                    {tierForm.errors.name_ar && (
                                        <p className="text-xs text-rose-600 mt-1">{tierForm.errors.name_ar}</p>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_tier_slug')}
                                    </label>
                                    <input
                                        type="text"
                                        dir="ltr"
                                        value={tierForm.data.slug}
                                        onChange={(e) => tierForm.setData('slug', e.target.value)}
                                        placeholder="teacher-pro"
                                        className={`${INPUT_CLASS} font-mono`}
                                    />
                                    {tierForm.errors.slug && (
                                        <p className="text-xs text-rose-600 mt-1">{tierForm.errors.slug}</p>
                                    )}
                                </div>
                            </div>

                            <div className="grid sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_tier_desc_en')}
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={tierForm.data.description_en}
                                        onChange={(e) => tierForm.setData('description_en', e.target.value)}
                                        className={INPUT_CLASS}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_tier_desc_ar')}
                                    </label>
                                    <textarea
                                        rows={2}
                                        dir="rtl"
                                        value={tierForm.data.description_ar}
                                        onChange={(e) => tierForm.setData('description_ar', e.target.value)}
                                        className={INPUT_CLASS}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_audience')}
                                    </label>
                                    <select
                                        value={tierForm.data.audience}
                                        onChange={(e) => tierForm.setData('audience', e.target.value)}
                                        className={INPUT_CLASS}
                                    >
                                        {audiences.map((aud) => (
                                            <option key={aud} value={aud}>
                                                {t(`admin.sub_audience_${aud}`)}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_currency')}
                                    </label>
                                    <select
                                        value={tierForm.data.currency}
                                        onChange={(e) => tierForm.setData('currency', e.target.value)}
                                        className={`${INPUT_CLASS} font-mono`}
                                        dir="ltr"
                                    >
                                        {currencies.map((cur) => (
                                            <option key={cur} value={cur}>
                                                {cur}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_price_monthly')}
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        dir="ltr"
                                        value={tierForm.data.price_monthly}
                                        onChange={(e) => tierForm.setData('price_monthly', e.target.value)}
                                        className={`${INPUT_CLASS} font-mono`}
                                        required
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_price_yearly')}
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        dir="ltr"
                                        value={tierForm.data.price_yearly}
                                        onChange={(e) => tierForm.setData('price_yearly', e.target.value)}
                                        className={`${INPUT_CLASS} font-mono`}
                                        required
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_badge_color')}
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="color"
                                            value={tierForm.data.badge_color || '#4f46e5'}
                                            onChange={(e) => tierForm.setData('badge_color', e.target.value)}
                                            className="h-9 w-11 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent shrink-0"
                                        />
                                        <input
                                            type="text"
                                            dir="ltr"
                                            value={tierForm.data.badge_color}
                                            onChange={(e) => tierForm.setData('badge_color', e.target.value)}
                                            className={`${INPUT_CLASS} font-mono text-xs`}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_sort_order')}
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        dir="ltr"
                                        value={tierForm.data.sort_order}
                                        onChange={(e) => tierForm.setData('sort_order', e.target.value)}
                                        className={`${INPUT_CLASS} font-mono`}
                                    />
                                </div>
                            </div>

                            {/* TIER FLAGS */}
                            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                {[
                                    {
                                        key: 'is_pro',
                                        label: t('admin.sub_flag_is_pro'),
                                        hint: t('admin.sub_flag_is_pro_hint'),
                                    },
                                    {
                                        key: 'is_featured',
                                        label: t('admin.sub_flag_is_featured'),
                                        hint: t('admin.sub_flag_is_featured_hint'),
                                    },
                                    {
                                        key: 'is_default',
                                        label: t('admin.sub_flag_is_default'),
                                        hint: t('admin.sub_flag_is_default_hint'),
                                    },
                                    {
                                        key: 'is_active',
                                        label: t('admin.sub_flag_is_active'),
                                        hint: t('admin.sub_flag_is_active_hint'),
                                    },
                                ].map((flag) => (
                                    <label
                                        key={flag.key}
                                        className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors ${
                                            tierForm.data[flag.key]
                                                ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/50 dark:bg-indigo-950/30'
                                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40'
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={Boolean(tierForm.data[flag.key])}
                                            onChange={(e) => tierForm.setData(flag.key, e.target.checked)}
                                            className="mt-0.5 rounded border-slate-300 text-indigo-600"
                                        />
                                        <div className="min-w-0">
                                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                                {flag.label}
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                {flag.hint}
                                            </div>
                                        </div>
                                    </label>
                                ))}
                            </div>

                            {/* FEATURE PICKER INSIDE TIER FORM */}
                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-4 space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                                            {t('admin.sub_tier_features_heading')}
                                        </h4>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                            {t('admin.sub_tier_features_sub')}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => bulkSelectTierFeatures('all')}
                                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                        >
                                            {t('admin.sub_select_all')}
                                        </button>
                                        {tierForm.data.is_pro && (
                                            <button
                                                type="button"
                                                onClick={() => bulkSelectTierFeatures('pro')}
                                                className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                                            >
                                                {t('admin.sub_select_pro_only')}
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => bulkSelectTierFeatures('none')}
                                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                        >
                                            {t('admin.sub_clear_all')}
                                        </button>
                                    </div>
                                </div>

                                <div className="relative">
                                    <Search className="h-3.5 w-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        type="text"
                                        value={tierFeatureSearch}
                                        onChange={(e) => setTierFeatureSearch(e.target.value)}
                                        placeholder={t('admin.sub_search_features_placeholder')}
                                        className={`${INPUT_CLASS} ps-9`}
                                    />
                                </div>

                                {!tierForm.data.is_pro && (
                                    <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex items-center gap-2">
                                        <Lock className="h-3.5 w-3.5 shrink-0" />
                                        <span>{t('admin.sub_free_tier_pro_lock_notice')}</span>
                                    </div>
                                )}

                                <div className="space-y-4 max-h-80 overflow-y-auto pe-1">
                                    {Object.entries(groupedPickerFeatures).map(([cat, items]) => (
                                        <div key={cat} className="space-y-2">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                                {t(`admin.sub_cat_${cat}`)}
                                            </div>
                                            <div className="grid sm:grid-cols-2 gap-2">
                                                {items.map((feat) => {
                                                    const current = (tierForm.data.features ?? []).find(
                                                        (f) => f.feature_id === feat.id
                                                    ) ?? {
                                                        feature_id: feat.id,
                                                        is_enabled: false,
                                                        limit_value: '',
                                                    };
                                                    const blocked = feat.is_pro_only && !tierForm.data.is_pro;
                                                    const checked = !blocked && Boolean(current.is_enabled);
                                                    return (
                                                        <div
                                                            key={feat.id}
                                                            className={`rounded-xl border p-3 transition-colors ${
                                                                blocked
                                                                    ? 'border-slate-200/70 dark:border-slate-800/70 bg-slate-100/60 dark:bg-slate-900/40 opacity-65'
                                                                    : checked
                                                                      ? 'border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 shadow-2xs'
                                                                      : 'border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70'
                                                            }`}
                                                        >
                                                            <label className="flex items-start gap-2.5 cursor-pointer">
                                                                <input
                                                                    type="checkbox"
                                                                    disabled={blocked}
                                                                    checked={checked}
                                                                    onChange={(e) =>
                                                                        updateTierFeatureItem(feat.id, {
                                                                            is_enabled: e.target.checked,
                                                                        })
                                                                    }
                                                                    className="mt-0.5 rounded border-slate-300 text-indigo-600 disabled:cursor-not-allowed"
                                                                />
                                                                <div className="min-w-0 flex-1">
                                                                    <div className="flex items-center flex-wrap gap-1.5">
                                                                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                                                            {localized(feat.name_en, feat.name_ar)}
                                                                        </span>
                                                                        <span
                                                                            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                                                                feat.is_pro_only
                                                                                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                                                                    : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                                                            }`}
                                                                        >
                                                                            {feat.is_pro_only && (
                                                                                <Crown className="h-2.5 w-2.5" />
                                                                            )}
                                                                            {feat.is_pro_only
                                                                                ? t('admin.sub_badge_pro')
                                                                                : t('admin.sub_badge_free')}
                                                                        </span>
                                                                    </div>
                                                                    {(feat.description_en || feat.description_ar) && (
                                                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                                                                            {localized(
                                                                                feat.description_en,
                                                                                feat.description_ar
                                                                            )}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            </label>

                                                            {feat.value_type === 'limit' && checked && (
                                                                <div className="mt-2 ps-6 flex items-center gap-2">
                                                                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                                                        {t('admin.sub_limit_label')}:
                                                                    </span>
                                                                    <input
                                                                        type="number"
                                                                        min="0"
                                                                        dir="ltr"
                                                                        value={current.limit_value ?? ''}
                                                                        onChange={(e) =>
                                                                            updateTierFeatureItem(feat.id, {
                                                                                limit_value: e.target.value,
                                                                            })
                                                                        }
                                                                        placeholder={t('admin.sub_unlimited')}
                                                                        className="w-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs font-mono text-slate-900 dark:text-slate-100"
                                                                    />
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowTierForm(false);
                                        setEditingTier(null);
                                    }}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                >
                                    {t('teacher.cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={tierForm.processing}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                                >
                                    <Save className="h-3.5 w-3.5" />
                                    {t('teacher.save_changes')}
                                </button>
                            </div>
                        </form>
                    )}

                    {/* TIER CARDS GRID */}
                    {tiers.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                            <Crown className="h-8 w-8 mx-auto text-slate-300 dark:text-slate-600" />
                            <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
                                {t('admin.sub_no_tiers')}
                            </div>
                            <button
                                type="button"
                                onClick={openCreateTier}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                {t('admin.sub_add_tier')}
                            </button>
                        </div>
                    ) : (
                        <div className="grid md:grid-cols-2 gap-5">
                            {tiers.map((tier) => {
                                const price =
                                    billingPreview === 'yearly' ? tier.price_yearly : tier.price_monthly;
                                const savings = yearlySavingsPercent(tier.price_monthly, tier.price_yearly);
                                const enabledFeatureItems = features.filter((feat) =>
                                    Boolean(tier.feature_assignments?.[String(feat.id)]?.is_enabled)
                                );

                                return (
                                    <div
                                        key={tier.id}
                                        className={`rounded-2xl border bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col justify-between gap-5 transition-all ${
                                            tier.is_featured
                                                ? 'border-indigo-400 dark:border-indigo-500 ring-1 ring-indigo-500/20'
                                                : 'border-slate-200 dark:border-slate-800'
                                        } ${!tier.is_active ? 'opacity-65' : ''}`}
                                    >
                                        <div className="space-y-4">
                                            {/* Tier top header */}
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex items-start gap-3 min-w-0">
                                                    <span
                                                        className="h-10 w-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
                                                        style={{ backgroundColor: tier.badge_color || '#4f46e5' }}
                                                    >
                                                        {tier.is_pro ? (
                                                            <Crown className="h-5 w-5" />
                                                        ) : (
                                                            <Layers className="h-5 w-5" />
                                                        )}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <div className="flex items-center flex-wrap gap-1.5">
                                                            <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                                                                {localized(tier.name_en, tier.name_ar)}
                                                            </h3>
                                                            {tier.is_pro ? (
                                                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                                                    <Crown className="h-2.5 w-2.5" />
                                                                    {t('admin.sub_badge_pro')}
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                                                    {t('admin.sub_badge_free')}
                                                                </span>
                                                            )}
                                                            {tier.is_featured && (
                                                                <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-100 dark:bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                                                    <Star className="h-2.5 w-2.5" />
                                                                    {t('admin.sub_badge_featured')}
                                                                </span>
                                                            )}
                                                            {tier.is_default && (
                                                                <span className="inline-flex rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                                                    {t('admin.sub_badge_default')}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                                                            <span className="font-mono" dir="ltr">
                                                                {tier.slug}
                                                            </span>
                                                            <span>·</span>
                                                            <span>{t(`admin.sub_audience_${tier.audience}`)}</span>
                                                        </div>
                                                    </div>
                                                </div>

                                                <span
                                                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold shrink-0 ${
                                                        tier.is_active
                                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                                    }`}
                                                >
                                                    {tier.is_active
                                                        ? t('admin.sub_status_active')
                                                        : t('admin.sub_status_inactive')}
                                                </span>
                                            </div>

                                            {/* Price */}
                                            <div className="flex items-baseline gap-2">
                                                <span
                                                    className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white"
                                                    dir="ltr"
                                                >
                                                    {formatPrice(price, tier.currency)}
                                                </span>
                                                {Number(price) > 0 && (
                                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                                        / {t(`admin.sub_per_${billingPreview}`)}
                                                    </span>
                                                )}
                                                {billingPreview === 'yearly' && savings > 0 && (
                                                    <span className="rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                                        {t('admin.sub_save_pct', { pct: savings })}
                                                    </span>
                                                )}
                                            </div>

                                            {(tier.description_en || tier.description_ar) && (
                                                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                                    {localized(tier.description_en, tier.description_ar)}
                                                </p>
                                            )}

                                            {/* Included Features Preview */}
                                            <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                                                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                                    <span>
                                                        {t('admin.sub_included_features', {
                                                            count: enabledFeatureItems.length,
                                                        })}
                                                    </span>
                                                </div>

                                                {enabledFeatureItems.length === 0 ? (
                                                    <p className="text-xs text-slate-400 italic">
                                                        {t('admin.sub_no_tier_features')}
                                                    </p>
                                                ) : (
                                                    <ul className="space-y-1.5 max-h-48 overflow-y-auto pe-1">
                                                        {enabledFeatureItems.map((feat) => {
                                                            const assignment =
                                                                tier.feature_assignments?.[String(feat.id)];
                                                            return (
                                                                <li
                                                                    key={feat.id}
                                                                    className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200"
                                                                >
                                                                    <span className="flex items-center gap-2 min-w-0">
                                                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                                                        <span className="truncate">
                                                                            {localized(feat.name_en, feat.name_ar)}
                                                                        </span>
                                                                    </span>
                                                                    {feat.value_type === 'limit' ? (
                                                                        <span
                                                                            className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold font-mono text-indigo-600 dark:text-indigo-300 shrink-0"
                                                                            dir="ltr"
                                                                        >
                                                                            {assignment?.limit_value !== null &&
                                                                            assignment?.limit_value !== undefined
                                                                                ? assignment.limit_value
                                                                                : t('admin.sub_unlimited')}
                                                                        </span>
                                                                    ) : (
                                                                        feat.is_pro_only && (
                                                                            <Crown className="h-3 w-3 text-amber-500 shrink-0" />
                                                                        )
                                                                    )}
                                                                </li>
                                                            );
                                                        })}
                                                    </ul>
                                                )}
                                            </div>
                                        </div>

                                        {/* Footer Actions */}
                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                                            <button
                                                type="button"
                                                onClick={() => openEditTier(tier)}
                                                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 cursor-pointer"
                                            >
                                                <Edit3 className="h-3.5 w-3.5" />
                                                {t('admin.sub_edit_configure')}
                                            </button>

                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `tier-toggle-${tier.id}`}
                                                    onClick={() => toggleTierStatus(tier)}
                                                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                                                >
                                                    <Power className="h-3.5 w-3.5" />
                                                    <span>
                                                        {tier.is_active
                                                            ? t('admin.sub_deactivate')
                                                            : t('admin.sub_activate')}
                                                    </span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyKey === `tier-delete-${tier.id}`}
                                                    onClick={() => deleteTier(tier)}
                                                    className="inline-flex items-center justify-center rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/60 dark:bg-rose-950/30 p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50 cursor-pointer"
                                                    aria-label={t('admin.sub_delete_tier')}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* ============================================================
                SUB-VIEW 2: FEATURE CATALOG (ADD / EDIT / TOGGLE PRO-ONLY)
            ============================================================ */}
            {subView === 'features' && (
                <div className="space-y-5">
                    {showFeatureForm && (
                        <form
                            onSubmit={submitFeature}
                            className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5"
                        >
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                                <div className="flex items-center gap-2">
                                    <Sparkles className="h-4 w-4 text-amber-500" />
                                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                        {editingFeature ? t('admin.sub_edit_feature') : t('admin.sub_add_feature')}
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowFeatureForm(false);
                                        setEditingFeature(null);
                                    }}
                                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>

                            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_feature_name_en')}
                                    </label>
                                    <input
                                        type="text"
                                        value={featureForm.data.name_en}
                                        onChange={(e) => featureForm.setData('name_en', e.target.value)}
                                        placeholder="e.g. Webcam Snapshot Proctoring"
                                        className={INPUT_CLASS}
                                        required
                                    />
                                    {featureForm.errors.name_en && (
                                        <p className="text-xs text-rose-600 mt-1">{featureForm.errors.name_en}</p>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_feature_name_ar')}
                                    </label>
                                    <input
                                        type="text"
                                        dir="rtl"
                                        value={featureForm.data.name_ar}
                                        onChange={(e) => featureForm.setData('name_ar', e.target.value)}
                                        placeholder="مثال: المراقبة عبر لقطات الكاميرا"
                                        className={INPUT_CLASS}
                                        required
                                    />
                                    {featureForm.errors.name_ar && (
                                        <p className="text-xs text-rose-600 mt-1">{featureForm.errors.name_ar}</p>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_feature_key')}
                                    </label>
                                    <input
                                        type="text"
                                        dir="ltr"
                                        value={featureForm.data.key}
                                        onChange={(e) => featureForm.setData('key', e.target.value)}
                                        placeholder="webcam_proctoring"
                                        className={`${INPUT_CLASS} font-mono`}
                                    />
                                    {featureForm.errors.key && (
                                        <p className="text-xs text-rose-600 mt-1">{featureForm.errors.key}</p>
                                    )}
                                </div>
                            </div>

                            <div className="grid sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_feature_desc_en')}
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={featureForm.data.description_en}
                                        onChange={(e) => featureForm.setData('description_en', e.target.value)}
                                        className={INPUT_CLASS}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_feature_desc_ar')}
                                    </label>
                                    <textarea
                                        rows={2}
                                        dir="rtl"
                                        value={featureForm.data.description_ar}
                                        onChange={(e) => featureForm.setData('description_ar', e.target.value)}
                                        className={INPUT_CLASS}
                                    />
                                </div>
                            </div>

                            <div className="grid sm:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_category')}
                                    </label>
                                    <select
                                        value={featureForm.data.category}
                                        onChange={(e) => featureForm.setData('category', e.target.value)}
                                        className={INPUT_CLASS}
                                    >
                                        {categories.map((cat) => (
                                            <option key={cat} value={cat}>
                                                {t(`admin.sub_cat_${cat}`)}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_value_type')}
                                    </label>
                                    <select
                                        value={featureForm.data.value_type}
                                        onChange={(e) => featureForm.setData('value_type', e.target.value)}
                                        className={INPUT_CLASS}
                                    >
                                        <option value="boolean">{t('admin.sub_type_boolean')}</option>
                                        <option value="limit">{t('admin.sub_type_limit')}</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                        {t('admin.sub_sort_order')}
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        dir="ltr"
                                        value={featureForm.data.sort_order}
                                        onChange={(e) => featureForm.setData('sort_order', e.target.value)}
                                        className={`${INPUT_CLASS} font-mono`}
                                    />
                                </div>
                            </div>

                            {/* PRO-ONLY & ACTIVE SWITCHES */}
                            <div className="grid sm:grid-cols-2 gap-3">
                                <label
                                    className={`flex items-start gap-3 rounded-xl border p-3.5 cursor-pointer transition-colors ${
                                        featureForm.data.is_pro_only
                                            ? 'border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30'
                                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                                    }`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={Boolean(featureForm.data.is_pro_only)}
                                        onChange={(e) => {
                                            const proOnly = e.target.checked;
                                            featureForm.setData('is_pro_only', proOnly);
                                            if (proOnly) {
                                                const proIds = tiers.filter((tr) => tr.is_pro).map((tr) => tr.id);
                                                featureForm.setData(
                                                    'tier_ids',
                                                    (featureForm.data.tier_ids ?? []).filter((id) =>
                                                        proIds.includes(id)
                                                    )
                                                );
                                            }
                                        }}
                                        className="mt-0.5 rounded border-slate-300 text-amber-600"
                                    />
                                    <div>
                                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                            <Crown className="h-3.5 w-3.5 text-amber-500" />
                                            {t('admin.sub_make_pro_only')}
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                            {t('admin.sub_make_pro_only_hint')}
                                        </p>
                                    </div>
                                </label>

                                <label className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3.5 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={Boolean(featureForm.data.is_active)}
                                        onChange={(e) => featureForm.setData('is_active', e.target.checked)}
                                        className="mt-0.5 rounded border-slate-300 text-indigo-600"
                                    />
                                    <div>
                                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                                            {t('admin.sub_feature_active')}
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                            {t('admin.sub_feature_active_hint')}
                                        </p>
                                    </div>
                                </label>
                            </div>

                            {/* ASSIGN FEATURE TO TIERS */}
                            {tiers.length > 0 && (
                                <div className="space-y-2">
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                                        {t('admin.sub_assign_feature_to_tiers')}
                                    </label>
                                    <div className="flex flex-wrap gap-2">
                                        {tiers.map((tier) => {
                                            const blocked = featureForm.data.is_pro_only && !tier.is_pro;
                                            const selected =
                                                !blocked && (featureForm.data.tier_ids ?? []).includes(tier.id);
                                            return (
                                                <button
                                                    key={tier.id}
                                                    type="button"
                                                    disabled={blocked}
                                                    onClick={() => toggleFeatureFormTier(tier.id)}
                                                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                                                        blocked
                                                            ? 'border-slate-200 dark:border-slate-800 text-slate-400 opacity-50 cursor-not-allowed'
                                                            : selected
                                                              ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 cursor-pointer'
                                                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer'
                                                    }`}
                                                >
                                                    {blocked ? (
                                                        <Lock className="h-3 w-3" />
                                                    ) : selected ? (
                                                        <Check className="h-3 w-3" />
                                                    ) : null}
                                                    <span>{localized(tier.name_en, tier.name_ar)}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowFeatureForm(false);
                                        setEditingFeature(null);
                                    }}
                                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                >
                                    {t('teacher.cancel')}
                                </button>
                                <button
                                    type="submit"
                                    disabled={featureForm.processing}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                                >
                                    <Save className="h-3.5 w-3.5" />
                                    {t('teacher.save_changes')}
                                </button>
                            </div>
                        </form>
                    )}

                    {/* FEATURE CATALOG FILTERS */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-wrap items-center gap-3">
                        <div className="relative flex-1 min-w-[200px]">
                            <Search className="h-3.5 w-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={featureSearch}
                                onChange={(e) => setFeatureSearch(e.target.value)}
                                placeholder={t('admin.sub_search_features_placeholder')}
                                className={`${INPUT_CLASS} ps-9`}
                            />
                        </div>

                        <select
                            value={featureCategoryFilter}
                            onChange={(e) => setFeatureCategoryFilter(e.target.value)}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                        >
                            <option value="all">{t('admin.sub_all_categories')}</option>
                            {categories.map((cat) => (
                                <option key={cat} value={cat}>
                                    {t(`admin.sub_cat_${cat}`)}
                                </option>
                            ))}
                        </select>

                        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/60">
                            {[
                                { id: 'all', label: t('admin.sub_filter_all') },
                                { id: 'pro', label: t('admin.sub_filter_pro') },
                                { id: 'free', label: t('admin.sub_filter_free') },
                            ].map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setFeatureAccessFilter(opt.id)}
                                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                                        featureAccessFilter === opt.id
                                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                                            : 'text-slate-500 dark:text-slate-400'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* FEATURE TABLE */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                        {filteredFeatures.length === 0 ? (
                            <div className="p-10 text-center text-xs text-slate-400">
                                {t('admin.sub_no_features')}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs">
                                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        <tr>
                                            <th className="text-start px-5 py-3">{t('admin.sub_col_feature')}</th>
                                            <th className="text-start px-3 py-3">{t('admin.sub_col_category')}</th>
                                            <th className="text-start px-3 py-3">{t('admin.sub_col_type')}</th>
                                            <th className="text-start px-3 py-3">{t('admin.sub_col_pro_access')}</th>
                                            <th className="text-start px-3 py-3">{t('admin.sub_col_tiers')}</th>
                                            <th className="text-end px-5 py-3">{t('admin.col_actions')}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {filteredFeatures.map((feat) => (
                                            <tr
                                                key={feat.id}
                                                className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                                            >
                                                <td className="px-5 py-3.5 max-w-md">
                                                    <div className="font-bold text-slate-900 dark:text-white">
                                                        {localized(feat.name_en, feat.name_ar)}
                                                    </div>
                                                    {(feat.description_en || feat.description_ar) && (
                                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                                                            {localized(feat.description_en, feat.description_ar)}
                                                        </div>
                                                    )}
                                                    <div
                                                        className="text-[10px] font-mono text-slate-400 mt-0.5"
                                                        dir="ltr"
                                                    >
                                                        {feat.key}
                                                    </div>
                                                </td>

                                                <td className="px-3 py-3.5 whitespace-nowrap">
                                                    <span
                                                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                                            categoryBadgeClass[feat.category] ??
                                                            categoryBadgeClass.general
                                                        }`}
                                                    >
                                                        {t(`admin.sub_cat_${feat.category}`)}
                                                    </span>
                                                </td>

                                                <td className="px-3 py-3.5 whitespace-nowrap text-slate-600 dark:text-slate-300 font-medium">
                                                    {feat.value_type === 'limit'
                                                        ? t('admin.sub_type_limit_short')
                                                        : t('admin.sub_type_boolean_short')}
                                                </td>

                                                <td className="px-3 py-3.5 whitespace-nowrap">
                                                    <button
                                                        type="button"
                                                        disabled={busyKey === `feat-pro-${feat.id}`}
                                                        onClick={() => toggleFeaturePro(feat)}
                                                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                                            feat.is_pro_only
                                                                ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-500/30'
                                                                : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-500/30'
                                                        }`}
                                                    >
                                                        {feat.is_pro_only ? (
                                                            <>
                                                                <Crown className="h-3 w-3" />
                                                                <span>{t('admin.sub_pro_only_label')}</span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Unlock className="h-3 w-3" />
                                                                <span>{t('admin.sub_free_standard_label')}</span>
                                                            </>
                                                        )}
                                                    </button>
                                                </td>

                                                <td className="px-3 py-3.5 whitespace-nowrap font-mono text-slate-600 dark:text-slate-300">
                                                    {feat.enabled_tiers_count} / {tiers.length}
                                                </td>

                                                <td className="px-5 py-3.5 text-end whitespace-nowrap">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditFeature(feat)}
                                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                                        >
                                                            <Edit3 className="h-3 w-3" />
                                                            <span>{t('admin.sub_edit')}</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={busyKey === `feat-delete-${feat.id}`}
                                                            onClick={() => deleteFeature(feat)}
                                                            className="inline-flex items-center justify-center rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50/60 dark:bg-rose-950/30 p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 disabled:opacity-50 cursor-pointer"
                                                            aria-label={t('admin.sub_delete_feature')}
                                                        >
                                                            <Trash2 className="h-3 w-3" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ============================================================
                SUB-VIEW 3: TIER × FEATURE ENTITLEMENT MATRIX
            ============================================================ */}
            {subView === 'matrix' && (
                <div className="space-y-4">
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3">
                            <select
                                value={matrixCategoryFilter}
                                onChange={(e) => setMatrixCategoryFilter(e.target.value)}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                            >
                                <option value="all">{t('admin.sub_all_categories')}</option>
                                {categories.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {t(`admin.sub_cat_${cat}`)}
                                    </option>
                                ))}
                            </select>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                                {t('admin.sub_matrix_hint')}
                            </span>
                        </div>

                        <button
                            type="button"
                            disabled={!matrixDirty || matrixSaving}
                            onClick={saveMatrix}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-45 cursor-pointer shadow-xs"
                        >
                            <Save className="h-3.5 w-3.5" />
                            <span>
                                {matrixSaving ? t('admin.sub_saving') : t('admin.sub_save_matrix')}
                            </span>
                        </button>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                        {tiers.length === 0 || matrixFeatures.length === 0 ? (
                            <div className="p-10 text-center text-xs text-slate-400">
                                {t('admin.sub_matrix_empty')}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-xs">
                                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-[11px] text-slate-600 dark:text-slate-300">
                                        <tr>
                                            <th className="text-start px-5 py-3.5 min-w-[240px] font-bold">
                                                {t('admin.sub_col_feature')}
                                            </th>
                                            {tiers.map((tier) => (
                                                <th key={tier.id} className="text-center px-4 py-3.5 min-w-[130px]">
                                                    <div className="inline-flex flex-col items-center gap-1">
                                                        <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                                                            <span
                                                                className="h-2 w-2 rounded-full"
                                                                style={{
                                                                    backgroundColor: tier.badge_color || '#4f46e5',
                                                                }}
                                                            />
                                                            {localized(tier.name_en, tier.name_ar)}
                                                        </span>
                                                        <span
                                                            className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                                                                tier.is_pro
                                                                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                                            }`}
                                                        >
                                                            {tier.is_pro
                                                                ? t('admin.sub_badge_pro')
                                                                : t('admin.sub_badge_free')}
                                                        </span>
                                                    </div>
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {matrixFeatures.map((feat) => (
                                            <tr
                                                key={feat.id}
                                                className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
                                            >
                                                <td className="px-5 py-3">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-semibold text-slate-900 dark:text-white">
                                                            {localized(feat.name_en, feat.name_ar)}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleFeaturePro(feat)}
                                                            title={t('admin.sub_toggle_pro_tooltip')}
                                                            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase cursor-pointer ${
                                                                feat.is_pro_only
                                                                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                                                    : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                                            }`}
                                                        >
                                                            {feat.is_pro_only && <Crown className="h-2.5 w-2.5" />}
                                                            {feat.is_pro_only
                                                                ? t('admin.sub_badge_pro')
                                                                : t('admin.sub_badge_free')}
                                                        </button>
                                                    </div>
                                                    <div className="text-[10px] text-slate-400 mt-0.5">
                                                        {t(`admin.sub_cat_${feat.category}`)}
                                                    </div>
                                                </td>

                                                {tiers.map((tier) => {
                                                    const cell = matrixDraft[tier.id]?.[feat.id] ?? {
                                                        is_enabled: false,
                                                        limit_value: '',
                                                    };
                                                    const blocked = feat.is_pro_only && !tier.is_pro;
                                                    return (
                                                        <td key={tier.id} className="px-4 py-3 text-center">
                                                            {blocked ? (
                                                                <span
                                                                    title={t('admin.sub_pro_locked_cell')}
                                                                    className="inline-flex items-center justify-center h-7 w-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400"
                                                                >
                                                                    <Lock className="h-3.5 w-3.5" />
                                                                </span>
                                                            ) : (
                                                                <div className="inline-flex flex-col items-center gap-1.5">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={Boolean(cell.is_enabled)}
                                                                        onChange={(e) =>
                                                                            updateMatrixCell(tier.id, feat.id, {
                                                                                is_enabled: e.target.checked,
                                                                            })
                                                                        }
                                                                        className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 cursor-pointer"
                                                                    />
                                                                    {feat.value_type === 'limit' && cell.is_enabled && (
                                                                        <input
                                                                            type="number"
                                                                            min="0"
                                                                            dir="ltr"
                                                                            value={cell.limit_value ?? ''}
                                                                            onChange={(e) =>
                                                                                updateMatrixCell(tier.id, feat.id, {
                                                                                    limit_value: e.target.value,
                                                                                })
                                                                            }
                                                                            placeholder="∞"
                                                                            className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-center text-[11px] font-mono text-slate-900 dark:text-slate-100"
                                                                        />
                                                                    )}
                                                                </div>
                                                            )}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
