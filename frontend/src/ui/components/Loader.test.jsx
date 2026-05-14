import React from 'react';
import { render } from '@testing-library/react';
import Loader from './Loader';

describe('Loader', () => {
  test('renders the loader container', () => {
    const { container } = render(<Loader />);
    const loaderContainer = container.querySelector('.loader-container');
    expect(loaderContainer).toBeInTheDocument();
  });

  test('renders the spinning loader element', () => {
    const { container } = render(<Loader />);
    const spinner = container.querySelector('.custom-loader');
    expect(spinner).toBeInTheDocument();
  });

  test('is centered with flexbox', () => {
    const { container } = render(<Loader />);
    const loaderContainer = container.querySelector('.loader-container');
    expect(loaderContainer.style.display).toBe('flex');
    expect(loaderContainer.style.justifyContent).toBe('center');
    expect(loaderContainer.style.alignItems).toBe('center');
  });
});
