import React from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Login page with Google Sign-In button.
 * Redirects users to the backend OAuth endpoint.
 */
const LoginPage = () => {
    const [searchParams] = useSearchParams();
    const error = searchParams.get('error');

    const handleGoogleLogin = () => {
        // Redirect to backend Google OAuth endpoint
        const apiBaseUrl = process.env.REACT_APP_API_BASE_URL || 'http://localhost:8000';
        window.location.href = `${apiBaseUrl}/api/auth/google/redirect`;
    };

    const errorMessages = {
        'google_auth_failed': 'Google authentication failed. Please try again.',
        'account_suspended': 'Your account has been suspended. Please contact an administrator.',
        'not_registered': 'Your email is not registered in the system. Please contact an administrator to be added to the student list.',
    };

    return (
        <div style={styles.container}>
            <div style={styles.card}>
                {/* Logo/Title */}
                <div style={styles.logoContainer}>
                    <div style={styles.logoIcon}>
                        <svg style={{ width: 32, height: 32, color: 'var(--color-login-text)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                        </svg>
                    </div>
                    <h1 style={styles.title}>Track Selection System</h1>
                    <p style={styles.subtitle}>Sign in to access your enrollment dashboard</p>
                </div>

                {/* Error Message */}
                {error && (
                    <div style={styles.errorBox}>
                        <svg style={{ width: 20, height: 20, marginRight: 8 }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        <span>{errorMessages[error] || 'An error occurred. Please try again.'}</span>
                    </div>
                )}

                {/* Google Sign-In Button */}
                <button onClick={handleGoogleLogin} style={styles.googleButton}>
                    <svg style={{ width: 20, height: 20 }} viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    <span>Sign in with Google</span>
                </button>

                {/* Help Text */}
                <p style={styles.helpText}>Use your registered college email to sign in</p>
            </div>

            {/* Footer */}
            <p style={styles.footer}>© CITY College, University of York</p>
        </div>
    );
};

const styles = {
    container: {
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--color-login-bg)',
        padding: '1rem',
        position: 'relative',
    },
    card: {
        background: 'var(--color-login-card-bg)',
        backdropFilter: 'blur(10px)',
        borderRadius: '1rem',
        padding: '2.5rem',
        width: '100%',
        maxWidth: '420px',
        border: '1px solid var(--color-login-card-border)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
    },
    logoContainer: {
        textAlign: 'center',
        marginBottom: '2rem',
    },
    logoIcon: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 72,
        height: 72,
        borderRadius: '1rem',
        background: 'var(--color-login-accent)',
        marginBottom: '1.25rem',
        boxShadow: '0 10px 25px -5px rgba(249, 115, 22, 0.4)',
    },
    title: {
        fontSize: '1.625rem',
        fontWeight: 700,
        color: 'var(--color-login-text)',
        marginBottom: '0.5rem',
        margin: 0,
        letterSpacing: '-0.025em',
    },
    subtitle: {
        color: 'var(--color-text-secondary)',
        fontSize: '0.9rem',
        margin: '0.5rem 0 0 0',
    },
    errorBox: {
        display: 'flex',
        alignItems: 'center',
        background: 'rgba(239, 68, 68, 0.15)',
        border: '1px solid rgba(239, 68, 68, 0.3)',
        borderRadius: '0.75rem',
        padding: '1rem',
        marginBottom: '1.5rem',
        color: 'var(--color-danger)',
        fontSize: '0.875rem',
    },
    googleButton: {
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.75rem',
        background: 'var(--color-bg-primary)',
        color: 'var(--color-text-primary)',
        fontWeight: 600,
        padding: '0.875rem 1.25rem',
        borderRadius: '0.75rem',
        border: 'none',
        cursor: 'pointer',
        fontSize: '1rem',
        transition: 'all 0.2s ease',
        boxShadow: 'var(--shadow-md)',
    },
    helpText: {
        textAlign: 'center',
        color: 'var(--color-text-muted)',
        fontSize: '0.8rem',
        marginTop: '1.5rem',
        marginBottom: 0,
    },
    footer: {
        textAlign: 'center',
        color: 'var(--color-text-muted)',
        fontSize: '0.75rem',
        marginTop: '2rem',
    },
};

export default LoginPage;
