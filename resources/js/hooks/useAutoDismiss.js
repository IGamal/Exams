import { useEffect, useRef } from 'react';

export const ALERT_DISMISS_MS = 5000;

/**
 * Automatically invokes onDismiss after duration ms while active is truthy.
 * Stores onDismiss in a ref so parent re-renders (such as live countdown clocks)
 * do not reset the active timer; pass trigger to re-arm on repeated alerts.
 */
export function useAutoDismiss(active, onDismiss, duration = ALERT_DISMISS_MS, trigger = active) {
    const onDismissRef = useRef(onDismiss);
    onDismissRef.current = onDismiss;

    useEffect(() => {
        if (!active) {
            return undefined;
        }

        const timer = setTimeout(() => {
            onDismissRef.current?.();
        }, duration);

        return () => clearTimeout(timer);
    }, [active, duration, trigger]);
}
