import React from 'react';
import { render } from '@testing-library/react';
import {
  Skeleton,
  SkeletonText,
  SkeletonTitle,
  SkeletonButton,
  SkeletonSearch,
  SkeletonSelect,
  SkeletonStatCard,
  SkeletonTableRow,
  SkeletonTableHeader,
  SkeletonChartBar,
  SkeletonNoteCard,
  SkeletonFilters,
  SkeletonTabHeader,
  OverviewTabSkeleton,
  StudentsTabSkeleton,
  TracksTabSkeleton,
  ModulesTabSkeleton,
  ActivityTabSkeleton,
  NotesTabSkeleton,
  AnalyticsTabSkeleton,
  EmailTabSkeleton,
  FormConfigurationTabSkeleton,
  StatisticsTabSkeleton,
} from './Skeleton';

describe('Skeleton components', () => {
  // -- Primitive building blocks --

  test('Skeleton renders with custom width and height', () => {
    const { container } = render(<Skeleton width="120px" height="40px" />);
    const el = container.querySelector('.skeleton');
    expect(el).toBeInTheDocument();
    expect(el.style.width).toBe('120px');
    expect(el.style.height).toBe('40px');
  });

  test('Skeleton accepts extra className', () => {
    const { container } = render(<Skeleton width="50px" height="50px" className="extra" />);
    const el = container.querySelector('.skeleton.extra');
    expect(el).toBeInTheDocument();
  });

  test('SkeletonText renders with default width', () => {
    const { container } = render(<SkeletonText />);
    const el = container.querySelector('.skeleton-text');
    expect(el).toBeInTheDocument();
    expect(el.style.width).toBe('60%');
  });

  test('SkeletonTitle renders with custom width', () => {
    const { container } = render(<SkeletonTitle width="300px" />);
    const el = container.querySelector('.skeleton-title');
    expect(el.style.width).toBe('300px');
  });

  test('SkeletonButton renders', () => {
    const { container } = render(<SkeletonButton />);
    expect(container.querySelector('.skeleton-button')).toBeInTheDocument();
  });

  test('SkeletonSearch renders', () => {
    const { container } = render(<SkeletonSearch />);
    expect(container.querySelector('.skeleton-search')).toBeInTheDocument();
  });

  test('SkeletonSelect renders', () => {
    const { container } = render(<SkeletonSelect />);
    expect(container.querySelector('.skeleton-select')).toBeInTheDocument();
  });

  test('SkeletonStatCard renders', () => {
    const { container } = render(<SkeletonStatCard />);
    expect(container.querySelector('.skeleton-stat-card')).toBeInTheDocument();
  });

  test('SkeletonChartBar renders with width', () => {
    const { container } = render(<SkeletonChartBar width="80%" />);
    const el = container.querySelector('.skeleton-chart-bar');
    expect(el).toBeInTheDocument();
    expect(el.style.width).toBe('80%');
  });

  // -- Composite components --

  test('SkeletonTableRow renders the right number of cells', () => {
    const { container } = render(<SkeletonTableRow columns={4} />);
    const cells = container.querySelectorAll('.skeleton-table-cell');
    expect(cells).toHaveLength(4);
  });

  test('SkeletonTableHeader renders the right number of header cells', () => {
    const { container } = render(<SkeletonTableHeader columns={3} />);
    const cells = container.querySelectorAll('.skeleton-table-header-cell');
    expect(cells).toHaveLength(3);
  });

  test('SkeletonNoteCard renders text lines', () => {
    const { container } = render(<SkeletonNoteCard />);
    expect(container.querySelector('.skeleton-note-card')).toBeInTheDocument();
  });

  test('SkeletonFilters renders search and filter skeletons', () => {
    const { container } = render(<SkeletonFilters filters={3} />);
    expect(container.querySelector('.skeleton-search')).toBeInTheDocument();
    const selects = container.querySelectorAll('.skeleton-select');
    expect(selects).toHaveLength(3);
  });

  test('SkeletonTabHeader renders with action buttons by default', () => {
    const { container } = render(<SkeletonTabHeader />);
    expect(container.querySelector('.skeleton-tab-header')).toBeInTheDocument();
    const buttons = container.querySelectorAll('.skeleton-button');
    expect(buttons.length).toBeGreaterThanOrEqual(1);
  });

  test('SkeletonTabHeader renders without action buttons', () => {
    const { container } = render(<SkeletonTabHeader hasActions={false} />);
    expect(container.querySelector('.skeleton-tab-header')).toBeInTheDocument();
    const buttons = container.querySelectorAll('.skeleton-button');
    expect(buttons).toHaveLength(0);
  });

  // -- Tab-specific skeletons (smoke render tests) --

  const tabSkeletons = [
    ['OverviewTabSkeleton', OverviewTabSkeleton],
    ['StudentsTabSkeleton', StudentsTabSkeleton],
    ['TracksTabSkeleton', TracksTabSkeleton],
    ['ModulesTabSkeleton', ModulesTabSkeleton],
    ['ActivityTabSkeleton', ActivityTabSkeleton],
    ['NotesTabSkeleton', NotesTabSkeleton],
    ['AnalyticsTabSkeleton', AnalyticsTabSkeleton],
    ['EmailTabSkeleton', EmailTabSkeleton],
    ['FormConfigurationTabSkeleton', FormConfigurationTabSkeleton],
    ['StatisticsTabSkeleton', StatisticsTabSkeleton],
  ];

  test.each(tabSkeletons)('%s renders without crashing', (name, Component) => {
    const { container } = render(<Component />);
    expect(container.querySelector('.skeleton-tab-content')).toBeInTheDocument();
  });
});
