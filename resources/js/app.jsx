import '../css/app.css';
import { createInertiaApp } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';
import { FeedbackProvider } from './Contexts/FeedbackContext';
import { PreferencesProvider } from './Contexts/PreferencesContext';

createInertiaApp({
    title: (title) => (title ? `${title} · Adaptive Exams` : 'Adaptive Exams'),
    resolve: (name) => {
        const pages = import.meta.glob('./Pages/**/*.jsx', { eager: true });
        return pages[`./Pages/${name}.jsx`];
    },
    setup({ el, App, props }) {
        const initialSettings = props?.initialPage?.props?.siteSettings ?? {};
        createRoot(el).render(
            <PreferencesProvider initialSettings={initialSettings}>
                <FeedbackProvider>
                    <App {...props} />
                </FeedbackProvider>
            </PreferencesProvider>
        );
    },
    progress: {
        color: '#4f46e5',
    },
});
