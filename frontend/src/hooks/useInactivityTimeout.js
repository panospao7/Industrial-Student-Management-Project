import { useEffect, useCallback, useRef } from 'react';

const DEFAULT_TIMEOUT = 10 * 60 * 1000; // 10 minutes

/**
 * Custom hook for handling user inactivity timeout.
 * 
 * @param {Function} onTimeout - Callback to execute when timeout occurs
 * @param {number} timeout - Timeout duration in milliseconds (default: 10 minutes)
 * @param {Object} [options] - Optional configuration
 * @param {number} [options.warningBefore] - Show warning this many ms before timeout (0 = no warning)
 * @param {Function} [options.onWarning] - Callback when warning should be shown
 * @returns {Object} - Object with resetTimer function
 */
const useInactivityTimeout = (onTimeout, timeout = DEFAULT_TIMEOUT, options = {}) => {
    const { warningBefore = 0, onWarning } = options;
    const timeoutRef = useRef(null);
    const warningRef = useRef(null);
    const onTimeoutRef = useRef(onTimeout);
    const onWarningRef = useRef(onWarning);

    // Keep refs updated
    useEffect(() => {
        onTimeoutRef.current = onTimeout;
    }, [onTimeout]);

    useEffect(() => {
        onWarningRef.current = onWarning;
    }, [onWarning]);

    // Reset the timer
    const resetTimer = useCallback(() => {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }
        if (warningRef.current) {
            clearTimeout(warningRef.current);
        }

        // Store last activity timestamp
        localStorage.setItem('last_activity', Date.now().toString());

        // Set warning timer (fires before the main timeout)
        if (warningBefore > 0 && onWarningRef.current) {
            warningRef.current = setTimeout(() => {
                onWarningRef.current();
            }, timeout - warningBefore);
        }

        // Set new timeout
        timeoutRef.current = setTimeout(() => {
            onTimeoutRef.current();
        }, timeout);
    }, [timeout, warningBefore]);

    // Setup event listeners
    useEffect(() => {
        const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];

        // Initial timer setup
        resetTimer();

        // Add event listeners
        events.forEach((event) => {
            document.addEventListener(event, resetTimer, true);
        });

        // Cleanup
        return () => {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
            }
            if (warningRef.current) {
                clearTimeout(warningRef.current);
            }
            events.forEach((event) => {
                document.removeEventListener(event, resetTimer, true);
            });
        };
    }, [resetTimer]);

    return { resetTimer };
};

export default useInactivityTimeout;
