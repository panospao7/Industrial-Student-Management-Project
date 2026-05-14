import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

/**
 * AuthCallback component - handles the OAuth redirect from backend.
 * Extracts the token from URL params and stores it in localStorage.
 */
const AuthCallback = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const [error, setError] = useState(null);

    const fetchUserAndRedirect = useCallback(async (token) => {
        try {
            const apiBaseUrl = process.env.REACT_APP_API_BASE_URL || 'http://localhost:8000';
            const response = await fetch(`${apiBaseUrl}/api/user`, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Accept': 'application/json',
                },
            });

            if (response.ok) {
                const user = await response.json();
                localStorage.setItem('user', JSON.stringify(user));
                localStorage.setItem('user_role', user.role || 'STUDENT');

                // Role-based redirect
                if (user.role === 'STUDENT') {
                    navigate('/student');
                } else {
                    // ADMIN gets the main dashboard
                    navigate('/');
                }
            } else {
                setError('Failed to fetch user information.');
                localStorage.removeItem('auth_token');
                setTimeout(() => navigate('/login'), 3000);
            }
        } catch (err) {
            console.error('Error fetching user:', err);
            setError('Failed to complete authentication.');
            localStorage.removeItem('auth_token');
            setTimeout(() => navigate('/login'), 3000);
        }
    }, [navigate]);

    useEffect(() => {
        const token = searchParams.get('token');
        const errorParam = searchParams.get('error');

        if (errorParam) {
            // Handle error from backend
            const errorMessages = {
                'google_auth_failed': 'Google authentication failed. Please try again.',
                'account_suspended': 'Your account has been suspended. Please contact an administrator.',
            };
            setError(errorMessages[errorParam] || 'An error occurred during login.');
            setTimeout(() => navigate('/login'), 3000);
            return;
        }

        if (token) {
            // Store the token
            localStorage.setItem('auth_token', token);

            // Fetch user info to determine where to redirect
            fetchUserAndRedirect(token);
        } else {
            // No token and no error - something went wrong
            setError('No authentication token received.');
            setTimeout(() => navigate('/login'), 3000);
        }
    }, [searchParams, navigate, fetchUserAndRedirect]);

    return (
        <div style={styles.container}>
            <div style={styles.card}>
                {error ? (
                    <>
                        <div style={styles.errorIcon}>
                            <svg style={{ width: 48, height: 48 }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                        </div>
                        <p style={styles.errorText}>{error}</p>
                        <p style={styles.redirectText}>Redirecting to login...</p>
                    </>
                ) : (
                    <>
                        <div style={styles.spinner}></div>
                        <p style={styles.loadingText}>Completing sign in...</p>
                        <p style={styles.waitText}>Please wait</p>
                    </>
                )}
            </div>
            <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
        </div>
    );
};

const styles = {
    container: {
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)',
    },
    card: {
        background: 'rgba(255, 255, 255, 0.05)',
        backdropFilter: 'blur(10px)',
        borderRadius: '1rem',
        padding: '2.5rem',
        textAlign: 'center',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        minWidth: '300px',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
    },
    errorIcon: {
        color: 'var(--color-danger)',
        marginBottom: '1rem',
    },
    errorText: {
        color: 'var(--color-text-primary)',
        fontSize: '1.125rem',
        marginBottom: '0.5rem',
    },
    redirectText: {
        color: 'var(--color-text-secondary)',
        fontSize: '0.875rem',
    },
    spinner: {
        width: 48,
        height: 48,
        border: '3px solid rgba(255, 255, 255, 0.1)',
        borderTop: '3px solid var(--color-accent)',
        borderRadius: '50%',
        margin: '0 auto 1rem',
        animation: 'spin 1s linear infinite',
    },
    loadingText: {
        color: 'var(--color-text-primary)',
        fontSize: '1.125rem',
        marginBottom: '0.5rem',
        fontWeight: 600,
    },
    waitText: {
        color: 'var(--color-text-secondary)',
        fontSize: '0.875rem',
    },
};

export default AuthCallback;
