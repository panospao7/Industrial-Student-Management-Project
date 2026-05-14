import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import SettingsTab from './SettingsTab';
import { ThemeProvider } from '../../context/ThemeContext';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { adminManagementAPI } from '../../services/api';

// Map Jest's matchMedia mock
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

jest.mock('../../services/api', () => ({
  adminManagementAPI: {
    getAll: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
}));

describe('SettingsTab', () => {
  let queryClient;

  beforeEach(() => {
    localStorage.clear();
    // Setup matchMedia mock for each test
    window.matchMedia = createMatchMediaMock(false);
    queryClient = new QueryClient();
    adminManagementAPI.getAll.mockResolvedValue({ data: [] });
  });

  const customRender = (ui) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          {ui}
        </ThemeProvider>
      </QueryClientProvider>
    );
  };

  test('renders all sections correctly', () => {
    customRender(<SettingsTab />);

    // Check main heading
    expect(screen.getByText('Settings')).toBeInTheDocument();
    expect(screen.getByText(/Customize your dashboard appearance/)).toBeInTheDocument();

    // Check section headings
    expect(screen.getByText('Appearance')).toBeInTheDocument();
    expect(screen.getByText('Accessibility')).toBeInTheDocument();
  });

  test('renders theme selector buttons', () => {
    customRender(<SettingsTab />);

    expect(screen.getByText('Light')).toBeInTheDocument();
    expect(screen.getByText('Dark')).toBeInTheDocument();
    expect(screen.getByText('System')).toBeInTheDocument();
  });

  test('renders font size selector', () => {
    customRender(<SettingsTab />);

    expect(screen.getByText('Small')).toBeInTheDocument();
    expect(screen.getByText('Medium')).toBeInTheDocument();
    expect(screen.getByText('Large')).toBeInTheDocument();
    expect(screen.getByText('X-Large')).toBeInTheDocument();
  });

  test('renders accessibility toggles', () => {
    customRender(<SettingsTab />);

    expect(screen.getByText('High Contrast')).toBeInTheDocument();
    expect(screen.getByText('Reduce Motion')).toBeInTheDocument();
  });

  test('renders reset button', () => {
    customRender(<SettingsTab />);

    expect(screen.getByText('Reset to Defaults')).toBeInTheDocument();
  });

  test('theme selector changes theme', () => {
    customRender(<SettingsTab />);

    const darkButton = screen.getByText('Dark').closest('button');
    fireEvent.click(darkButton);

    // Check that the button is now active
    expect(darkButton).toHaveClass('active');

    // Check that document has dark theme applied
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  test('font size selector changes font size', () => {
    customRender(<SettingsTab />);

    const largeButton = screen.getByText('Large').closest('button');
    fireEvent.click(largeButton);

    // Check that the button is now active
    expect(largeButton).toHaveClass('active');

    // Check that document has large font size applied
    expect(document.documentElement.getAttribute('data-font-size')).toBe('large');
  });

  test('high contrast toggle works', () => {
    customRender(<SettingsTab />);

    const highContrastLabel = screen.getByText('High Contrast').closest('.settings-option');
    const checkbox = highContrastLabel.querySelector('input[type="checkbox"]');

    expect(checkbox.checked).toBe(false);

    fireEvent.click(checkbox);

    expect(checkbox.checked).toBe(true);
    expect(document.documentElement.classList.contains('high-contrast')).toBe(true);
  });

  test('reduced motion toggle works', () => {
    customRender(<SettingsTab />);

    const reducedMotionLabel = screen.getByText('Reduce Motion').closest('.settings-option');
    const checkbox = reducedMotionLabel.querySelector('input[type="checkbox"]');

    expect(checkbox.checked).toBe(false);

    fireEvent.click(checkbox);

    expect(checkbox.checked).toBe(true);
    expect(document.documentElement.classList.contains('reduced-motion')).toBe(true);
  });

  test('reset button restores defaults', () => {
    customRender(<SettingsTab />);

    // Change some settings
    const darkButton = screen.getByText('Dark').closest('button');
    fireEvent.click(darkButton);

    const smallButton = screen.getByText('Small').closest('button');
    fireEvent.click(smallButton);

    // Verify changes
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-font-size')).toBe('small');

    // Click reset
    const resetButton = screen.getByText('Reset to Defaults');
    fireEvent.click(resetButton);

    // Verify defaults (fontSize is 'large' by default now)
    expect(document.documentElement.getAttribute('data-font-size')).toBe('large');
  });

  test('settings persist to localStorage', () => {
    customRender(<SettingsTab />);

    const darkButton = screen.getByText('Dark').closest('button');
    fireEvent.click(darkButton);

    const stored = JSON.parse(localStorage.getItem('user_settings'));
    expect(stored.theme).toBe('dark');
  });

  test('loads settings from localStorage on mount', () => {
    const storedSettings = {
      theme: 'dark',
      fontSize: 'large',
      reducedMotion: true,
      highContrast: true,
    };
    localStorage.setItem('user_settings', JSON.stringify(storedSettings));

    customRender(<SettingsTab />);

    // Check that dark theme button is active
    const darkButton = screen.getByText('Dark').closest('button');
    expect(darkButton).toHaveClass('active');

    // Check that large font size button is active
    const largeButton = screen.getByText('Large').closest('button');
    expect(largeButton).toHaveClass('active');

    // Check that toggles are checked
    const highContrastLabel = screen.getByText('High Contrast').closest('.settings-option');
    const highContrastCheckbox = highContrastLabel.querySelector('input[type="checkbox"]');
    expect(highContrastCheckbox.checked).toBe(true);

    const reducedMotionLabel = screen.getByText('Reduce Motion').closest('.settings-option');
    const reducedMotionCheckbox = reducedMotionLabel.querySelector('input[type="checkbox"]');
    expect(reducedMotionCheckbox.checked).toBe(true);
  });
});
