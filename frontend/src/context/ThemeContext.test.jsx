import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import { ThemeProvider, useTheme } from './ThemeContext';

// Mock matchMedia
const createMatchMediaMock = (matches = false) => jest.fn().mockImplementation((query) => ({
  matches: query === '(prefers-color-scheme: dark)' ? matches : false,
  media: query,
  onchange: null,
  addListener: jest.fn(),
  removeListener: jest.fn(),
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  dispatchEvent: jest.fn(),
}));

// Helper: renders a consumer that exposes context values via data-testid attributes
const TestConsumer = () => {
  const ctx = useTheme();
  return (
    <div>
      <span data-testid="theme">{ctx.settings.theme}</span>
      <span data-testid="resolved-theme">{ctx.resolvedTheme}</span>
      <span data-testid="font-size">{ctx.settings.fontSize}</span>
      <span data-testid="reduced-motion">{String(ctx.settings.reducedMotion)}</span>
      <span data-testid="high-contrast">{String(ctx.settings.highContrast)}</span>
      <button data-testid="set-theme-dark" onClick={() => ctx.updateSetting('theme', 'dark')}>
        Set Dark
      </button>
      <button data-testid="set-font-large" onClick={() => ctx.updateSetting('fontSize', 'large')}>
        Set Large
      </button>
      <button data-testid="toggle-reduced-motion" onClick={() => ctx.updateSetting('reducedMotion', !ctx.settings.reducedMotion)}>
        Toggle Reduced Motion
      </button>
      <button data-testid="toggle-high-contrast" onClick={() => ctx.updateSetting('highContrast', !ctx.settings.highContrast)}>
        Toggle High Contrast
      </button>
      <button data-testid="reset" onClick={ctx.resetSettings}>
        Reset
      </button>
    </div>
  );
};

describe('ThemeContext', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    // Reset document.documentElement attributes
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-font-size');
    document.documentElement.classList.remove('reduced-motion', 'high-contrast');
    // Setup matchMedia mock for each test
    window.matchMedia = createMatchMediaMock(false);
  });

  test('loads default settings on mount', () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('theme').textContent).toBe('system');
    expect(screen.getByTestId('font-size').textContent).toBe('large');
    expect(screen.getByTestId('reduced-motion').textContent).toBe('false');
    expect(screen.getByTestId('high-contrast').textContent).toBe('false');
  });

  test('loads settings from localStorage if available', () => {
    const storedSettings = {
      theme: 'dark',
      fontSize: 'large',
      reducedMotion: true,
      highContrast: false,
    };
    localStorage.setItem('user_settings', JSON.stringify(storedSettings));

    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('theme').textContent).toBe('dark');
    expect(screen.getByTestId('font-size').textContent).toBe('large');
    expect(screen.getByTestId('reduced-motion').textContent).toBe('true');
  });

  test('updateSetting changes a single setting', () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    );

    act(() => {
      screen.getByTestId('set-theme-dark').click();
    });

    expect(screen.getByTestId('theme').textContent).toBe('dark');
    expect(screen.getByTestId('resolved-theme').textContent).toBe('dark');
  });

  test('updateSetting persists to localStorage', async () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    );

    act(() => {
      screen.getByTestId('set-font-large').click();
    });

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('user_settings'));
      expect(stored.fontSize).toBe('large');
    });
  });

  test('toggles work correctly for boolean settings', () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    );

    // Initially false
    expect(screen.getByTestId('reduced-motion').textContent).toBe('false');

    act(() => {
      screen.getByTestId('toggle-reduced-motion').click();
    });

    // Now true
    expect(screen.getByTestId('reduced-motion').textContent).toBe('true');

    act(() => {
      screen.getByTestId('toggle-reduced-motion').click();
    });

    // Back to false
    expect(screen.getByTestId('reduced-motion').textContent).toBe('false');
  });

  test('resetSettings restores defaults', () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    );

    // Change multiple settings
    act(() => {
      screen.getByTestId('set-theme-dark').click();
      screen.getByTestId('set-font-large').click();
      screen.getByTestId('toggle-reduced-motion').click();
      screen.getByTestId('toggle-high-contrast').click();
    });

    // Verify they changed
    expect(screen.getByTestId('theme').textContent).toBe('dark');
    expect(screen.getByTestId('font-size').textContent).toBe('large');
    expect(screen.getByTestId('reduced-motion').textContent).toBe('true');
    expect(screen.getByTestId('high-contrast').textContent).toBe('true');

    // Reset
    act(() => {
      screen.getByTestId('reset').click();
    });

    // Verify defaults
    expect(screen.getByTestId('theme').textContent).toBe('system');
    expect(screen.getByTestId('font-size').textContent).toBe('large');
    expect(screen.getByTestId('reduced-motion').textContent).toBe('false');
    expect(screen.getByTestId('high-contrast').textContent).toBe('false');
  });

  test('applies settings to document.documentElement', () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    );

    act(() => {
      screen.getByTestId('set-theme-dark').click();
      screen.getByTestId('set-font-large').click();
      screen.getByTestId('toggle-reduced-motion').click();
      screen.getByTestId('toggle-high-contrast').click();
    });

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-font-size')).toBe('large');
    expect(document.documentElement.classList.contains('reduced-motion')).toBe(true);
    expect(document.documentElement.classList.contains('high-contrast')).toBe(true);
  });

  test('resolves system theme to light or dark', () => {
    // Update mock to return dark mode
    window.matchMedia = createMatchMediaMock(true);

    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    );

    // Theme is 'system', so it should resolve to 'dark' based on our mock
    expect(screen.getByTestId('theme').textContent).toBe('system');
    expect(screen.getByTestId('resolved-theme').textContent).toBe('dark');
  });

  test('useTheme throws outside ThemeProvider', () => {
    // Suppress React error boundary console noise
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => {
      renderHook(() => useTheme());
    }).toThrow('useTheme must be used within a ThemeProvider');

    spy.mockRestore();
  });
});
