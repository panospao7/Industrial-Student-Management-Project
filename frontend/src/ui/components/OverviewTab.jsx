import React, { useState } from 'react';
import { Users, BarChart3, AlertTriangle, Clock, CheckCircle, FileText, ExternalLink, ToggleLeft, ToggleRight, Activity, ChevronDown, ChevronUp, Layout } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import QuickNoteButton from './QuickNoteButton';
import { OverviewTabSkeleton } from './Skeleton';
import { tracksAPI, statisticsAPI, analyticsAPI, activityLogsAPI, curriculumAPI } from '../../services/api';
import { transformTrack } from '../../utils/transformers';
import { useAcademicYear } from '../../context/AcademicYearContext';

const StatCard = ({ icon: Icon, label, value, subtitle, accent }) => (
  <div className='stat-card' style={accent ? { borderLeft: `3px solid ${accent}` } : {}}>
    <div className='stat-icon'>
      <Icon />
    </div>
    <div>
      <p className='stat-label'>{label}</p>
      <p className='stat-value'>{value}</p>
      {subtitle && <p className='stat-subtitle'>{subtitle}</p>}
    </div>
  </div>
);

const OverviewTab = ({ academicYear: academicYearProp }) => {
  const { currentYear, currentYearId } = useAcademicYear();
  const academicYear = academicYearProp || currentYear;
  const queryClient = useQueryClient();
  const [, setSearchParams] = useSearchParams();

  const [showCurriculum, setShowCurriculum] = useState(false);

  const navigateToTab = (tab) => setSearchParams({ tab });

  // --- Data Fetching ---
  const { data: tracksData, isLoading: tracksLoading } = useQuery({
    queryKey: ['tracks'],
    queryFn: async () => {
      const response = await tracksAPI.getAll();
      return (response.data || []).map(transformTrack);
    },
  });

  const { data: statisticsResponse } = useQuery({
    queryKey: ['statistics', 'overview', academicYear?.year_id || currentYearId],
    queryFn: () => statisticsAPI.getOverview(academicYear?.year_id || currentYearId),
    enabled: !!(academicYear?.year_id || currentYearId),
  });

  const { data: enrollmentData } = useQuery({
    queryKey: ['enrollmentStatus'],
    queryFn: () => analyticsAPI.getEnrollmentStatus().then(r => r.data),
    staleTime: 15000,
  });

  const { data: activityResponse } = useQuery({
    queryKey: ['activity-logs', 'recent'],
    queryFn: () => activityLogsAPI.getAll({ per_page: 8, sort_order: 'desc' }),
  });

  const { data: lowEnrollmentData } = useQuery({
    queryKey: ['analytics', 'low-enrollment', academicYear?.year_id || currentYearId],
    queryFn: () => analyticsAPI.getLowEnrollment(academicYear?.year_id || currentYearId),
    enabled: !!(academicYear?.year_id || currentYearId),
  });

  const { data: curriculumData } = useQuery({
    queryKey: ['curriculumPlan', academicYear?.year_id || currentYearId],
    queryFn: async () => {
      const res = await curriculumAPI.getPlan(academicYear?.year_id || currentYearId);
      return res.data;
    },
    enabled: showCurriculum && !!(academicYear?.year_id || currentYearId),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ newStatus }) => analyticsAPI.updateEnrollmentStatus(
      newStatus,
      enrollmentData?.deadline || null,
      enrollmentData?.start_date || null,
      false
    ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['enrollmentStatus'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
    },
  });

  if (tracksLoading) return <OverviewTabSkeleton />;

  const tracks = tracksData || [];
  const stats = statisticsResponse?.data || {
    totals: { totalStudents: 0, complete: 0, inProgress: 0, notStarted: 0 },
    trackDistribution: [],
  };

  const totalStudents = stats.totals.totalStudents || 0;
  const submitted = stats.totals.complete || 0;
  const inProgress = stats.totals.inProgress || 0;
  const notStarted = stats.totals.notStarted || 0;
  const isFormOpen = enrollmentData?.status === 'open';
  const recentLogs = activityResponse?.data || [];
  const lowEnrollment = lowEnrollmentData?.data || {};
  const lowModules = lowEnrollment?.modules || [];
  const lowTracks = lowEnrollment?.tracks || [];

  // Deadline proximity warning
  const deadlineDate = enrollmentData?.deadline ? new Date(enrollmentData.deadline) : null;
  const daysUntilDeadline = deadlineDate ? Math.ceil((deadlineDate - new Date()) / (1000 * 60 * 60 * 24)) : null;

  // Chart data
  const trackData = (stats.trackDistribution || []).map(t => ({
    name: t.name, students: t.value
  })).sort((a, b) => b.students - a.students);
  const totalTrackEnrollments = trackData.reduce((sum, t) => sum + t.students, 0);
  const maxEnrollment = Math.max(...trackData.map(t => t.students), 1);

  const getTrackColor = (trackName) => {
    const match = tracks.find(t => t.name === trackName);
    if (match?.coreColor) return match.coreColor;
    let hash = 0;
    for (let i = 0; i < trackName.length; i++) hash = trackName.charCodeAt(i) + ((hash << 5) - hash);
    return `hsl(${Math.abs(hash) % 360}, 55%, 50%)`;
  };

  // Curriculum snapshot: build track → modules by semester
  const curriculumTracks = curriculumData?.tracks || [];
  const curriculumModules = curriculumData?.modules || [];
  const trackModulesMap = {};
  curriculumModules.forEach(mod => {
    (mod.assignments || []).forEach(a => {
      if (!trackModulesMap[a.track_id]) trackModulesMap[a.track_id] = [];
      trackModulesMap[a.track_id].push({ code: mod.module_code, name: mod.module_name, semester: a.semester });
    });
  });

  // Alerts
  const alerts = [];
  if (daysUntilDeadline !== null && daysUntilDeadline >= 0 && daysUntilDeadline <= 3 && isFormOpen) {
    alerts.push({ type: 'warning', text: `Enrollment deadline in ${daysUntilDeadline} day${daysUntilDeadline !== 1 ? 's' : ''}`, action: () => navigateToTab('Form Config') });
  }
  if (notStarted > 0) {
    alerts.push({ type: 'info', text: `${notStarted} student${notStarted !== 1 ? 's' : ''} haven't started enrollment`, action: () => navigateToTab('Students') });
  }
  if (lowTracks.length > 0) {
    alerts.push({ type: 'warning', text: `${lowTracks.length} track${lowTracks.length !== 1 ? 's' : ''} below minimum enrollment`, action: () => navigateToTab('Analytics') });
  }
  if (lowModules.length > 0) {
    alerts.push({ type: 'warning', text: `${lowModules.length} module${lowModules.length !== 1 ? 's' : ''} with low enrollment`, action: () => navigateToTab('Analytics') });
  }

  // Progress percents
  const submittedPct = totalStudents > 0 ? (submitted / totalStudents) * 100 : 0;
  const inProgressPct = totalStudents > 0 ? (inProgress / totalStudents) * 100 : 0;
  const notStartedPct = totalStudents > 0 ? (notStarted / totalStudents) * 100 : 0;

  return (
    <>
      <div className='tab-content overview-tab'>
        {/* Quick Actions Sticky Row */}
        <div style={{
          position: 'sticky', top: 0, zIndex: 10, background: 'var(--color-bg-primary)',
          padding: '0.75rem 0', display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--color-border)',
          marginBottom: '1.5rem', flexWrap: 'wrap'
        }}>
          <button
            className={`btn ${isFormOpen ? 'btn-danger' : 'btn-primary'}`}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0.75rem', fontSize: '0.875rem' }}
            onClick={() => {
              if (window.confirm(`Are you sure you want to ${isFormOpen ? 'close' : 'open'} the enrollment form?`)) {
                toggleStatusMutation.mutate({ newStatus: isFormOpen ? 'closed' : 'open' });
              }
            }}
            disabled={toggleStatusMutation.isPending}
          >
            {isFormOpen ? <ToggleLeft size={16} /> : <ToggleRight size={16} />}
            {isFormOpen ? 'Close Form' : 'Open Form'}
          </button>
          <button className='btn btn-secondary' style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0.75rem', fontSize: '0.875rem' }} onClick={() => navigateToTab('Students')}>
            <Users size={16} /> Student Management
          </button>
          <button className='btn btn-secondary' style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0.75rem', fontSize: '0.875rem' }} onClick={() => navigateToTab('Form Config')}>
            <FileText size={16} /> Form Configuration
          </button>
          <button className='btn btn-secondary' style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0.75rem', fontSize: '0.875rem' }} onClick={() => navigateToTab('Analytics')}>
            <BarChart3 size={16} /> Analytics
          </button>
        </div>

        {/* Section 1: Quick Stats */}
        <div className='stats-grid'>
          <StatCard
            icon={Users}
            label='Total Students'
            value={totalStudents.toLocaleString()}
            subtitle={academicYear?.year_label || 'Current Year'}
          />
          <StatCard
            icon={CheckCircle}
            label='Submissions Complete'
            value={`${submitted}`}
            subtitle={totalStudents > 0 ? `${submittedPct.toFixed(0)}% of students` : 'No students'}
            accent='var(--color-success)'
          />
          <StatCard
            icon={Clock}
            label='Pending / Not Started'
            value={`${inProgress + notStarted}`}
            subtitle={`${inProgress} in progress, ${notStarted} not started`}
            accent='var(--color-warning)'
          />
          <StatCard
            icon={isFormOpen ? ToggleRight : ToggleLeft}
            label='Form Status'
            value={isFormOpen ? 'OPEN' : 'CLOSED'}
            subtitle={deadlineDate ? `Deadline: ${deadlineDate.toLocaleDateString()}` : 'No deadline set'}
            accent={isFormOpen ? 'var(--color-success)' : 'var(--color-danger)'}
          />
        </div>

        {/* Section 2: Enrollment Progress */}
        {totalStudents > 0 && (
          <div className='card' style={{ padding: '1.25rem' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <BarChart3 size={18} /> Enrollment Progress
            </h3>
            <div style={{ display: 'flex', height: '24px', borderRadius: '6px', overflow: 'hidden', background: 'var(--color-bg-tertiary)' }}>
              {submittedPct > 0 && (
                <div style={{ width: `${submittedPct}%`, background: 'var(--color-success)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-badge-text)', fontSize: '0.75rem', fontWeight: 600 }} title={`Submitted: ${submitted}`}>
                  {submittedPct >= 15 && `${submitted}`}
                </div>
              )}
              {inProgressPct > 0 && (
                <div style={{ width: `${inProgressPct}%`, background: 'var(--color-warning)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-badge-text)', fontSize: '0.75rem', fontWeight: 600 }} title={`In Progress: ${inProgress}`}>
                  {inProgressPct >= 15 && `${inProgress}`}
                </div>
              )}
              {notStartedPct > 0 && (
                <div style={{ width: `${notStartedPct}%`, background: 'var(--color-danger)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-badge-text)', fontSize: '0.75rem', fontWeight: 600 }} title={`Not Started: ${notStarted}`}>
                  {notStartedPct >= 15 && `${notStarted}`}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '1.5rem', marginTop: '0.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}><span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--color-success)', display: 'inline-block' }} /> Submitted ({submitted})</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}><span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--color-warning)', display: 'inline-block' }} /> In Progress ({inProgress})</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}><span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--color-danger)', display: 'inline-block' }} /> Not Started ({notStarted})</span>
            </div>
          </div>
        )}

        {/* Section 3: Alerts & Warnings */}
        {alerts.length > 0 && (
          <div className='card' style={{ padding: '1rem' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertTriangle size={18} /> Alerts & Warnings
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {alerts.map((alert, i) => (
                <div
                  key={i}
                  onClick={alert.action}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.75rem',
                    padding: '0.6rem 0.75rem', borderRadius: '6px', cursor: 'pointer',
                    background: alert.type === 'warning' ? 'var(--color-warning-bg)' : 'var(--color-info-light)',
                    color: 'var(--text-primary)',
                    fontSize: '0.875rem',
                  }}
                >
                  <AlertTriangle size={16} style={{ color: alert.type === 'warning' ? 'var(--color-warning)' : 'var(--color-info)', flexShrink: 0 }} />
                  <span style={{ flex: 1 }}>{alert.text}</span>
                  <ExternalLink size={14} style={{ opacity: 0.5 }} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Section 4: Enrollment by Track Chart */}
        <div className='chart-container'>
          <div className='chart-header'>
            <h3><BarChart3 size={20} /> Enrollment by Track</h3>
            <div className='chart-summary'>
              {totalTrackEnrollments} student{totalTrackEnrollments !== 1 ? 's' : ''} enrolled
            </div>
          </div>
          {trackData.length > 0 ? (
            <div className='chart-bars-horizontal'>
              {trackData.map((track, index) => {
                const widthPercent = (track.students / maxEnrollment) * 100;
                const pctOfTotal = totalTrackEnrollments > 0 ? (track.students / totalTrackEnrollments) * 100 : 0;
                return (
                  <div key={index} className='chart-row'>
                    <div className='chart-info'>
                      <div className='chart-label'>{track.name}</div>
                      <div className='chart-stats'>
                        <span className='chart-count'>{track.students}</span>
                        <span className='chart-percentage'>({pctOfTotal > 0 ? pctOfTotal.toFixed(1) : '0.0'}%)</span>
                      </div>
                    </div>
                    <div className='chart-bar-container'>
                      <div className='chart-bar-horizontal' style={{ width: `${widthPercent}%`, backgroundColor: getTrackColor(track.name) }}>
                        {widthPercent > 30 && track.students > 0 && (
                          <span className='chart-value-inside'>{track.students} student{track.students !== 1 ? 's' : ''}</span>
                        )}
                      </div>
                      {(widthPercent <= 30 || track.students === 0) && (
                        <span className='chart-value-outside'>{track.students} student{track.students !== 1 ? 's' : ''}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className='no-data-message'>
              <p>No enrollment data available.</p>
              <small>Students haven't selected tracks for this year yet.</small>
            </div>
          )}
        </div>

        {/* Section 5: Curriculum Snapshot */}
        <div className='card' style={{ padding: '1rem' }}>
          <button
            onClick={() => setShowCurriculum(!showCurriculum)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem',
              width: '100%', justifyContent: 'space-between', padding: 0, color: 'var(--text-primary)', fontSize: '1rem', fontWeight: 600,
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Layout size={18} /> Curriculum Snapshot
            </span>
            {showCurriculum ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          {showCurriculum && (
            <div style={{ marginTop: '0.75rem', overflowX: 'auto' }}>
              {curriculumTracks.length > 0 ? (
                <div className="table-responsive">
                  <div className="data-table">
                    <table style={{ fontSize: '0.8rem' }}>
                      <thead>
                        <tr>
                          <th>Track</th>
                          <th>Semester 1</th>
                          <th>Semester 2</th>
                          <th>Full Year</th>
                        </tr>
                      </thead>
                      <tbody>
                        {curriculumTracks.map(track => {
                          const mods = trackModulesMap[track.track_id] || [];
                          const sem1 = mods.filter(m => m.semester === 'SEMESTER_1');
                          const sem2 = mods.filter(m => m.semester === 'SEMESTER_2');
                          const full = mods.filter(m => m.semester === 'FULL_YEAR' || m.semester === 'FLEXIBLE');
                          return (
                            <tr key={track.track_id}>
                              <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                                <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: track.color_hex || '#999', marginRight: 6, verticalAlign: 'middle' }} />
                                {track.track_name}
                              </td>
                              <td>{sem1.map(m => m.name).join(', ') || '—'}</td>
                              <td>{sem2.map(m => m.name).join(', ') || '—'}</td>
                              <td>{full.map(m => m.name).join(', ') || '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>No curriculum data available.</p>
              )}
            </div>
          )}
        </div>

        {/* Section 6: Recent Activity */}
        <div className='card' style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3 style={{ fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
              <Activity size={18} /> Recent Activity
            </h3>
            <button className='btn btn-secondary' style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }} onClick={() => navigateToTab('Activity')}>
              View All
            </button>
          </div>
          {recentLogs.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {recentLogs.slice(0, 8).map((log, i) => (
                <div key={log.id || i} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.4rem 0', borderBottom: i < 7 ? '1px solid var(--color-border)' : 'none', fontSize: '0.8rem' }}>
                  <FileText size={14} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
                  <span style={{ flex: 1, color: 'var(--text-primary)' }}>{log.description || log.action}</span>
                  <span style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                    {log.created_at ? new Date(log.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>No recent activity.</p>
          )}
        </div>

      </div>
      <QuickNoteButton tabName="Overview" />
    </>
  );
};

export default OverviewTab;
