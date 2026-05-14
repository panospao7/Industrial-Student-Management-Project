import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import { AcademicYearProvider, useAcademicYear } from './AcademicYearContext';

// Mock the API module
jest.mock('../services/academicYearsAPI', () => ({
  academicYearsAPI: {
    getAll: jest.fn(),
  },
}));

const { academicYearsAPI } = require('../services/academicYearsAPI');

const MOCK_YEARS = [
  { year_id: 1, year_label: '2023-2024', is_current: false },
  { year_id: 2, year_label: '2024-2025', is_current: true },
  { year_id: 3, year_label: '2025-2026', is_current: false },
];

// Helper: renders a consumer that exposes context values via data-testid attributes
const TestConsumer = () => {
  const ctx = useAcademicYear();
  return (
    <div>
      <span data-testid="loading">{String(ctx.loading)}</span>
      <span data-testid="error">{ctx.error || ''}</span>
      <span data-testid="years-count">{ctx.years.length}</span>
      <span data-testid="current-year">{ctx.currentYear?.year_label || 'none'}</span>
      <span data-testid="current-year-id">{ctx.currentYearId ?? 'none'}</span>
      <button data-testid="refresh" onClick={ctx.refreshYears}>
        Refresh
      </button>
    </div>
  );
};

describe('AcademicYearContext', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  test('loads years and sets currentYear on mount', async () => {
    academicYearsAPI.getAll.mockResolvedValue(MOCK_YEARS);

    render(
      <AcademicYearProvider>
        <TestConsumer />
      </AcademicYearProvider>,
    );

    // Initially loading
    expect(screen.getByTestId('loading').textContent).toBe('true');

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    expect(screen.getByTestId('years-count').textContent).toBe('3');
    expect(screen.getByTestId('current-year').textContent).toBe('2024-2025');
    expect(screen.getByTestId('current-year-id').textContent).toBe('2');
  });

  test('sets error state when API call fails', async () => {
    academicYearsAPI.getAll.mockRejectedValue(new Error('Network error'));

    render(
      <AcademicYearProvider>
        <TestConsumer />
      </AcademicYearProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    expect(screen.getByTestId('error').textContent).toBe('Failed to load academic years');
    expect(screen.getByTestId('years-count').textContent).toBe('0');
  });

  test('refreshYears re-fetches data', async () => {
    academicYearsAPI.getAll.mockResolvedValue(MOCK_YEARS);

    render(
      <AcademicYearProvider>
        <TestConsumer />
      </AcademicYearProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    expect(academicYearsAPI.getAll).toHaveBeenCalledTimes(1);

    // Trigger refresh
    const updatedYears = [...MOCK_YEARS, { year_id: 4, year_label: '2026-2027', is_current: false }];
    academicYearsAPI.getAll.mockResolvedValue(updatedYears);

    await act(async () => {
      screen.getByTestId('refresh').click();
    });

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    expect(academicYearsAPI.getAll).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('years-count').textContent).toBe('4');
  });

  test('handles no current year gracefully', async () => {
    const noCurrent = MOCK_YEARS.map((y) => ({ ...y, is_current: false }));
    academicYearsAPI.getAll.mockResolvedValue(noCurrent);

    render(
      <AcademicYearProvider>
        <TestConsumer />
      </AcademicYearProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('false');
    });

    expect(screen.getByTestId('current-year').textContent).toBe('none');
  });

  test('useAcademicYear throws outside AcademicYearProvider', () => {
    // Suppress React error boundary console noise
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => {
      renderHook(() => useAcademicYear());
    }).toThrow('useAcademicYear must be used within an AcademicYearProvider');

    spy.mockRestore();
  });
});
