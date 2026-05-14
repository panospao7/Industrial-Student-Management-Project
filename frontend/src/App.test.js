import React from 'react';
import { render, screen } from '@testing-library/react';
import App from './App';

// Mock child components to isolate App's own logic (providers, router shell)
jest.mock('./AppRoutes', () => () => <div data-testid="app-routes">Routes</div>);
jest.mock('./ui/components/GlobalLoadingIndicator', () => () => (
  <div data-testid="loading-indicator" />
));

describe('App', () => {
  beforeEach(() => {
    // Mock matchMedia
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(),
      })),
    });
  });

  test('renders without crashing and mounts AppRoutes', () => {
    render(<App />);
    expect(screen.getByTestId('app-routes')).toBeInTheDocument();
  });

  test('renders GlobalLoadingIndicator', () => {
    render(<App />);
    expect(screen.getByTestId('loading-indicator')).toBeInTheDocument();
  });
});
