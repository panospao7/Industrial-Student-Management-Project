import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useInactivityTimeout from '../hooks/useInactivityTimeout';

const SESSION_CHECK_INTERVAL = 60 * 1000;
const WARNING_BEFORE_TIMEOUT = 30 * 1000;
const INACTIVITY_TIMEOUT = 5 * 60 * 1000;

const SessionManager = ({ children, onLogout }) => {
    const navigate = useNavigate();
    const [showWarning, setShowWarning] = useState(false);
    const [countdown, setCountdown] = useState(30);

    const handleLogout = useCallback(async (silent = false) => {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user');
        localStorage.removeItem('user_role');
        localStorage.removeItem('user_name');
        localStorage.removeItem('user_email');
        localStorage.removeItem('last_activity');

        if (onLogout) {
            onLogout();
        }

        if (!silent) {
            navigate('/login?error=session_expired', { replace: true });
        } else {
            navigate('/login', { replace: true });
        }
    }, [navigate, onLogout]);

    const handleInactivityTimeout = useCallback(() => {
        setShowWarning(false);
        handleLogout();
    }, [handleLogout]);

    const handleWarning = useCallback(() => {
        setShowWarning(true);
        setCountdown(30);
    }, []);

    const { resetTimer } = useInactivityTimeout(handleInactivityTimeout, INACTIVITY_TIMEOUT, {
        warningBefore: WARNING_BEFORE_TIMEOUT,
        onWarning: handleWarning,
    });

    useEffect(() => {
        if (!showWarning) return;

        const countdownInterval = setInterval(() => {
            setCountdown((prev) => {
                if (prev <= 1) {
                    clearInterval(countdownInterval);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(countdownInterval);
    }, [showWarning]);

    const handleStayLoggedIn = useCallback(() => {
        setShowWarning(false);
        setCountdown(30);
        resetTimer();
    }, [resetTimer]);

    useEffect(() => {
        const validateSession = async () => {
            const token = localStorage.getItem('auth_token');
            if (!token) {
                navigate('/login', { replace: true });
                return;
            }

            const lastActivity = localStorage.getItem('last_activity');
            if (lastActivity) {
                const timeSinceActivity = Date.now() - parseInt(lastActivity, 10);
                if (timeSinceActivity >= INACTIVITY_TIMEOUT) {
                    handleLogout();
                    return;
                }
            }

            try {
                const apiBaseUrl = process.env.REACT_APP_API_BASE_URL || 'http://localhost:8000';
                const response = await fetch(`${apiBaseUrl}/api/user`, {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Accept': 'application/json',
                    },
                });

                if (!response.ok) {
                    if (response.status === 429 || response.status >= 500) {
                        console.warn(`Session validation returned ${response.status}, retrying later`);
                        return;
                    }
                    handleLogout(true);
                    return;
                }

                const user = await response.json();
                localStorage.setItem('user', JSON.stringify(user));
                localStorage.setItem('user_role', user.role || 'STUDENT');
            } catch (error) {
                console.error('Session validation error:', error);
                handleLogout(true);
            }
        };

        validateSession();
    }, [navigate, handleLogout]);

    useEffect(() => {
        const intervalId = setInterval(() => {
            const lastActivity = localStorage.getItem('last_activity');
            if (lastActivity) {
                const timeSinceActivity = Date.now() - parseInt(lastActivity, 10);
                if (timeSinceActivity >= INACTIVITY_TIMEOUT) {
                    handleLogout();
                }
            }
        }, SESSION_CHECK_INTERVAL);

        return () => clearInterval(intervalId);
    }, [handleLogout]);

    return (
        <>
            {children}

            {showWarning && (
                <div className="session-warning-overlay">
                    <div className="session-warning-modal" role="alertdialog" aria-modal="true" aria-label="Session expiring">
                        <h2 className="session-warning-title">Session Expiring</h2>
                        <p className="session-warning-message">
                            You will be logged out in <span className="session-warning-countdown">{countdown}</span> seconds due to inactivity.
                        </p>
                        <div className="session-warning-buttons">
                            <button onClick={handleStayLoggedIn} className="btn btn-primary session-warning-btn">
                                Stay Logged In
                            </button>
                            <button onClick={() => handleLogout(true)} className="btn btn-secondary session-warning-btn">
                                Logout Now
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default SessionManager;
