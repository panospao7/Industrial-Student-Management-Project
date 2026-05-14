import React, { useMemo, useState, useEffect } from 'react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, Legend } from 'recharts';
import { AlertTriangle, CheckCircle, Clock, Users, ArrowRight, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { statisticsAPI, analyticsAPI } from '../../services/api';
import { useAcademicYear } from '../../context/AcademicYearContext';
import QuickNoteButton from './QuickNoteButton';

function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= breakpoint);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth <= breakpoint);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, [breakpoint]);
  return isMobile;
}

const CHART_COLORS = ['var(--color-chart-1)', 'var(--color-chart-2)', 'var(--color-chart-3)', 'var(--color-chart-4)', 'var(--color-chart-5)', 'var(--color-chart-6)', 'var(--color-chart-7)', 'var(--color-chart-8)'];

const getTrackColor = (trackName, trackColor) => {
  if (trackColor) return trackColor;
  if (!trackName) return CHART_COLORS[0];
  let hash = 0;
  for (let i = 0; i < trackName.length; i++) {
    hash = trackName.charCodeAt(i) + ((hash << 5) - hash);
  }
  return CHART_COLORS[Math.abs(hash) % CHART_COLORS.length];
};

const StatCard = ({ icon: Icon, label, value, subValue, color = 'var(--color-primary)' }) => (
  <div className='stat-card'>
    <div className='stat-icon' style={{ color }}>
      <Icon />
    </div>
    <div>
      <p className='stat-label'>{label}</p>
      <p className='stat-value'>{value}</p>
      {subValue && <p className='stat-subtitle'>{subValue}</p>}
    </div>
  </div>
);

const EnrollmentStatusBadge = ({ enrollment }) => {
  const { isOpen, deadline, daysRemaining, isClosedByDeadline } = enrollment;

  if (isOpen) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.5rem 1rem',
        background: 'var(--color-success)',
        borderRadius: '6px',
        color: 'var(--color-badge-text)',
        fontWeight: 500
      }}>
        <CheckCircle size={18} />
        <span>Enrollment Open</span>
        {daysRemaining !== null && (
          <span style={{ opacity: 0.9, fontSize: '0.875rem' }}>
            • {daysRemaining} day{daysRemaining !== 1 ? 's' : ''} remaining
          </span>
        )}
        {deadline && (
          <span style={{ opacity: 0.9, fontSize: '0.875rem', marginLeft: 'auto' }}>
            Deadline: {new Date(deadline).toLocaleDateString()}
          </span>
        )}
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.5rem',
      padding: '0.5rem 1rem',
      background: 'var(--color-text-muted)',
      borderRadius: '6px',
      color: 'var(--color-badge-text)',
      fontWeight: 500
    }}>
      <Clock size={18} />
      <span>Enrollment Closed</span>
      {isClosedByDeadline && (
        <span style={{ opacity: 0.9, fontSize: '0.875rem' }}>• Deadline passed</span>
      )}
    </div>
  );
};

const ProgressBar = ({ complete, pending, total }) => {
  const completePercent = total > 0 ? (complete / total) * 100 : 0;
  const pendingPercent = total > 0 ? (pending / total) * 100 : 0;

  return (
    <div style={{ marginTop: '0.5rem' }}>
      <div style={{
        display: 'flex',
        height: '12px',
        borderRadius: '6px',
        overflow: 'hidden',
        background: 'var(--color-border)'
      }}>
        <div style={{ width: `${completePercent}%`, background: 'var(--color-success)' }} />
        <div style={{ width: `${pendingPercent}%`, background: 'var(--color-warning)' }} />
      </div>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        marginTop: '0.5rem',
        fontSize: '0.75rem',
        color: 'var(--color-text-secondary)'
      }}>
        <span style={{ color: 'var(--color-success)' }}>Complete: {complete} ({completePercent.toFixed(0)}%)</span>
        <span style={{ color: 'var(--color-warning)' }}>Pending: {pending} ({pendingPercent.toFixed(0)}%)</span>
      </div>
    </div>
  );
};

