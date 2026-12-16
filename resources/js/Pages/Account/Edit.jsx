import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    Award,
    BookOpen,
    Camera,
    CheckCircle2,
    Crop,
    Crown,
    Eye,
    EyeOff,
    GraduationCap,
    KeyRound,
    Lock,
    Save,
    ShieldCheck,
    Sparkles,
    Trash2,
    User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import AvatarCropModal from '../../Components/Account/AvatarCropModal';
import QrCodeSvg from '../../Components/QrCodeSvg';
import { useConfirm } from '../../Contexts/FeedbackContext';
import { usePreferences } from '../../Contexts/PreferencesContext';
import AppLayout from '../../Layouts/AppLayout';

export default function AccountEdit({
    account,
    connectedProviders = [],
    accountStats = {},
    twoFactor = {},
    loginHistories = [],
    subscriptionOverview = {},
}) {
    const { t, locale } = usePreferences();
    const confirm = useConfirm();

    const [previewUrl, setPreviewUrl] = useState(null);
    const [cropSourceUrl, setCropSourceUrl] = useState(null);
    const [cropFileName, setCropFileName] = useState('avatar.webp');
    const [showCropModal, setShowCropModal] = useState(false);
    const [showPasswords, setShowPasswords] = useState(false);

    const profileForm = useForm({
        name: account.name ?? '',
        email: account.email ?? '',
        headline: account.headline ?? '',
        avatar: null,
    });

    const passwordForm = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const tfaConfirmForm = useForm({
        code: '',
    });

    const tfaDisableForm = useForm({
        current_password: '',
    });

    useEffect(() => {
        return () => {
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    useEffect(() => {
        return () => {
            if (cropSourceUrl) {
                URL.revokeObjectURL(cropSourceUrl);
            }
        };
    }, [cropSourceUrl]);

    const handleAvatarChange = (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (cropSourceUrl) {
            URL.revokeObjectURL(cropSourceUrl);
        }
        setCropSourceUrl(URL.createObjectURL(file));
        setCropFileName(file.name || 'avatar.webp');
        setShowCropModal(true);
    };

    const handleApplyCrop = (croppedFile) => {
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
        }
        setPreviewUrl(URL.createObjectURL(croppedFile));
        profileForm.setData('avatar', croppedFile);
        setShowCropModal(false);
    };

    const handleCancelCrop = () => {
        setShowCropModal(false);
        if (!previewUrl && cropSourceUrl) {
            URL.revokeObjectURL(cropSourceUrl);
            setCropSourceUrl(null);
        }
    };

    const submitProfile = (e) => {
        e.preventDefault();
        profileForm.post('/account/profile', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setPreviewUrl(null);
                setCropSourceUrl(null);
                profileForm.setData('avatar', null);
            },
        });
    };

    const removeAvatar = async () => {
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
            if (cropSourceUrl) {
                URL.revokeObjectURL(cropSourceUrl);
                setCropSourceUrl(null);
            }
            profileForm.setData('avatar', null);
            return;
        }
        const ok = await confirm({
            title: t('confirm.delete_title'),
            message: t('account.remove_avatar_confirm'),
            tone: 'danger',
        });
        if (ok) {
            router.delete('/account/avatar', { preserveScroll: true });
        }
    };

    const submitPassword = (e) => {
        e.preventDefault();
        passwordForm.put('/account/password', {
            preserveScroll: true,
            onSuccess: () => passwordForm.reset(),
        });
    };

    const currentSub = subscriptionOverview?.current ?? {};
    const currentTier = currentSub?.tier ?? null;
    const isProPlan = Boolean(currentSub?.is_pro);
    const subUsage = subscriptionOverview?.usage ?? {};
    const subFeatures = subscriptionOverview?.features ?? [];
    const availableTiers = subscriptionOverview?.available_tiers ?? [];
    const currentTierName = currentTier
        ? locale === 'ar'
            ? currentTier.name_ar || currentTier.name_en
            : currentTier.name_en || currentTier.name_ar
        : t('account.plan_free_default');

    const formatPlanPrice = (amount, currency) => {
        const num = Number(amount || 0);
        if (num <= 0) {
            return t('admin.sub_free_price');
        }
        return `${currency} ${num % 1 === 0 ? num.toFixed(0) : num.toFixed(2)}`;
    };

    const displayedAvatar = previewUrl || account.avatar_url;

    const inputClass =
        'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

    return (
        <AppLayout>
            <Head title={t('account.title')} />

            <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
                {/* Back & Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <Link
                            href="/"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        >
                            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                            {t('results.back_catalog')}
                        </Link>
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
                            {t('account.heading')}
                        </h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{t('account.sub')}</p>
                    </div>
                </div>

                {/* Top Summary Strip */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                    <div className="flex items-center gap-4 min-w-0">
                        <div className="relative h-16 w-16 rounded-2xl overflow-hidden bg-indigo-100 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-2xl font-extrabold shrink-0 border border-slate-200 dark:border-slate-700">
                            {displayedAvatar ? (
                                <img
                                    src={displayedAvatar}
                                    alt={account.name}
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                account.name?.charAt(0)?.toUpperCase() ?? 'U'
                            )}
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                                    {account.name}
                                </h2>
                                <span className="rounded-full bg-indigo-50 dark:bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                                    {t(`role.${account.role}`)}
                                </span>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5" dir="ltr">
                                {account.email}
                            </div>
                            {account.headline && (
                                <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                                    {account.headline}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="w-full sm:w-auto grid grid-cols-3 gap-2 sm:gap-3">
                        <div className="min-w-0 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-2.5 sm:px-3.5 py-2.5 text-center border border-slate-100 dark:border-slate-800">
                            <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400 mx-auto mb-1" />
                            <div className="text-base font-extrabold text-slate-900 dark:text-white">
                                {accountStats.passed_attempts ?? 0}/{accountStats.completed_attempts ?? 0}
                            </div>
                            <div className="text-[10px] leading-tight break-words text-slate-500 dark:text-slate-400">
                                {t('account.stat_passed')}
                            </div>
                        </div>

                        <div className="min-w-0 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-2.5 sm:px-3.5 py-2.5 text-center border border-slate-100 dark:border-slate-800">
                            <GraduationCap className="h-4 w-4 text-indigo-600 dark:text-indigo-400 mx-auto mb-1" />
                            <div className="text-base font-extrabold text-slate-900 dark:text-white">
                                {accountStats.enrolled_groups ?? 0}
                            </div>
                            <div className="text-[10px] leading-tight break-words text-slate-500 dark:text-slate-400">
                                {t('groups.title')}
                            </div>
                        </div>

                        <div className="min-w-0 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-2.5 sm:px-3.5 py-2.5 text-center border border-slate-100 dark:border-slate-800">
                            <BookOpen className="h-4 w-4 text-cyan-600 dark:text-cyan-400 mx-auto mb-1" />
                            <div className="text-base font-extrabold text-slate-900 dark:text-white">
                                {accountStats.created_exams ?? 0}
                            </div>
                            <div className="text-[10px] leading-tight break-words text-slate-500 dark:text-slate-400">
                                {t('account.stat_exams')}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid lg:grid-cols-12 gap-6">
                    {/* Profile & Avatar Form */}
                    <form
                        onSubmit={submitProfile}
                        className="lg:col-span-7 min-w-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5"
                    >
                        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                            <User className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                            <div>
                                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                    {t('account.profile_section')}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('account.profile_sub')}
                                </p>
                            </div>
                        </div>

                        {/* Avatar Upload Row */}
                        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4">
                            <div className="h-16 w-16 rounded-2xl overflow-hidden bg-indigo-100 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-xl font-extrabold shrink-0 border border-slate-200 dark:border-slate-700">
                                {displayedAvatar ? (
                                    <img
                                        src={displayedAvatar}
                                        alt={account.name}
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    account.name?.charAt(0)?.toUpperCase() ?? 'U'
                                )}
                            </div>

                            <div className="space-y-2 flex-1 min-w-[200px]">
                                <div className="flex flex-wrap items-center gap-2">
                                    <label className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer">
                                        <Camera className="h-3.5 w-3.5" />
                                        {t('account.upload_avatar')}
                                        <input
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp"
                                            onChange={handleAvatarChange}
                                            className="hidden"
                                        />
                                    </label>

                                    {cropSourceUrl && (
                                        <button
                                            type="button"
                                            onClick={() => setShowCropModal(true)}
                                            className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                                        >
                                            <Crop className="h-3.5 w-3.5" />
                                            {t('account.crop_adjust')}
                                        </button>
                                    )}

                                    {displayedAvatar && (
                                        <button
                                            type="button"
                                            onClick={removeAvatar}
                                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                            {t('account.remove_avatar')}
                                        </button>
                                    )}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {t('account.avatar_hint')}
                                </p>
                                {profileForm.errors.avatar && (
                                    <p className="text-xs text-rose-600">{profileForm.errors.avatar}</p>
                                )}
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('auth.full_name')}
                            </label>
                            <input
                                type="text"
                                value={profileForm.data.name}
                                onChange={(e) => profileForm.setData('name', e.target.value)}
                                className={inputClass}
                                required
                            />
                            {profileForm.errors.name && (
                                <p className="text-xs text-rose-600 mt-1">{profileForm.errors.name}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('auth.email')}
                            </label>
                            <input
                                type="email"
                                dir="ltr"
                                value={profileForm.data.email}
                                onChange={(e) => profileForm.setData('email', e.target.value)}
                                className={inputClass}
                                required
                            />
                            {profileForm.errors.email && (
                                <p className="text-xs text-rose-600 mt-1">{profileForm.errors.email}</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                {t('auth.headline_optional')}
                            </label>
                            <input
                                type="text"
                                value={profileForm.data.headline}
                                onChange={(e) => profileForm.setData('headline', e.target.value)}
                                className={inputClass}
                                placeholder={t('auth.headline_placeholder')}
                            />
                            {profileForm.errors.headline && (
                                <p className="text-xs text-rose-600 mt-1">{profileForm.errors.headline}</p>
                            )}
                        </div>

                        <div className="flex items-center justify-end pt-2">
                            <button
                                type="submit"
                                disabled={profileForm.processing}
                                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                            >
                                <Save className="h-4 w-4" />
                                {t('account.save_profile')}
                            </button>
                        </div>
                    </form>

                    {/* Password & Security Column */}
                    <div className="lg:col-span-5 min-w-0 space-y-6">
                        <form
                            onSubmit={submitPassword}
                            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4"
                        >
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                                <div className="flex items-center gap-2">
                                    <KeyRound className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                    <div>
                                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                            {t('account.password_section')}
                                        </h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            {t('account.password_sub')}
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setShowPasswords((p) => !p)}
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                                    title={showPasswords ? t('account.hide_passwords') : t('account.show_passwords')}
                                >
                                    {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('account.current_password')}
                                </label>
                                <input
                                    type={showPasswords ? 'text' : 'password'}
                                    value={passwordForm.data.current_password}
                                    onChange={(e) => passwordForm.setData('current_password', e.target.value)}
                                    className={inputClass}
                                    required
                                />
                                {passwordForm.errors.current_password && (
                                    <p className="text-xs text-rose-600 mt-1">
                                        {passwordForm.errors.current_password}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('account.new_password')}
                                </label>
                                <input
                                    type={showPasswords ? 'text' : 'password'}
                                    value={passwordForm.data.password}
                                    onChange={(e) => passwordForm.setData('password', e.target.value)}
                                    className={inputClass}
                                    minLength={8}
                                    required
                                />
                                {passwordForm.errors.password && (
                                    <p className="text-xs text-rose-600 mt-1">{passwordForm.errors.password}</p>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    {t('auth.confirm_password')}
                                </label>
                                <input
                                    type={showPasswords ? 'text' : 'password'}
                                    value={passwordForm.data.password_confirmation}
                                    onChange={(e) => passwordForm.setData('password_confirmation', e.target.value)}
                                    className={inputClass}
                                    minLength={8}
                                    required
                                />
                            </div>

                            <div className="flex items-center justify-end pt-2">
                                <button
                                    type="submit"
                                    disabled={passwordForm.processing}
                                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                                >
                                    <ShieldCheck className="h-4 w-4" />
                                    {t('account.update_password')}
                                </button>
                            </div>
                        </form>

                        {/* Two-Factor Authentication */}
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                        <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                                        {t('account.tfa_title')}
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {t('account.tfa_sub')}
                                    </p>
                                </div>
                                <span
                                    className={`inline-flex rounded-full px-3 py-1 text-[11px] font-bold ${
                                        twoFactor.enabled
                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                    }`}
                                >
                                    {twoFactor.enabled ? t('account.tfa_enabled') : t('account.tfa_disabled')}
                                </span>
                            </div>

                            {Array.isArray(twoFactor.just_recovery_codes) && twoFactor.just_recovery_codes.length > 0 && (
                                <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-2">
                                    <div className="text-xs font-bold text-amber-800 dark:text-amber-200">
                                        {t('account.tfa_recovery_notice')}
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" dir="ltr">
                                        {twoFactor.just_recovery_codes.map((code) => (
                                            <code
                                                key={code}
                                                className="rounded-lg bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-800/60 px-2.5 py-1 text-center font-mono text-xs font-bold text-slate-900 dark:text-white"
                                            >
                                                {code}
                                            </code>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {twoFactor.enabled ? (
                                <form
                                    onSubmit={async (e) => {
                                        e.preventDefault();
                                        const ok = await confirm({
                                            title: t('confirm.action_title'),
                                            message: t('account.tfa_disable_confirm'),
                                            tone: 'warning',
                                        });
                                        if (ok) {
                                            tfaDisableForm.delete('/account/two-factor', { preserveScroll: true });
                                        }
                                    }}
                                    className="flex flex-wrap items-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800"
                                >
                                    <div className="flex-1 min-w-[200px]">
                                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            {t('account.current_password')}
                                        </label>
                                        <input
                                            type="password"
                                            value={tfaDisableForm.data.current_password}
                                            onChange={(e) => tfaDisableForm.setData('current_password', e.target.value)}
                                            className={inputClass}
                                            required
                                        />
                                        {tfaDisableForm.errors.current_password && (
                                            <p className="text-xs text-rose-600 mt-1">
                                                {tfaDisableForm.errors.current_password}
                                            </p>
                                        )}
                                    </div>
                                    <button
                                        type="submit"
                                        disabled={tfaDisableForm.processing}
                                        className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer"
                                    >
                                        {t('account.tfa_disable_btn')}
                                    </button>
                                </form>
                            ) : twoFactor.pending_uri ? (
                                <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-4">
                                    <div className="flex flex-col sm:flex-row items-center gap-5">
                                        <div className="rounded-xl bg-white p-2 shadow-sm shrink-0">
                                            <QrCodeSvg value={twoFactor.pending_uri} size={136} />
                                        </div>
                                        <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                                            <p className="font-semibold text-slate-900 dark:text-white">
                                                {t('account.tfa_scan_step')}
                                            </p>
                                            <div className="font-mono text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 select-all" dir="ltr">
                                                {twoFactor.pending_secret}
                                            </div>
                                        </div>
                                    </div>
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            tfaConfirmForm.post('/account/two-factor/confirm', {
                                                preserveScroll: true,
                                                onSuccess: () => tfaConfirmForm.reset(),
                                            });
                                        }}
                                        className="flex flex-wrap items-end gap-3"
                                    >
                                        <div className="flex-1 min-w-[180px]">
                                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                                {t('auth.tfa_code_label')}
                                            </label>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                value={tfaConfirmForm.data.code}
                                                onChange={(e) => tfaConfirmForm.setData('code', e.target.value)}
                                                placeholder="123456"
                                                dir="ltr"
                                                className={`${inputClass} font-mono`}
                                                required
                                            />
                                            {tfaConfirmForm.errors.two_factor_code && (
                                                <p className="text-xs text-rose-600 mt-1">
                                                    {tfaConfirmForm.errors.two_factor_code}
                                                </p>
                                            )}
                                        </div>
                                        <button
                                            type="submit"
                                            disabled={tfaConfirmForm.processing}
                                            className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                                        >
                                            {t('account.tfa_confirm_btn')}
                                        </button>
                                    </form>
                                </div>
                            ) : (
                                <div>
                                    <button
                                        type="button"
                                        onClick={() => router.post('/account/two-factor/setup', {}, { preserveScroll: true })}
                                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                                    >
                                        <ShieldCheck className="h-4 w-4" />
                                        <span>{t('account.tfa_enable_btn')}</span>
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Recent Login History */}
                        {loginHistories.length > 0 && (
                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                    {t('account.login_history_title')}
                                </h3>
                                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {loginHistories.slice(0, 8).map((log) => (
                                        <div key={log.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                                            <div className="min-w-0">
                                                <div className="font-mono text-[11px] text-slate-700 dark:text-slate-200" dir="ltr">
                                                    {log.ip_address || '127.0.0.1'}
                                                </div>
                                                <div className="text-[11px] text-slate-400 truncate max-w-[160px] sm:max-w-xs" dir="ltr">
                                                    {log.user_agent || 'Browser session'}
                                                </div>
                                            </div>
                                            <div className="text-end shrink-0">
                                                <span
                                                    className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                        log.status === 'success'
                                                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                            : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                                    }`}
                                                >
                                                    {t(`security.login_status_${log.status}`) || log.status}
                                                </span>
                                                <div className="text-[10px] font-mono text-slate-400 mt-0.5" dir="ltr">
                                                    {log.logged_in_at
                                                        ? new Date(log.logged_in_at).toLocaleString(
                                                              locale === 'ar' ? 'ar-EG' : 'en-US'
                                                          )
                                                        : ''}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Linked Social Logins */}
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                {t('account.connected_title')}
                            </h3>
                            {connectedProviders.length === 0 ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {t('account.connected_none')}
                                </p>
                            ) : (
                                <div className="flex flex-wrap gap-2">
                                    {connectedProviders.map((provider) => (
                                        <span
                                            key={provider}
                                            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 capitalize"
                                        >
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            {provider}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Subscription Plan, Usage & Entitlements */}
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                        <div className="flex items-start gap-3">
                            <span
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
                                    isProPlan
                                        ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                            >
                                <Crown className="h-5 w-5" />
                            </span>
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                        {t('account.plan_section')}
                                    </h2>
                                    <span
                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                                            isProPlan
                                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                        }`}
                                    >
                                        {isProPlan ? t('account.plan_pro_badge') : t('account.plan_free_badge')}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {t('account.plan_sub')}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <div className="text-start sm:text-end">
                                <div className="text-sm font-extrabold text-indigo-700 dark:text-indigo-300">
                                    {currentTierName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    {currentTier?.expires_at
                                        ? t('account.plan_expires', {
                                              date: new Date(currentTier.expires_at).toLocaleDateString(
                                                  locale === 'ar' ? 'ar-EG' : 'en-US'
                                              ),
                                          })
                                        : t('account.plan_no_expiry')}
                                </div>
                            </div>
                            <Link
                                href="/subscription"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95"
                            >
                                <Crown className="h-3.5 w-3.5" />
                                <span>{t('subscription.manage_plans_btn')}</span>
                            </Link>
                        </div>
                    </div>

                    {/* Monthly Quotas */}
                    <div className="space-y-3">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {t('account.plan_quota_heading')}
                        </h3>
                        <div className="grid sm:grid-cols-2 gap-4">
                            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                        <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                        {t('account.plan_ai_used')}
                                    </span>
                                    <span className="font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                                        {subUsage.ai_month_used ?? 0} /{' '}
                                        {subUsage.ai_monthly_limit !== null && subUsage.ai_monthly_limit !== undefined
                                            ? subUsage.ai_monthly_limit
                                            : t('account.plan_unlimited')}
                                    </span>
                                </div>
                                {subUsage.ai_monthly_limit > 0 && (
                                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all"
                                            style={{
                                                width: `${Math.min(
                                                    100,
                                                    Math.round(
                                                        ((subUsage.ai_month_used ?? 0) / subUsage.ai_monthly_limit) *
                                                            100
                                                    )
                                                )}%`,
                                            }}
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                        <GraduationCap className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                        {t('account.plan_practice_used')}
                                    </span>
                                    <span className="font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                                        {subUsage.practice_30d_used ?? 0} /{' '}
                                        {subUsage.unlimited_practice || !subUsage.practice_limit
                                            ? t('account.plan_unlimited')
                                            : subUsage.practice_limit}
                                    </span>
                                </div>
                                {!subUsage.unlimited_practice && subUsage.practice_limit > 0 && (
                                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all"
                                            style={{
                                                width: `${Math.min(
                                                    100,
                                                    Math.round(
                                                        ((subUsage.practice_30d_used ?? 0) / subUsage.practice_limit) *
                                                            100
                                                    )
                                                )}%`,
                                            }}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Feature Capabilities */}
                    {subFeatures.length > 0 && (
                        <div className="space-y-3">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                {t('account.plan_features_heading')}
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {subFeatures.map((feat) => {
                                    const label =
                                        locale === 'ar' ? feat.name_ar || feat.name_en : feat.name_en || feat.name_ar;
                                    return (
                                        <div
                                            key={feat.key}
                                            className={`flex items-center justify-between gap-2 min-w-0 overflow-hidden rounded-xl border px-3 py-2 text-xs ${
                                                feat.enabled
                                                    ? 'border-emerald-200/80 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/25 text-slate-800 dark:text-slate-100'
                                                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 text-slate-500 dark:text-slate-400'
                                            }`}
                                        >
                                            <span className="flex items-center gap-2 min-w-0">
                                                {feat.enabled ? (
                                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                                ) : (
                                                    <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                                )}
                                                <span className="truncate font-medium">{label}</span>
                                            </span>
                                            {feat.enabled && feat.value_type === 'limit' && feat.limit_value !== null && (
                                                <span
                                                    className="rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10px] font-mono font-bold shrink-0"
                                                    dir="ltr"
                                                >
                                                    {feat.limit_value}
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Available Plans Comparison */}
                    {availableTiers.length > 0 && (
                        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    {t('account.plan_compare_heading')}
                                </h3>
                                <Link
                                    href="/subscription"
                                    className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                                >
                                    {t('subscription.manage_plans_btn')}
                                </Link>
                            </div>

                            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {availableTiers.map((tier) => {
                                    const isCurrent = currentTier?.id === tier.id;
                                    const tierTitle =
                                        locale === 'ar' ? tier.name_ar || tier.name_en : tier.name_en || tier.name_ar;
                                    const tierDesc =
                                        locale === 'ar'
                                            ? tier.description_ar || tier.description_en
                                            : tier.description_en || tier.description_ar;
                                    return (
                                        <div
                                            key={tier.id}
                                            className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                                                isCurrent
                                                    ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/25 ring-1 ring-indigo-500/20'
                                                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/35'
                                            }`}
                                        >
                                            <div className="space-y-2">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="font-bold text-sm text-slate-900 dark:text-white">
                                                        {tierTitle}
                                                    </span>
                                                    {isCurrent ? (
                                                        <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                                            {t('account.plan_current_badge')}
                                                        </span>
                                                    ) : tier.is_pro ? (
                                                        <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                                            {t('account.plan_pro_badge')}
                                                        </span>
                                                    ) : null}
                                                </div>
                                                {tierDesc && (
                                                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                                        {tierDesc}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex items-baseline justify-between gap-2">
                                                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                                                    <span dir="ltr">{formatPlanPrice(tier.price_monthly, tier.currency)}</span>
                                                    {tier.price_monthly > 0 && (
                                                        <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                                            {t('account.plan_per_month')}
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                                    {t('account.plan_features_count', {
                                                        count: tier.enabled_features_count ?? 0,
                                                    })}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </section>
            </div>
            {showCropModal && cropSourceUrl && (
                <AvatarCropModal
                    src={cropSourceUrl}
                    fileName={cropFileName}
                    onCancel={handleCancelCrop}
                    onApply={handleApplyCrop}
                />
            )}
        </AppLayout>
    );
}
