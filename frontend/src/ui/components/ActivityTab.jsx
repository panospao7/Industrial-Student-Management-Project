import React, { useState, useEffect } from 'react';
import { Search, History, User, BookOpen, Folder, Clock, Settings } from 'lucide-react';
import { activityLogsAPI } from '../../services/api';
import { useQuery } from '@tanstack/react-query';
import { ActivityTabSkeleton } from './Skeleton';
import { useAcademicYear } from '../../context/AcademicYearContext';
import QuickNoteButton from './QuickNoteButton';

const ActivityTab = () => {
  const { years, currentYearId } = useAcademicYear();
  const [search, setSearch] = useState('');
  const [entityTypeFilter, setEntityTypeFilter] = useState('all'); // 'all', 'student', 'module', 'track'
  const [actionFilter, setActionFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState(currentYearId || 'all');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage] = useState(50);

  // Sync yearFilter to currentYearId once context finishes loading
  useEffect(() => {
    if (currentYearId && yearFilter === 'all') {
      setYearFilter(currentYearId);
    }
  }, [currentYearId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch activity logs with filters
  const { data: logsData, isLoading, error } = useQuery({
    queryKey: ['activityLogs', 'all', search, entityTypeFilter, actionFilter, yearFilter, sortBy, sortOrder, currentPage, perPage],
    queryFn: () => {
      // Map compound filters to base entity types for backend
      let backendEntityType = entityTypeFilter;
      if (entityTypeFilter === 'track_form' || entityTypeFilter === 'module_form') {
        backendEntityType = entityTypeFilter.replace('_form', ''); // track_form → track
      }

      return activityLogsAPI.getAll({
        search,
        entity_type: backendEntityType !== 'all' ? backendEntityType : undefined,
        action: actionFilter !== 'all' ? actionFilter : undefined,
        year_id: yearFilter !== 'all' ? yearFilter : undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page: currentPage,
        per_page: perPage,
      });
    },
    retry: 1,
  });

  // Fetch available actions
  const { data: actionsData } = useQuery({
    queryKey: ['activityLogs', 'actions'],
    queryFn: () => activityLogsAPI.getActions(),
  });

  const rawLogs = logsData?.data || [];
  const meta = logsData?.meta || { total: 0, current_page: 1, last_page: 1 };
  const actions = actionsData?.data || [];

  // Form configuration actions
  const formConfigActions = ['published', 'draft_updated', 'draft_discarded', 'common_module_updated'];

  // Client-side filter for track_form and module_form
  const logs = rawLogs.filter(log => {
    if (entityTypeFilter === 'track_form') {
      return log.loggable_type === 'track' && formConfigActions.includes(log.action);
    }
    if (entityTypeFilter === 'module_form') {
      return log.loggable_type === 'module' && formConfigActions.includes(log.action);
    }
    return true; // No additional filtering for other types
  });

  const getActionColor = (action) => {
    const colors = {
      'created': 'var(--color-success)',
      'updated': 'var(--color-info)',
      'deleted': 'var(--color-danger)',
      'published': 'var(--color-success)',
      'draft_updated': 'var(--color-info)',
      'draft_discarded': 'var(--color-warning)',
      'form_opened': 'var(--color-success)',
      'form_closed': 'var(--color-danger)',
      'common_module_updated': 'var(--color-info)',
      'unpublished': 'var(--color-warning)',
      'activated': 'var(--color-success)',
      'deactivated': 'var(--color-danger)',
      'reset': 'var(--color-warning)',
      'note_added': 'var(--color-info)',
      'note_updated': 'var(--color-info)',
      'note_deleted': 'var(--color-danger)',
      'archived': 'var(--color-text-secondary)',
      'restored': 'var(--color-success)',
      'preferences_draft_saved': 'var(--color-info)',
      'preferences_submitted': 'var(--color-success)',
      'preferences_withdrawn': 'var(--color-warning)',
      'admin_override': 'var(--color-info)',
      'student_profile_updated': 'var(--color-text-secondary)',
    };
    return colors[action] || 'var(--color-text-secondary)';
  };

  const getActionLabel = (action) => {
    const labels = {
      'created': 'Created',
      'updated': 'Updated',
      'deleted': 'Deleted',
      'published': 'Published',
      'draft_updated': 'Draft Updated',
      'draft_discarded': 'Draft Discarded',
      'form_opened': 'Form Opened',
      'form_closed': 'Form Closed',
      'common_module_updated': 'Common Module Updated',
      'unpublished': 'Unpublished',
      'activated': 'Activated',
      'deactivated': 'Deactivated',
      'reset': 'Reset',
      'note_added': 'Note Added',
      'note_updated': 'Note Updated',
      'note_deleted': 'Note Deleted',
      'archived': 'Archived',
      'restored': 'Restored',
      'preferences_draft_saved': 'Draft Saved',
      'preferences_submitted': 'Submitted',
      'preferences_withdrawn': 'Withdrew',
      'admin_override': 'Admin Override',
      'student_profile_updated': 'Profile Updated',
    };
    return labels[action] || action;
  };

  const getEntityIcon = (entityType) => {
    switch (entityType) {
      case 'student':
        return <User size={14} />;
      case 'module':
        return <BookOpen size={14} />;
      case 'track':
        return <Folder size={14} />;
      case 'enrollment_form':
        return <History size={14} />;
      default:
        return <History size={14} />;
    }
  };

  const getEntityLabel = (entityType, action) => {
    // Use the formConfigActions defined at component level
    const isFormConfig = formConfigActions.includes(action);

    switch (entityType) {
      case 'student':
        return 'Student';
      case 'module':
        return isFormConfig ? 'Module - Form' : 'Module';
      case 'track':
        return isFormConfig ? 'Track - Form' : 'Track';
      case 'enrollment_form':
        return 'Enrollment Form';
      default:
        return entityType;
    }
  };

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
    setCurrentPage(1);
  };

  const getEntityName = (log) => {
    const meta = log.metadata || {};

    if (log.loggable_type === 'track') {
      return meta.track_name
        || meta.new_values?.track_name
        || meta.track_code
        || log.loggable_id;
    }

    if (log.loggable_type === 'module') {
      return meta.module_name
        || meta.new_values?.module_name
        || meta.module_code
        || log.loggable_id;
    }

    if (log.loggable_type === 'student') {
      return log.subject_name
        || meta.student_name
        || meta.email
        || (log.performer && log.performer.user_id === log.loggable_id
          ? `${log.performer.first_name || ''} ${log.performer.last_name || ''}`.trim() || log.performer.email
          : null)
        || log.loggable_id;
    }

    if (log.loggable_type === 'enrollment_form') {
      return '-';
    }

    return log.loggable_id || '-';
  };

  if (isLoading) {
    return <ActivityTabSkeleton />;
  }

  if (error) {
    return (
      <div className="tab-content">
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-danger-dark)' }}>
          Error loading activity logs: {error.message || 'Unknown error'}
        </div>
      </div>
    );
  }

  const entitySubtabs = [
    { value: 'all', label: 'All', icon: History },
    { value: 'student', label: 'Students', icon: User },
    { value: 'track', label: 'Tracks', icon: Folder },
    { value: 'module', label: 'Modules', icon: BookOpen },
    { value: 'track_form', label: 'Form Config', icon: Settings },
  ];

  return (
    <>
    <div className="tab-content">
      <div className="tab-header">
        <h2>Activity Log ({meta.total})</h2>
      </div>

      {/* Quick subtabs */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
        {entitySubtabs.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            onClick={() => { setEntityTypeFilter(value); setCurrentPage(1); }}
            style={{
              padding: '0.5rem 1rem',
              border: '1px solid var(--color-border)',
              borderRadius: '6px',
              background: entityTypeFilter === value ? 'var(--color-info)' : 'var(--color-bg-secondary)',
              color: entityTypeFilter === value ? 'white' : 'var(--color-text-primary)',
              cursor: 'pointer',
              fontSize: '0.875rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="search-filters" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        <div className="search-bar" style={{ flex: '1 1 300px' }}>
          <Search className="search-icon" />
          <input
            placeholder="Search activity logs..."
            className="search-input"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>

        <select
          className="filter-select"
          value={entityTypeFilter}
          onChange={(e) => {
            setEntityTypeFilter(e.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="all">All Types</option>
          <option value="student">Students</option>
          <option value="module">Modules</option>
          <option value="track">Tracks</option>
          <option value="track_form">Tracks - Form Config</option>
          <option value="module_form">Modules - Form Config</option>
          <option value="enrollment_form">Enrollment Form</option>
        </select>

        <select
          className="filter-select"
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="all">All Actions</option>
          {actions.map(action => (
            <option key={action} value={action}>{getActionLabel(action)}</option>
          ))}
        </select>

        <select
          className="filter-select"
          aria-label="Filter by academic year"
          value={yearFilter}
          onChange={(e) => {
            setYearFilter(e.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="all">All Years</option>
          {years.map(year => (
            <option key={year.year_id} value={year.year_id}>
              {year.year_label}{year.is_current ? ' (Current)' : ''}
            </option>
          ))}
        </select>

        <select
          className="filter-select"
          value={`${sortBy}|${sortOrder}`}
          onChange={(e) => {
            const lastPipe = e.target.value.lastIndexOf('|');
            const field = e.target.value.substring(0, lastPipe);
            const order = e.target.value.substring(lastPipe + 1);
            setSortBy(field);
            setSortOrder(order);
            setCurrentPage(1);
          }}
        >
          <option value="created_at|desc">Newest First</option>
          <option value="created_at|asc">Oldest First</option>
          <option value="action|asc">Action A-Z</option>
          <option value="action|desc">Action Z-A</option>
        </select>
      </div>

      {/* Activity Logs List */}
      {logs.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
          No activity logs found matching your criteria.
        </div>
      ) : (
        <>
          <div className="table-responsive">
            <div className="data-table">
            <table>
              <thead>
                <tr>
                  <th style={{ cursor: 'pointer' }} onClick={() => handleSort('created_at')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('created_at'); } }}>
                    <Clock size={14} style={{ display: 'inline', marginRight: '0.25rem' }} />
                    Time {sortBy === 'created_at' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </th>
                  <th style={{ cursor: 'pointer' }} onClick={() => handleSort('loggable_type')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('loggable_type'); } }}>
                    Type {sortBy === 'loggable_type' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </th>
                  <th>Entity</th>
                  <th style={{ cursor: 'pointer' }} onClick={() => handleSort('action')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('action'); } }}>
                    Action {sortBy === 'action' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </th>
                  <th>Description</th>
                  <th className="hide-mobile">Performed By</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.log_id}>
                    <td>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        {new Date(log.created_at).toLocaleString()}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {getEntityIcon(log.loggable_type)}
                        <span style={{ fontSize: '0.875rem' }}>{getEntityLabel(log.loggable_type, log.action)}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.875rem' }}>
                        {getEntityName(log)}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <div
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            background: getActionColor(log.action)
                          }}
                        />
                        <span
                          style={{
                            fontSize: '0.875rem',
                            fontWeight: 600,
                            color: getActionColor(log.action),
                            textTransform: 'capitalize'
                          }}
                        >
                          {getActionLabel(log.action)}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', maxWidth: '400px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {log.description || '-'}
                      </div>
                    </td>
                    <td className="hide-mobile">
                      <div style={{ fontSize: '0.875rem' }}>
                        {log.performer ? (
                          <span>{log.performer.first_name} {log.performer.last_name}</span>
                        ) : (
                          <span style={{ color: 'var(--color-text-muted)' }}>System</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </div>

          {/* Pagination */}
          {meta.last_page > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                Showing {((meta.current_page - 1) * meta.per_page) + 1} to {Math.min(meta.current_page * meta.per_page, meta.total)} of {meta.total} logs
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={meta.current_page === 1}
                >
                  Previous
                </button>
                <span style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}>
                  Page {meta.current_page} of {meta.last_page}
                </span>
                <button
                  className="btn btn-secondary"
                  onClick={() => setCurrentPage(prev => Math.min(meta.last_page, prev + 1))}
                  disabled={meta.current_page === meta.last_page}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
    <QuickNoteButton tabName="Activity" />
    </>
  );
};

export default ActivityTab;