const LowEnrollmentBanner = ({ summary, onViewDetails }) => {
  if (!summary.hasIssues) return null;

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.75rem',
      padding: '1rem',
      background: 'var(--color-danger)',
      borderRadius: '8px',
      color: 'white',
      marginBottom: '1.5rem'
    }}>
      <AlertTriangle size={24} />
      <div style={{ flex: 1 }}>
        <strong>Low Enrollment Alert</strong>
        <div style={{ fontSize: '0.875rem', opacity: 0.9 }}>
          {summary.tracksBelowMinimum > 0 && `${summary.tracksBelowMinimum} track(s)`}
          {summary.tracksBelowMinimum > 0 && summary.modulesBelowMinimum > 0 && ' and '}
          {summary.modulesBelowMinimum > 0 && `${summary.modulesBelowMinimum} module(s)`}
          {' '}below minimum capacity
        </div>
      </div>
      <button
        onClick={onViewDetails}
        className="btn-secondary"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          background: 'white',
          color: 'var(--color-danger)',
          fontWeight: 500
        }}
      >
        View Details
        <ArrowRight size={16} />
      </button>
    </div>
  );
};

const ModuleStudentList = ({ item, students, onClose }) => {
  const isTrack = item?.type === 'track';
  const itemName = item?.name;

  if (!item || !students || students.length === 0) {
    return (
      <div style={{
        padding: '1rem',
        background: 'var(--color-bg-secondary)',
        borderRadius: '8px',
        textAlign: 'center',
        color: 'var(--color-text-secondary)'
      }}>
        No students found for this {isTrack ? 'track' : 'module'}
      </div>
    );
  }

  return (
    <div style={{
      position: 'fixed',
      right: '1rem',
      top: '50%',
      transform: 'translateY(-50%)',
      width: 'min(320px, calc(100vw - 2rem))',
      maxHeight: '70vh',
      background: 'white',
      borderRadius: '12px',
      boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
      zIndex: 1000,
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column'
    }}>
      <div style={{
        padding: '1rem',
        borderBottom: '1px solid var(--color-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between'
      }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem' }}>{itemName}</h3>
          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
            {students.length} student{students.length !== 1 ? 's' : ''} {isTrack ? 'in track' : 'enrolled'}
          </p>
        </div>
        <button
          onClick={onClose}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '0.25rem'
          }}
        >
          <X size={20} />
        </button>
      </div>
      <div style={{ overflow: 'auto', flex: 1 }}>
        {students.map((student, idx) => (
          <div
            key={idx}
            style={{
              padding: '0.75rem 1rem',
              borderBottom: '1px solid var(--color-border)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}
          >
            {!isTrack && (
              <div style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: student.isCore ? 'var(--color-info)' : 'var(--color-success)'
              }} />
            )}
            <div style={{ flex: 1 }}>
              <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 500 }}>
                {student.name}
                {student.registration_number && <span style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem', marginLeft: '0.5rem' }}>[{student.registration_number}]</span>}
              </p>
              {!isTrack && (
                <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                  {student.isCore ? 'CORE' : 'OPTIONAL'}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const YoyComparisonView = ({ baseYearId }) => {
  const { data: yoyResponse, isLoading, error, refetch } = useQuery({
    queryKey: ['yoyComparison', baseYearId],
    queryFn: () => statisticsAPI.getYoyComparison(baseYearId),
    enabled: !!baseYearId,
  });

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
        <div className="loading-spinner" />
      </div>
    );
  }

  if (error || !yoyResponse?.data?.trends) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-error)' }}>
        <p>Failed to load YoY comparison: {error?.message || 'Data unavailable'}</p>
        <button onClick={() => refetch()} className="btn-secondary" style={{ marginTop: '1rem' }}>Retry</button>
      </div>
    );
  }

  const yoyData = yoyResponse.data.trends || [];

  if (yoyData.length === 0) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
        No historical data available for comparison.
      </div>
    );
  }

  // Map Track Distribution data
  const trackTrendsData = yoyData.map(year => {
    const dataPoint = { yearLabel: year.yearLabel };
    if (year.trackDistribution) {
      year.trackDistribution.forEach(t => {
        dataPoint[t.name] = t.value;
      });
    }
    return dataPoint;
  });

  const allTrackNames = new Set();
  const trackColors = {};
  yoyData.forEach(year => {
    if (year.trackDistribution) {
      year.trackDistribution.forEach(t => {
        allTrackNames.add(t.name);
        trackColors[t.name] = getTrackColor(t.name, t.color);
      });
    }
  });
  const uniqueTracks = Array.from(allTrackNames);

  // Map Module Distribution data
  const moduleTrendsData = yoyData.map(year => {
    const dataPoint = { yearLabel: year.yearLabel };
    if (year.moduleDistribution) {
      year.moduleDistribution.forEach(m => {
        dataPoint[m.name] = m.value;
      });
    }
    return dataPoint;
  });

  const allModuleNames = new Set();
  const moduleColors = {};

  const distinctPalette = CHART_COLORS;

  yoyData.forEach(year => {
    if (year.moduleDistribution) {
      year.moduleDistribution.forEach(m => {
        allModuleNames.add(m.name);
      });
    }
  });

  const uniqueModules = Array.from(allModuleNames);
  uniqueModules.forEach((name, i) => {
    moduleColors[name] = distinctPalette[i % distinctPalette.length];
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

      {/* KPI Summary Cards */}
      <div className='stats-grid' style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <div className='stat-card' style={{ background: 'var(--color-bg-secondary)' }}>
          <h4 style={{ margin: '0 0 0.5rem 0', color: 'var(--color-text-secondary)' }}>Total Students (Latest)</h4>
          <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>{yoyData[yoyData.length - 1]?.totalStudents || 0}</div>
          <div style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
            vs {yoyData[yoyData.length - 2]?.totalStudents || 0} previous year
          </div>
        </div>
        <div className='stat-card' style={{ background: 'var(--color-bg-secondary)' }}>
          <h4 style={{ margin: '0 0 0.5rem 0', color: 'var(--color-text-secondary)' }}>Completion Rate</h4>
          <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--color-success)' }}>{yoyData[yoyData.length - 1]?.completionRate || 0}%</div>
          <div style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
            vs {yoyData[yoyData.length - 2]?.completionRate || 0}% previous year
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
        {/* Enrollment Trend */}
        <div className='chart-container' style={{ flex: '1 1 400px' }}>
          <h3>Total Enrollment Trend</h3>
          <ResponsiveContainer width='100%' height={250}>
            <BarChart data={yoyData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
              <XAxis dataKey="yearLabel" />
              <YAxis />
              <Tooltip formatter={(value) => [value, 'Total Students']} cursor={{ fill: 'transparent' }} />
              <Bar dataKey="totalStudents" fill="var(--color-info)" radius={[4, 4, 0, 0]} barSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Completion Rate Trend */}
        <div className='chart-container' style={{ flex: '1 1 400px' }}>
          <h3>Completion Rate Trend (%)</h3>
          <ResponsiveContainer width='100%' height={250}>
            <BarChart data={yoyData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
              <XAxis dataKey="yearLabel" />
              <YAxis domain={[0, 100]} />
              <Tooltip formatter={(value) => [`${value}%`, 'Completion Rate']} cursor={{ fill: 'transparent' }} />
              <Bar dataKey="completionRate" fill="var(--color-success)" radius={[4, 4, 0, 0]} barSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Track Popularity Trends */}
      <div className='chart-container'>
        <h3>Track Popularity (3-Year Trend)</h3>
        {uniqueTracks.length > 0 ? (
          <ResponsiveContainer width='100%' height={350}>
            <BarChart data={trackTrendsData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
              <XAxis dataKey="yearLabel" />
              <YAxis />
              <Tooltip />
              <Legend wrapperStyle={{ paddingTop: '20px' }} />
              {uniqueTracks.map((trackName, idx) => (
                <Bar key={idx} dataKey={trackName} fill={trackColors[trackName]} radius={[2, 2, 0, 0]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>No track data available</div>
        )}
      </div>

      {/* Module Popularity Trends */}
      <div className='chart-container'>
        <h3>Top 7 Most Popular Modules (3-Year Trend)</h3>
        {uniqueModules.length > 0 ? (
          <ResponsiveContainer width='100%' height={450}>
            <BarChart data={moduleTrendsData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
              <XAxis dataKey="yearLabel" />
              <YAxis />
              <Tooltip />
              <Legend wrapperStyle={{ paddingTop: '20px' }} />
              {uniqueModules.map((moduleName, idx) => (
                <Bar key={idx} dataKey={moduleName} fill={moduleColors[moduleName]} radius={[2, 2, 0, 0]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>No module data available</div>
        )}
      </div>

    </div>
  );
};

const StatisticsTab = ({ onNavigateToTab }) => {
  const { years, currentYearId } = useAcademicYear();
  const [localYearId, setLocalYearId] = useState(null);
  const [viewMode, setViewMode] = useState('current'); // 'current' or 'yoy'
  const [selectedModule, setSelectedModule] = useState(null);
  const [moduleStudents, setModuleStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const isMobile = useIsMobile();

  const yearId = localYearId || currentYearId;

  const { data: statsResponse, isLoading, error, refetch } = useQuery({
    queryKey: ['statistics', 'overview', yearId],
    queryFn: () => statisticsAPI.getOverview(yearId),
    enabled: !!yearId,
  });

  const stats = statsResponse?.data;

  const totals = useMemo(
    () => stats?.totals || { totalStudents: 0, complete: 0, pending: 0, completionRate: 0 },
    [stats?.totals]
  );
  const enrollment = stats?.enrollment || { status: 'closed', isOpen: false };
  const trackDistribution = stats?.trackDistribution || [];
  const modulePopularity = stats?.modulePopularity || [];
  const lowEnrollmentSummary = stats?.lowEnrollmentSummary || { tracksBelowMinimum: 0, modulesBelowMinimum: 0, hasIssues: false };
  const yearInfo = stats?.year || {};

  const handleYearChange = (e) => {
    const yearId = e.target.value;
    setLocalYearId(yearId);
    setSelectedModule(null);
    setModuleStudents([]);
  };

  const handleViewAnalytics = () => {
    if (onNavigateToTab) {
      onNavigateToTab('Analytics');
    }
  };

  const handleTrackClick = (data) => {
    const activeIdx = data?.activeTooltipIndex ?? data?.activeIndex;
    if (activeIdx === undefined || activeIdx === null) return;

    const index = parseInt(activeIdx);
    const track = trackDistribution[index];
    if (!track || !track.trackId) return;

    setSelectedModule({ type: 'track', ...track });
    setLoadingStudents(true);

    analyticsAPI.getStudentsForTrack(track.trackId, yearId)
      .then(response => {
        const students = response?.data || [];
        setModuleStudents(students.map(s => ({
          id: s.id,
          name: s.name || s.email,
          isCore: true
        })));
      })
      .catch(err => {
        console.error('Failed to load track students:', err);
        setModuleStudents([]);
      })
      .finally(() => {
        setLoadingStudents(false);
      });
  };

  const handleModuleClick = (data) => {
    const activeIdx = data?.activeTooltipIndex ?? data?.activeIndex;
    if (activeIdx === undefined || activeIdx === null) return;

    const index = parseInt(activeIdx);
    const module = modulePopularity[index];
    if (!module || !module.moduleId) return;

    setSelectedModule({ type: 'module', ...module });
    setLoadingStudents(true);

    analyticsAPI.getStudentsForModule(module.moduleId, yearId)
      .then(response => {
        const students = response?.data || [];
        setModuleStudents(students.map(s => ({
          id: s.id,
          name: s.name || s.email,
          isCore: s.enrollment_type === 'core' || s.enrollment_type === 'CORE'
        })));
      })
      .catch(err => {
        console.error('Failed to load module students:', err);
        setModuleStudents([]);
      })
      .finally(() => {
        setLoadingStudents(false);
      });
  };

  const closeModulePanel = () => {
    setSelectedModule(null);
    setModuleStudents([]);
  };

  const pieData = useMemo(() => {
    return [
      { name: 'Complete', value: totals.complete },
      { name: 'Pending', value: totals.pending },
    ].filter(d => d.value > 0);
  }, [totals]);

  if (isLoading) {
    return (
      <div className='tab-content'>
        <div style={{ padding: '2rem', textAlign: 'center' }}>
          <div className="loading-spinner" />
          <p>Loading statistics...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className='tab-content'>
        <div style={{
          padding: '1rem',
          background: 'var(--color-danger)',
          borderRadius: '8px',
          color: 'white',
          marginBottom: '1rem'
        }}>
          Failed to load statistics: {error.message}
        </div>
        <button onClick={() => refetch()} className="btn-primary">
          Retry
        </button>
      </div>
    );
  }

  return (
    <>
      <div className='tab-content'>
        <div className='tab-header' style={{ flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
            <h2>Statistics & Analytics</h2>

            <div style={{
              display: 'flex',
              background: 'var(--color-bg-secondary)',
              padding: '0.25rem',
              borderRadius: '8px',
              border: '1px solid var(--color-border)'
            }}>
              <button
                onClick={() => setViewMode('current')}
                style={{
                  padding: '0.4rem 0.8rem',
                  borderRadius: '6px',
                  border: 'none',
                  background: viewMode === 'current' ? 'white' : 'transparent',
                  boxShadow: viewMode === 'current' ? '0 2px 4px rgba(0,0,0,0.1)' : 'none',
                  color: viewMode === 'current' ? 'var(--color-primary)' : 'var(--color-text-secondary)',
                  fontWeight: viewMode === 'current' ? 600 : 400,
                  fontSize: '0.8125rem',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                Overview
              </button>
              <button
                onClick={() => setViewMode('yoy')}
                style={{
                  padding: '0.4rem 0.8rem',
                  borderRadius: '6px',
                  border: 'none',
                  background: viewMode === 'yoy' ? 'white' : 'transparent',
                  boxShadow: viewMode === 'yoy' ? '0 2px 4px rgba(0,0,0,0.1)' : 'none',
                  color: viewMode === 'yoy' ? 'var(--color-primary)' : 'var(--color-text-secondary)',
                  fontWeight: viewMode === 'yoy' ? 600 : 400,
                  fontSize: '0.8125rem',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                YoY Comparison
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            {viewMode === 'current' && <EnrollmentStatusBadge enrollment={enrollment} />}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>Academic Year:</span>
              <select
                className='filter-select'
                aria-label="Select academic year"
                value={yearId || ''}
                onChange={handleYearChange}
                style={{ minWidth: '180px' }}
              >
                {years.map(year => (
                  <option key={year.year_id} value={year.year_id}>
                    {year.year_label} {year.is_current ? '(Current)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {viewMode === 'yoy' ? (
          <YoyComparisonView baseYearId={yearId} />
        ) : (
          <>
            {yearInfo?.isCurrent && (
              <LowEnrollmentBanner summary={lowEnrollmentSummary} onViewDetails={handleViewAnalytics} />
            )}

            <div className='stats-grid'>
              <StatCard
                icon={Users}
                label='Total Students'
                value={totals.totalStudents}
                subValue={yearInfo.yearLabel}
                color='var(--color-primary)'
              />
              <StatCard
                icon={CheckCircle}
                label='Complete'
                value={totals.complete}
                subValue={`${totals.completionRate}%`}
                color='var(--color-success)'
              />
              <StatCard
                icon={Clock}
                label='Pending'
                value={totals.pending}
                subValue='Draft or not started'
                color='var(--color-warning)'
              />
            </div>

            <ProgressBar
              complete={totals.complete}
              pending={totals.pending}
              total={totals.totalStudents}
            />

            <div style={{ marginTop: '1.5rem' }}>
              <div className='chart-container'>
                <h3>Track Distribution (click to view students)</h3>
                {trackDistribution.length > 0 ? (
                  <ResponsiveContainer width='100%' height={Math.max(250, trackDistribution.length * 50)}>
                    <BarChart
                      data={trackDistribution}
                      layout='vertical'
                      margin={{ left: 20, right: 20 }}
                      onClick={handleTrackClick}
                    >
                      <XAxis type='number' />
                      <YAxis dataKey='name' type='category' width={isMobile ? 80 : 150} />
                      <Tooltip
                        formatter={(value, name, props) => [
                          `${value} students${props.payload.minRequired ? ` (min: ${props.payload.minRequired})` : ''}`,
                          'Enrolled'
                        ]}
                      />
                      <Bar dataKey='value' radius={[0, 4, 4, 0]}>
                        {trackDistribution.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={getTrackColor(entry.name, entry.color)}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                    No track data available
                  </div>
                )}
              </div>
            </div>

            <div style={{ marginTop: '1.5rem' }}>
              <div className='chart-container'>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h3 style={{ margin: 0 }}>Module Distribution</h3>
                  <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <span style={{ width: 12, height: 12, background: 'var(--color-info)', borderRadius: 2 }} />
                      CORE
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <span style={{ width: 12, height: 12, background: 'var(--color-success)', borderRadius: 2 }} />
                      OPTIONAL
                    </span>
                  </div>
                </div>
                {modulePopularity.length > 0 ? (
                  <ResponsiveContainer width='100%' height={Math.max(300, modulePopularity.length * 45)}>
                    <BarChart
                      data={modulePopularity}
                      layout='vertical'
                      margin={{ left: 20, right: 20 }}
                      onClick={handleModuleClick}
                    >
                      <XAxis type='number' />
                      <YAxis
                        dataKey='name'
                        type='category'
                        width={isMobile ? 90 : 180}
                        tick={{ fill: 'var(--color-text-primary)', fontSize: isMobile ? 9 : 11 }}
                        axisLine={{ stroke: 'var(--color-text-muted)', strokeWidth: 1 }}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value, name) => [`${value} students`, name === 'coreCount' ? 'CORE' : (name === 'optionalCount' ? 'OPTIONAL' : name)]}
                        labelStyle={{ fontWeight: 600 }}
                      />
                      <Bar
                        dataKey='coreCount'
                        stackId='a'
                        name='CORE'
                        fill='var(--color-info)'
                        radius={[0, 0, 0, 0]}
                      />
                      <Bar
                        dataKey='optionalCount'
                        stackId='a'
                        name='OPTIONAL'
                        fill='var(--color-success)'
                        radius={[0, 4, 4, 0]}
                      />
                      <ReferenceLine x={0} stroke='var(--color-text-muted)' />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                    No module data available
                  </div>
                )}
              </div>
            </div>

            <div className='chart-container' style={{ marginTop: '1.5rem' }}>
              <h3>Submission Status</h3>
              {pieData.length > 0 ? (
                <ResponsiveContainer width='100%' height={250}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx='50%'
                      cy='50%'
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={2}
                      dataKey='value'
                      label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.name === 'Complete' ? 'var(--color-success)' : 'var(--color-warning)'} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                  No submission data available
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {selectedModule && (
        <ModuleStudentList
          item={selectedModule}
          students={loadingStudents ? [] : moduleStudents}
          onClose={closeModulePanel}
        />
      )}

      {loadingStudents && (
        <div style={{
          position: 'fixed',
          right: '1rem',
          top: '50%',
          transform: 'translateY(-50%)',
          padding: '2rem',
          background: 'white',
          borderRadius: '12px',
          boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
          zIndex: 1000
        }}>
          <div className="loading-spinner" />
          <p>Loading students...</p>
        </div>
      )}
      <QuickNoteButton tabName="Statistics" />
    </>
  );
};

export default StatisticsTab;
