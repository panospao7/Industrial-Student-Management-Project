import React from 'react';
import { History, Clock, User } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';

const ActivityLogSection = ({ entityType, entityId, getActivityLogs }) => {
  const { data: logsData, isLoading, error: logsError } = useQuery({
    queryKey: ['activityLogs', entityType, entityId],
    queryFn: () => getActivityLogs(entityId),
    retry: 1,
  });

  const logs = logsData?.data || [];

  const getActionColor = (action) => {
    const colors = {
      'created': 'var(--color-success)',
      'updated': 'var(--color-info)',
      'deleted': 'var(--color-danger)',
      'published': 'var(--color-success)',
      'unpublished': 'var(--color-warning)',
      'activated': 'var(--color-success)',
      'deactivated': 'var(--color-danger)',
      'reset': 'var(--color-warning)',
      'note_added': 'var(--color-info)',
      'note_updated': 'var(--color-info)',
      'note_deleted': 'var(--color-danger)',
      'archived': 'var(--color-text-secondary)',
      'restored': 'var(--color-success)',
    };
    return colors[action] || 'var(--color-text-secondary)';
  };

  const getActionLabel = (action) => {
    const labels = {
      'created': 'Created',
      'updated': 'Updated',
      'deleted': 'Deleted',
      'published': 'Published',
      'unpublished': 'Unpublished',
      'activated': 'Activated',
      'deactivated': 'Deactivated',
      'reset': 'Reset Submission',
      'note_added': 'Note Added',
      'note_updated': 'Note Updated',
      'note_deleted': 'Note Deleted',
      'archived': 'Archived',
      'restored': 'Restored',
    };
    return labels[action] || action;
  };

  if (isLoading) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading activity log...</div>;
  }

  if (logsError) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-danger-dark)' }}>
        Error loading activity log: {logsError.message || 'Unknown error'}
      </div>
    );
  }

  return (
    <div style={{ padding: '1.5rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
        <History size={18} />
        <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>Activity Log</h4>
      </div>

      {logs.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
          No activity recorded yet.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '500px', overflowY: 'auto' }}>
          {logs.map((log) => (
            <div
              key={log.log_id}
              style={{
                padding: '1rem',
                background: 'var(--color-bg-primary)',
                border: '1px solid var(--color-border)',
                borderRadius: '8px',
                position: 'relative',
                paddingLeft: '3rem'
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: '1rem',
                  top: '1rem',
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: getActionColor(log.action)
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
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
                  {log.description && (
                    <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-text-secondary)', lineHeight: '1.5' }}>
                      {log.description}
                    </p>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--color-border)', fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                {log.performer ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <User size={12} />
                    <span>{log.performer.first_name} {log.performer.last_name}</span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <User size={12} />
                    <span>System</span>
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                  <Clock size={12} />
                  <span>{new Date(log.created_at).toLocaleString()}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ActivityLogSection;

