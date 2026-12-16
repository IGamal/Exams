/**
 * Copy text to the clipboard using the async Clipboard API when available,
 * falling back to a temporary textarea + execCommand for non-HTTPS or mobile webview contexts.
 */
export async function copyTextToClipboard(value) {
    if (value === null || value === undefined || value === '' || typeof window === 'undefined') {
        return false;
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(String(value));
            return true;
        } catch {
            // Fall through to temporary textarea fallback.
        }
    }

    if (typeof document === 'undefined') {
        return false;
    }

    try {
        const textarea = document.createElement('textarea');
        textarea.value = String(value);
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        const copied = document.execCommand('copy');
        document.body.removeChild(textarea);
        return copied;
    } catch {
        return false;
    }
}
