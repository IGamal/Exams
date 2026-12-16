export function getCsrfHeaders() {
    const headers = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    };

    if (typeof document !== 'undefined') {
        // Prefer the live XSRF-TOKEN cookie (kept current across Inertia logins/session regenerations)
        // because Laravel checks X-CSRF-TOKEN first and <meta> goes stale without a full page reload.
        const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
        if (match && match[1]) {
            headers['X-XSRF-TOKEN'] = decodeURIComponent(match[1]);
        } else {
            const meta = document.querySelector('meta[name="csrf-token"]');
            if (meta?.content) {
                headers['X-CSRF-TOKEN'] = meta.content;
            }
        }
    }

    return headers;
}
