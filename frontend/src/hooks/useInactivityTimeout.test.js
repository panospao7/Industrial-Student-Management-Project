import { renderHook, act } from '@testing-library/react';
import useInactivityTimeout from './useInactivityTimeout';

describe('useInactivityTimeout', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('calls onTimeout after the default timeout elapses', () => {
    const onTimeout = jest.fn();
    renderHook(() => useInactivityTimeout(onTimeout));

    // Should not have been called yet
    expect(onTimeout).not.toHaveBeenCalled();

    // Advance past the 10-minute default
    act(() => {
      jest.advanceTimersByTime(10 * 60 * 1000);
    });

    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  test('calls onTimeout after a custom timeout', () => {
    const onTimeout = jest.fn();
    renderHook(() => useInactivityTimeout(onTimeout, 5000));

    act(() => {
      jest.advanceTimersByTime(4999);
    });
    expect(onTimeout).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  test('resets the timer on user activity events', () => {
    const onTimeout = jest.fn();
    renderHook(() => useInactivityTimeout(onTimeout, 5000));

    // Advance partway
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(onTimeout).not.toHaveBeenCalled();

    // Simulate user activity — this should reset the timer
    act(() => {
      document.dispatchEvent(new Event('mousedown', { bubbles: true }));
    });

    // Advance another 3s — still under 5s since reset
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(onTimeout).not.toHaveBeenCalled();

    // Now advance the remaining 2s to reach 5s since last reset
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  test('stores last_activity in localStorage when timer resets', () => {
    const onTimeout = jest.fn();
    jest.spyOn(Date, 'now').mockReturnValue(1234567890);

    renderHook(() => useInactivityTimeout(onTimeout, 5000));

    expect(localStorage.getItem('last_activity')).toBe('1234567890');
  });

  test('returns resetTimer function', () => {
    const onTimeout = jest.fn();
    const { result } = renderHook(() => useInactivityTimeout(onTimeout));

    expect(typeof result.current.resetTimer).toBe('function');
  });

  test('cleans up timer and event listeners on unmount', () => {
    const onTimeout = jest.fn();
    const { unmount } = renderHook(() => useInactivityTimeout(onTimeout, 5000));

    unmount();

    // Timer should have been cleared — advancing time shouldn't fire callback
    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(onTimeout).not.toHaveBeenCalled();
  });

  test('uses latest onTimeout callback via ref', () => {
    const onTimeout1 = jest.fn();
    const onTimeout2 = jest.fn();

    const { rerender } = renderHook(
      ({ cb }) => useInactivityTimeout(cb, 5000),
      { initialProps: { cb: onTimeout1 } },
    );

    // Update the callback before the timer fires
    rerender({ cb: onTimeout2 });

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    expect(onTimeout1).not.toHaveBeenCalled();
    expect(onTimeout2).toHaveBeenCalledTimes(1);
  });

  test('calls onWarning before timeout when warningBefore is set', () => {
    const onTimeout = jest.fn();
    const onWarning = jest.fn();
    renderHook(() => useInactivityTimeout(onTimeout, 5000, { warningBefore: 2000, onWarning }));

    // Advance to warning time (5000 - 2000 = 3000ms)
    act(() => {
      jest.advanceTimersByTime(3000);
    });

    expect(onWarning).toHaveBeenCalledTimes(1);
    expect(onTimeout).not.toHaveBeenCalled();

    // Advance remaining 2000ms to trigger timeout
    act(() => {
      jest.advanceTimersByTime(2000);
    });

    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  test('warning timer resets on user activity alongside main timer', () => {
    const onTimeout = jest.fn();
    const onWarning = jest.fn();
    renderHook(() => useInactivityTimeout(onTimeout, 5000, { warningBefore: 2000, onWarning }));

    // Advance partway (2500ms — past warning time if timer hadn't reset)
    act(() => {
      jest.advanceTimersByTime(2500);
    });
    expect(onWarning).not.toHaveBeenCalled();

    // User activity resets both timers
    act(() => {
      document.dispatchEvent(new Event('mousedown', { bubbles: true }));
    });

    // Advance another 2500ms — still before warning threshold since reset
    act(() => {
      jest.advanceTimersByTime(2500);
    });
    expect(onWarning).not.toHaveBeenCalled();

    // Advance to warning threshold (500ms more = 3000ms since reset)
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(onWarning).toHaveBeenCalledTimes(1);
    expect(onTimeout).not.toHaveBeenCalled();

    // Advance remaining 2000ms to trigger timeout
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  test('does not call onWarning when warningBefore is 0', () => {
    const onTimeout = jest.fn();
    const onWarning = jest.fn();
    renderHook(() => useInactivityTimeout(onTimeout, 5000, { warningBefore: 0, onWarning }));

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    expect(onWarning).not.toHaveBeenCalled();
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  test('cleans up warning timer on unmount', () => {
    const onTimeout = jest.fn();
    const onWarning = jest.fn();
    const { unmount } = renderHook(() => useInactivityTimeout(onTimeout, 5000, { warningBefore: 2000, onWarning }));

    unmount();

    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(onWarning).not.toHaveBeenCalled();
    expect(onTimeout).not.toHaveBeenCalled();
  });
});
