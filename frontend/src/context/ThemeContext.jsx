import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';

const ThemeContext = createContext(null);

const DEFAULT_SETTINGS = {
    theme: 'system', // 'light', 'dark', or 'system'
    fontSize: 'large', // 'small', 'medium', 'large', 'x-large'
    reducedMotion: false,
    highContrast: false,
};

const STORAGE_KEY = 'user_settings';

export const ThemeProvider = ({ children }) => {
    const [settings, setSettings] = useState(() => {
        // Load settings from localStorage on mount
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                const parsed = JSON.parse(stored);
                return { ...DEFAULT_SETTINGS, ...parsed };
            }
        } catch (error) {
            console.error('Failed to load settings from localStorage:', error);
        }
        return DEFAULT_SETTINGS;
    });

    const [resolvedTheme, setResolvedTheme] = useState('light');

    // Detect system theme preference
    const getSystemTheme = useCallback(() => {
        if (typeof window !== 'undefined' && window.matchMedia) {
            return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        }
        return 'light';
    }, []);

    // Resolve the actual theme to apply (handle 'system' option)
    const resolveTheme = useCallback(() => {
        if (settings.theme === 'system') {
            return getSystemTheme();
        }
        return settings.theme;
    }, [settings.theme, getSystemTheme]);

    // Apply settings to document
    const applySettings = useCallback(() => {
        const theme = resolveTheme();
        setResolvedTheme(theme);

        const root = document.documentElement;

        // Apply theme
        root.setAttribute('data-theme', theme);

        // Apply font size
        root.setAttribute('data-font-size', settings.fontSize);

        // Apply reduced motion
        if (settings.reducedMotion) {
            root.classList.add('reduced-motion');
        } else {
            root.classList.remove('reduced-motion');
        }

        // Apply high contrast
        if (settings.highContrast) {
            root.classList.add('high-contrast');
        } else {
            root.classList.remove('high-contrast');
        }
    }, [settings, resolveTheme]);

    // Apply settings whenever they change
    useEffect(() => {
        applySettings();
    }, [applySettings]);

    // Listen for system theme changes when theme is set to 'system'
    useEffect(() => {
        if (settings.theme !== 'system') return;

        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = () => {
            applySettings();
        };

        // Modern browsers
        if (mediaQuery.addEventListener) {
            mediaQuery.addEventListener('change', handleChange);
            return () => mediaQuery.removeEventListener('change', handleChange);
        }
        // Older browsers
        else if (mediaQuery.addListener) {
            mediaQuery.addListener(handleChange);
            return () => mediaQuery.removeListener(handleChange);
        }
    }, [settings.theme, applySettings]);

    // Persist settings to localStorage whenever they change
    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        } catch (error) {
            console.error('Failed to save settings to localStorage:', error);
        }
    }, [settings]);

    // Update individual settings
    const updateSetting = useCallback((key, value) => {
        setSettings((prev) => ({
            ...prev,
            [key]: value,
        }));
    }, []);

    // Update multiple settings at once
    const updateSettings = useCallback((newSettings) => {
        setSettings((prev) => ({
            ...prev,
            ...newSettings,
        }));
    }, []);

    // Reset to defaults
    const resetSettings = useCallback(() => {
        setSettings(DEFAULT_SETTINGS);
    }, []);

    const value = {
        settings,
        resolvedTheme,
        updateSetting,
        updateSettings,
        resetSettings,
        // Convenience getters
        theme: settings.theme,
        fontSize: settings.fontSize,
        reducedMotion: settings.reducedMotion,
        highContrast: settings.highContrast,
    };

    return (
        <ThemeContext.Provider value={value}>
            {children}
        </ThemeContext.Provider>
    );
};

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};
