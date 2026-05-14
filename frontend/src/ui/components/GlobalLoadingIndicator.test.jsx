import React from 'react';
import { render } from '@testing-library/react';
import GlobalLoadingIndicator from './GlobalLoadingIndicator';

jest.mock('@tanstack/react-query', () => ({
  useIsFetching: jest.fn(),
}));

const mockUseIsFetching = require('@tanstack/react-query').useIsFetching;

describe('GlobalLoadingIndicator', () => {
  test('renders nothing when there are no in-flight queries', () => {
    mockUseIsFetching.mockReturnValue(0);

    const { container } = render(<GlobalLoadingIndicator />);

    expect(container.firstChild).toBeNull();
  });

  test('renders global loading bar when queries are in-flight', () => {
    mockUseIsFetching.mockReturnValue(1);

    const { container } = render(<GlobalLoadingIndicator />);

    expect(container.querySelector('.global-loading-bar')).not.toBeNull();
  });
});

