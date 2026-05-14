import React from 'react';
import './Skeleton.css';

/**
 * Reusable skeleton components for loading states
 */

// Base skeleton element
export const Skeleton = ({ width, height, className = '', style = {} }) => (
    <div
        className={`skeleton ${className}`}
        style={{ width, height, ...style }}
    />
);

// Text line skeleton
export const SkeletonText = ({ width = '60%', className = '' }) => (
    <div className={`skeleton skeleton-text ${className}`} style={{ width }} />
);

// Title skeleton
export const SkeletonTitle = ({ width = '200px' }) => (
    <div className="skeleton skeleton-title" style={{ width }} />
);

// Button skeleton
export const SkeletonButton = ({ width = '100px' }) => (
    <div className="skeleton skeleton-button" style={{ width }} />
);

// Search input skeleton
export const SkeletonSearch = ({ width = '300px' }) => (
    <div className="skeleton skeleton-search" style={{ width }} />
);

// Select dropdown skeleton
export const SkeletonSelect = ({ width = '150px' }) => (
    <div className="skeleton skeleton-select" style={{ width }} />
);

// Stat card skeleton
export const SkeletonStatCard = () => (
    <div className="skeleton skeleton-stat-card" />
);

// Table row skeleton
export const SkeletonTableRow = ({ columns = 5 }) => (
    <div className="skeleton-table-row">
        {Array(columns).fill(0).map((_, i) => (
            <div
                key={i}
                className="skeleton skeleton-table-cell"
                style={{ flex: i === 1 ? 2 : 1 }}
            />
        ))}
    </div>
);

// Table header skeleton
export const SkeletonTableHeader = ({ columns = 5 }) => (
    <div className="skeleton-table-header">
        {Array(columns).fill(0).map((_, i) => (
            <div
                key={i}
                className="skeleton skeleton-table-header-cell"
                style={{ flex: i === 1 ? 2 : 1 }}
            />
        ))}
    </div>
);

// Chart bar skeleton
export const SkeletonChartBar = ({ width = '60%' }) => (
    <div className="skeleton skeleton-chart-bar" style={{ width }} />
);

// Note card skeleton
export const SkeletonNoteCard = () => (
    <div className="skeleton-note-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
            <SkeletonText width="30%" />
            <SkeletonText width="20%" />
        </div>
        <SkeletonText width="100%" />
        <SkeletonText width="80%" />
    </div>
);

// Filter bar skeleton
export const SkeletonFilters = ({ searchWidth = '300px', filters = 2 }) => (
    <div className="skeleton-filters">
        <SkeletonSearch width={searchWidth} />
        {Array(filters).fill(0).map((_, i) => (
            <SkeletonSelect key={i} />
        ))}
    </div>
);

// Tab header skeleton
export const SkeletonTabHeader = ({ hasActions = true }) => (
    <div className="skeleton-tab-header">
        <SkeletonTitle width="200px" />
        {hasActions && (
            <div style={{ display: 'flex', gap: '0.5rem' }}>
                <SkeletonButton width="100px" />
                <SkeletonButton width="100px" />
            </div>
        )}
    </div>
);

/**
 * Tab-specific skeleton loaders
 */

// Overview Tab Skeleton
export const OverviewTabSkeleton = () => (
    <div className="tab-content skeleton-tab-content">
        {/* Stats Grid */}
        <div className="skeleton-stats-grid">
            <SkeletonStatCard />
            <SkeletonStatCard />
            <SkeletonStatCard />
            <SkeletonStatCard />
        </div>

        {/* Progress bar */}
        <div className="skeleton-chart" style={{ padding: '1rem' }}>
            <SkeletonTitle width="180px" />
            <SkeletonChartBar width="100%" />
        </div>

        {/* Chart */}
        <div className="skeleton-chart">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                <SkeletonTitle width="180px" />
                <SkeletonText width="120px" />
            </div>
            <SkeletonChartBar width="80%" />
            <SkeletonChartBar width="60%" />
            <SkeletonChartBar width="45%" />
            <SkeletonChartBar width="30%" />
        </div>

        {/* Activity */}
        <div className="skeleton-chart" style={{ padding: '1rem' }}>
            <SkeletonTitle width="160px" />
            <SkeletonText width="90%" />
            <SkeletonText width="85%" />
            <SkeletonText width="70%" />
        </div>
    </div>
);

