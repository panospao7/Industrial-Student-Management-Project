import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import SessionManager from './SessionManager';

// ---- Mocks ----
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

const mockResetTimer = jest.fn();
jest.mock('../hooks/useInactivityTimeout', () => {
  const mock = jest.fn(() => ({ resetTimer: mockResetTimer }));
  return mock;
});
const useInactivityTimeout = require('../hooks/useInactivityTimeout');

// ---- Helpers ----
const createFetchResponse = (ok, data = {}) => ({
  ok,
  json: () => Promise.resolve(data),
});

const renderSessionManager = async (props = {}) => {
  let result;
  await act(async () => {
    result = render(
      <SessionManager onLogout={props.onLogout || jest.fn()} {...props}>
        <div data-testid="child-content">Protected content</div>
      </SessionManager>,
    );
  });
  return result;
};

describe('SessionManager', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    localStorage.clear();
    // Default: user is authenticated and session is valid
    localStorage.setItem('auth_token', 'valid-token');
    localStorage.setItem('user', JSON.stringify({ role: 'ADMIN' }));
    localStorage.setItem('last_activity', Date.now().toString());
    global.fetch = jest.fn().mockResolvedValue(
      createFetchResponse(true, { role: 'ADMIN', email: 'admin@test.com' }),
    );
    // Default useInactivityTimeout mock — capture the callback and options
    useInactivityTimeout.mockImplementation((cb, timeout, options) => {
      useInactivityTimeout._lastCallback = cb;
      useInactivityTimeout._lastOptions = options || {};
      return { resetTimer: mockResetTimer };
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    delete global.fetch;
  });

  test('renders children', async () => {
    await renderSessionManager();

    expect(screen.getByTestId('child-content')).toBeInTheDocument();
    expect(screen.getByText('Protected content')).toBeInTheDocument();
  });

  test('validates session on mount and keeps user if token is valid', async () => {
    await renderSessionManager();

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/user'),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer valid-token',
        }),
      }),
    );
    // Should not navigate away
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test('redirects to login when no auth_token on mount', async () => {
    localStorage.removeItem('auth_token');

    await renderSessionManager();

    expect(mockNavigate).toHaveBeenCalledWith('/login', { replace: true });
  });

  test('redirects to login when backend returns non-ok response', async () => {
    global.fetch.mockResolvedValue(createFetchResponse(false));

    await renderSessionManager();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/login', { replace: true });
    });
  });

  test('logout clears localStorage and navigates to login', async () => {
    const onLogout = jest.fn();
    await renderSessionManager({ onLogout });

    // Trigger inactivity timeout callback (stored during hook setup)
    await act(async () => {
      if (useInactivityTimeout._lastCallback) {
        useInactivityTimeout._lastCallback();
      }
    });

    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
    expect(localStorage.getItem('user_role')).toBeNull();
    expect(localStorage.getItem('last_activity')).toBeNull();
    expect(onLogout).toHaveBeenCalled();
  });

  test('shows warning modal when onWarning is triggered', async () => {
    await renderSessionManager();

    // Trigger the warning callback captured from the hook
    act(() => {
      useInactivityTimeout._lastOptions.onWarning();
    });

    expect(screen.getByText('Session Expiring')).toBeInTheDocument();
    expect(screen.getByText('Stay Logged In')).toBeInTheDocument();
    expect(screen.getByText('Logout Now')).toBeInTheDocument();
  });

  test('"Stay Logged In" button hides warning and resets timer', async () => {
    await renderSessionManager();

    // Trigger warning via hook callback
    act(() => {
      useInactivityTimeout._lastOptions.onWarning();
    });

    expect(screen.getByText('Session Expiring')).toBeInTheDocument();

    // Click "Stay Logged In"
    act(() => {
      screen.getByText('Stay Logged In').click();
    });

    expect(screen.queryByText('Session Expiring')).not.toBeInTheDocument();
    expect(mockResetTimer).toHaveBeenCalled();
  });

  test('"Logout Now" button triggers logout', async () => {
    const onLogout = jest.fn();
    await renderSessionManager({ onLogout });

    // Trigger warning via hook callback
    act(() => {
      useInactivityTimeout._lastOptions.onWarning();
    });

    expect(screen.getByText('Session Expiring')).toBeInTheDocument();

    // Click "Logout Now"
    act(() => {
      screen.getByText('Logout Now').click();
    });

    expect(onLogout).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/login', { replace: true });
  });

  test('redirects when last_activity exceeds timeout threshold', async () => {
    // Set last_activity to over 10 minutes ago
    localStorage.setItem('last_activity', (Date.now() - 11 * 60 * 1000).toString());

    await renderSessionManager();

    expect(mockNavigate).toHaveBeenCalledWith(
      expect.stringContaining('/login'),
      expect.anything(),
    );
  });
});
