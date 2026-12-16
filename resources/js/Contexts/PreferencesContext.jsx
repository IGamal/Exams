import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { translations } from '../i18n/translations';

const PreferencesContext = createContext(null);

export function PreferencesProvider({ children, initialSettings = {} }) {
    const [theme, setTheme] = useState(() => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem('exams_theme') || initialSettings?.default_theme || 'light';
        }
        return initialSettings?.default_theme || 'light';
    });

    const [locale, setLocale] = useState(() => {
        if (typeof window !== 'undefined') {
            return localStorage.getItem('exams_locale') || initialSettings?.default_locale || 'en';
        }
        return initialSettings?.default_locale || 'en';
    });

    useEffect(() => {
        if (typeof document === 'undefined') return;
        document.documentElement.classList.toggle('dark', theme === 'dark');
        try {
            localStorage.setItem('exams_theme', theme);
        } catch {}
    }, [theme]);

    useEffect(() => {
        if (typeof document === 'undefined') return;
        document.documentElement.lang = locale;
        document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
        try {
            localStorage.setItem('exams_locale', locale);
        } catch {}
    }, [locale]);

    const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
    const toggleLocale = () => setLocale((prev) => (prev === 'ar' ? 'en' : 'ar'));

    const t = useMemo(() => {
        return (key, params = {}) => {
            const dict = translations[locale] ?? translations.en;
            let text = dict[key] ?? translations.en[key] ?? key;
            Object.entries(params).forEach(([k, v]) => {
                text = text.replaceAll(`{${k}}`, String(v ?? ''));
            });
            return text;
        };
    }, [locale]);

    const value = useMemo(
        () => ({
            theme,
            setTheme,
            toggleTheme,
            isDark: theme === 'dark',
            locale,
            setLocale,
            toggleLocale,
            isRtl: locale === 'ar',
            t,
        }),
        [theme, locale, t]
    );

    return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
    const ctx = useContext(PreferencesContext);
    if (!ctx) {
        throw new Error('usePreferences must be used within PreferencesProvider');
    }
    return ctx;
}