// Students Tab Skeleton
export const StudentsTabSkeleton = () => (
    <div className="tab-content skeleton-tab-content">
        {/* Header */}
        <div className="skeleton-tab-header">
            <div>
                <SkeletonTitle width="180px" />
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                    <SkeletonButton width="80px" />
                    <SkeletonButton width="80px" />
                    <SkeletonButton width="80px" />
                </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
                <SkeletonButton width="90px" />
                <SkeletonButton width="100px" />
                <SkeletonButton width="100px" />
            </div>
        </div>

        {/* Filters */}
        <SkeletonFilters searchWidth="280px" filters={2} />

        {/* Table */}
        <SkeletonTableHeader columns={7} />
        {Array(8).fill(0).map((_, i) => (
            <SkeletonTableRow key={i} columns={7} />
        ))}
    </div>
);

// Tracks Tab Skeleton
export const TracksTabSkeleton = () => (
    <div className="tab-content skeleton-tab-content">
        <SkeletonTabHeader />
        <SkeletonFilters searchWidth="280px" filters={1} />
        <SkeletonTableHeader columns={5} />
        {Array(5).fill(0).map((_, i) => (
            <SkeletonTableRow key={i} columns={5} />
        ))}
    </div>
);

// Modules Tab Skeleton
export const ModulesTabSkeleton = () => (
    <div className="tab-content skeleton-tab-content">
        <SkeletonTabHeader />
        <SkeletonFilters searchWidth="280px" filters={2} />
        <SkeletonTableHeader columns={6} />
        {Array(6).fill(0).map((_, i) => (
            <SkeletonTableRow key={i} columns={6} />
        ))}
    </div>
);

// Activity Tab Skeleton
export const ActivityTabSkeleton = () => (
    <div className="tab-content skeleton-tab-content">
        <SkeletonTabHeader hasActions={false} />
        <SkeletonFilters searchWidth="280px" filters={2} />
        <SkeletonTableHeader columns={5} />
        {Array(8).fill(0).map((_, i) => (
            <SkeletonTableRow key={i} columns={5} />
        ))}
    </div>
);

// Notes Tab Skeleton
export const NotesTabSkeleton = () => (
    <div className="tab-content skeleton-tab-content">
        <SkeletonTabHeader hasActions={false} />
        <SkeletonFilters searchWidth="280px" filters={3} />
        {Array(4).fill(0).map((_, i) => (
            <SkeletonNoteCard key={i} />
        ))}
    </div>
);

// Analytics Tab Skeleton
export const AnalyticsTabSkeleton = () => (
    <div className="tab-content skeleton-tab-content">
        <SkeletonTabHeader hasActions={false} />

        {/* Section 1 */}
        <div className="skeleton-chart" style={{ marginBottom: '1rem' }}>
            <SkeletonTitle width="200px" />
            <div style={{ marginTop: '1rem' }}>
                <SkeletonChartBar width="70%" />
                <SkeletonChartBar width="50%" />
                <SkeletonChartBar width="35%" />
            </div>
        </div>

        {/* Section 2 */}
        <div className="skeleton-chart">
            <SkeletonTitle width="180px" />
            <div style={{ marginTop: '1rem' }}>
                <SkeletonChartBar width="85%" />
                <SkeletonChartBar width="60%" />
            </div>
        </div>
    </div>
);

// Email Tab Skeleton
export const EmailTabSkeleton = () => (
    <div className="tab-content skeleton-tab-content">
        <SkeletonTabHeader />
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
            <SkeletonButton width="100px" />
            <SkeletonButton width="80px" />
        </div>
        <SkeletonTableHeader columns={4} />
        {Array(6).fill(0).map((_, i) => (
            <SkeletonTableRow key={i} columns={4} />
        ))}
    </div>
);

// Form Configuration Tab Skeleton
export const FormConfigurationTabSkeleton = () => (
    <div className="tab-content skeleton-tab-content">
        <SkeletonTabHeader />

        {/* Track cards */}
        {Array(3).fill(0).map((_, i) => (
            <div key={i} className="skeleton-card" style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                    <SkeletonTitle width="150px" />
                    <SkeletonButton width="80px" />
                </div>
                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                    {Array(4).fill(0).map((_, j) => (
                        <Skeleton key={j} width="120px" height="32px" />
                    ))}
                </div>
            </div>
        ))}
    </div>
);

// Statistics Tab Skeleton
export const StatisticsTabSkeleton = () => (
    <div className="tab-content skeleton-tab-content">
        <div className="skeleton-stats-grid">
            <SkeletonStatCard />
            <SkeletonStatCard />
            <SkeletonStatCard />
            <SkeletonStatCard />
        </div>
        <div className="skeleton-chart">
            <SkeletonTitle width="160px" />
            <div style={{ marginTop: '1rem' }}>
                <SkeletonChartBar width="75%" />
                <SkeletonChartBar width="55%" />
                <SkeletonChartBar width="40%" />
                <SkeletonChartBar width="25%" />
            </div>
        </div>
    </div>
);

export default Skeleton;
