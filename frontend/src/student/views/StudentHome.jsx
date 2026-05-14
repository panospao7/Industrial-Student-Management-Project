import React, { useState, useEffect, useMemo } from 'react';
import { studentPreferencesAPI, studentAPI } from '../../services/api';

function PreviewStateSelector({ previewState, setPreviewState }) {
  const states = [
    { value: 'not_started', label: 'Not Started' },
    { value: 'draft', label: 'In Progress (Draft)' },
    { value: 'submitted_editable', label: 'Submitted (Editable)' },
    { value: 'submitted_locked', label: 'Submitted (Locked)' },
  ];

  return (
    <div style={{
      marginBottom: '20px',
      padding: '12px 16px',
      background: 'var(--color-warning-bg)',
      borderRadius: '8px',
      display: 'flex',
      alignItems: 'center',
      gap: '12px'
    }}>
      <span style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--color-warning-text)' }}>
        Preview State:
      </span>
      <select
        value={previewState}
        onChange={(e) => setPreviewState(e.target.value)}
        aria-label="Preview state"
        style={{
          padding: '6px 12px',
          borderRadius: '6px',
          border: '1px solid var(--color-warning)',
          background: 'var(--color-bg-primary)',
          fontSize: '0.9rem',
          cursor: 'pointer'
        }}
      >
        {states.map(s => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>
    </div>
  );
}

function StatusBadge({ status }) {
  const statusConfig = {
    not_started: { label: 'Not Started', color: 'var(--color-text-muted)', bg: 'var(--color-bg-tertiary)' },
    draft: { label: 'In Progress', color: 'var(--color-info-dark)', bg: 'var(--color-info-light)' },
    submitted_editable: { label: 'Submitted', color: 'var(--color-accent-dark)', bg: 'var(--color-accent-bg)' },
    submitted_locked: { label: 'Submitted', color: 'var(--color-success-dark)', bg: 'var(--color-success-bg)' },
  };

  const config = statusConfig[status] || statusConfig.not_started;

  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '6px 14px',
      borderRadius: '20px',
      fontSize: '0.85rem',
      fontWeight: 600,
      color: config.color,
      background: config.bg,
    }}>
      {status === 'submitted_editable' && <span style={{ marginRight: '6px' }}>✓</span>}
      {status === 'submitted_locked' && <span style={{ marginRight: '6px' }}>🔒</span>}
      {config.label}
    </span>
  );
}

function FormStatusBadge({ isOpen }) {
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '4px 12px',
      borderRadius: '20px',
      fontSize: '0.8rem',
      fontWeight: 500,
      color: isOpen ? 'var(--color-success-dark)' : 'var(--color-danger-dark)',
      background: isOpen ? 'var(--color-success-bg)' : 'var(--color-danger-bg)',
    }}>
      <span style={{
        width: '6px',
        height: '6px',
        borderRadius: '50%',
        background: isOpen ? 'var(--color-success)' : 'var(--color-danger)',
        marginRight: '6px'
      }} />
      Form {isOpen ? 'Open' : 'Closed'}
    </span>
  );
}

function DeadlineInfo({ deadline }) {
  if (!deadline) return null;

  const deadlineDate = new Date(deadline);
  const now = new Date();
  const diff = deadlineDate - now;
  const daysLeft = Math.ceil(diff / (1000 * 60 * 60 * 24));

  let countdownText = '';
  let countdownColor = 'var(--color-text-primary)';

  if (diff < 0) {
    countdownText = 'Deadline passed';
    countdownColor = 'var(--color-danger)';
  } else if (daysLeft === 0) {
    countdownText = 'Due today!';
    countdownColor = 'var(--color-danger)';
  } else if (daysLeft === 1) {
    countdownText = 'Due tomorrow';
    countdownColor = 'var(--color-warning)';
  } else if (daysLeft <= 7) {
    countdownText = `${daysLeft} days remaining`;
    countdownColor = 'var(--color-warning)';
  } else {
    countdownText = `${daysLeft} days remaining`;
    countdownColor = 'var(--color-text-primary)';
  }

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      fontSize: '0.9rem',
      color: countdownColor,
      marginTop: '8px'
    }}>
      <span>📅</span>
      <span>Deadline: {deadlineDate.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      })}</span>
      <span style={{ fontWeight: 500 }}>({countdownText})</span>
    </div>
  );
}

function ConfirmModal({ isOpen, title, message, onConfirm, onCancel, confirmText = 'Confirm', confirmStyle = {} }) {
  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
    }}>
      <div role="alertdialog" aria-modal="true" style={{
        background: 'var(--color-bg-primary)',
        borderRadius: '12px',
        padding: '24px',
        maxWidth: '400px',
        width: '90%',
        boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
      }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '1.2rem', color: 'var(--color-text-primary)' }}>{title}</h3>
        <p style={{ margin: '0 0 20px', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>{message}</p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
          <button
            onClick={onCancel}
            style={{
              padding: '10px 20px',
              borderRadius: '8px',
              border: '1px solid var(--color-border)',
              background: 'var(--color-bg-primary)',
              color: 'var(--color-text-primary)',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            style={{
              padding: '10px 20px',
              borderRadius: '8px',
              border: 'none',
              background: confirmStyle.background || 'var(--color-danger)',
              color: 'var(--color-badge-text)',
              fontWeight: 500,
              cursor: 'pointer',
              ...confirmStyle
            }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function StudentHome({
  onNavigate,
  onEditSubmission,
  previewMode = false,
  previewState: initialPreviewState = 'not_started'
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [studentInfo, setStudentInfo] = useState(null);
  const [preferencesData, setPreferencesData] = useState(null);
  // formStatus is now derived from currentYear (which comes from preferences meta)
  const [currentYear, setCurrentYear] = useState(null);

  const [previewState, setPreviewState] = useState(initialPreviewState);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  // Derive form open status
  const isFormOpen = useMemo(() => {
    return !!currentYear?.is_open;
  }, [currentYear]);

  // Determine effective state (for preview mode or real)
  const displayState = useMemo(() => {
    const effectivePreviewMode = previewMode;
    const effectivePreviewState = previewState;
    const effectivePreferencesData = preferencesData;
    const effectiveIsFormOpen = isFormOpen;

    if (effectivePreviewMode) return effectivePreviewState;
    if (!effectivePreferencesData) return 'not_started';

    const hasSubmitted = effectivePreferencesData.submitted && effectivePreferencesData.submitted.length > 0;
    const hasDraft = effectivePreferencesData.draft && effectivePreferencesData.draft.length > 0;

    if (hasSubmitted) {
      if (effectiveIsFormOpen) {
        return 'submitted_editable';
      }
      return 'submitted_locked';
    }

    if (hasDraft) return 'draft';
    return 'not_started';
  }, [previewMode, previewState, preferencesData, isFormOpen]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);

        // Fetch all data in parallel
        // removed analyticsAPI.getEnrollmentStatus() as it is admin-only and redundant
        const [profileRes, prefsRes] = await Promise.all([
          studentAPI.getProfile().catch(() => ({ data: null })),
          studentPreferencesAPI.get().catch(() => ({ data: null })),
        ]);

        setStudentInfo(profileRes.data);

        if (prefsRes.data) {
          // Transform the response to get draft and submitted separately
          const tracks = prefsRes.data || [];
          const meta = prefsRes.meta || {};
          setCurrentYear(meta.selection_window);

          // Separate draft and submitted preferences
          const draft = [];
          const submitted = [];

          tracks.forEach(track => {
            if (track.student_preference) {
              const pref = track.student_preference;
              if (pref.status === 'draft') {
                draft.push(track);
              } else if (pref.status === 'submitted') {
                submitted.push(track);
              }
            }
          });

          setPreferencesData({ draft, submitted, tracks });
        }


      } catch (err) {
        console.error('Failed to fetch home data:', err);
        setError('Failed to load data. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const handleStartEnrollment = () => {
    onNavigate('enroll', 1);
  };

  const handleContinue = () => {
    // Determine which step to start from based on current state
    if (displayState === 'draft' && preferencesData?.draft?.length > 0) {
      // Has draft tracks - go to tracks step
      onNavigate('enroll', 1);
    } else if ((displayState === 'submitted_editable' || displayState === 'submitted_locked') && preferencesData?.submitted?.length > 0) {
      // Has submitted - go to view/edit
      onNavigate('enroll', 1);
    } else {
      onNavigate('enroll', 0);
    }
  };

  const handleEditSubmission = async () => {
    if (onEditSubmission) {
      onEditSubmission();
    } else {
      // Default: just navigate to enroll
      onNavigate('enroll', 1);
    }
  };

  const handleWithdraw = async () => {
    setWithdrawing(true);
    try {
      await studentPreferencesAPI.withdraw();
      // Refresh data
      window.location.reload();
    } catch (err) {
      console.error('Withdraw failed:', err);
      alert('Failed to withdraw. Please try again.');
    } finally {
      setWithdrawing(false);
      setShowWithdrawModal(false);
    }
  };

  const selectedTracks = displayState === 'submitted_editable' || displayState === 'submitted_locked'
    ? preferencesData?.submitted
    : preferencesData?.draft;

  const getActionButtons = () => {
    const buttons = [];

    switch (displayState) {
      case 'not_started':
        buttons.push({
          label: 'Start Enrollment',
          onClick: handleStartEnrollment,
          primary: true,
        });
        break;

      case 'draft':
        buttons.push({
          label: 'Continue Editing',
          onClick: handleContinue,
          primary: true,
        });
        buttons.push({
          label: 'Clear All',
          onClick: () => setShowWithdrawModal(true),
          primary: false,
          danger: true,
        });
        break;

      case 'submitted_editable':
        buttons.push({
          label: 'Edit Submission',
          onClick: handleEditSubmission,
          primary: true,
        });
        buttons.push({
          label: 'Withdraw Submission',
          onClick: () => setShowWithdrawModal(true),
          primary: false,
          danger: true,
        });
        break;

      case 'submitted_locked':
        buttons.push({
          label: 'View Submission',
          onClick: handleContinue,
          primary: true,
        });
        break;

      default:
        buttons.push({
          label: 'Start Enrollment',
          onClick: handleStartEnrollment,
          primary: true,
        });
    }

    return buttons;
  };

  if (loading) {
    return (
      <div style={{ padding: '60px', textAlign: 'center' }}>
        <div style={{ color: 'var(--color-text-secondary)' }}>Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: '60px', textAlign: 'center' }}>
        <div style={{ color: 'var(--color-danger)', marginBottom: '16px' }}>{error}</div>
        <button
          onClick={() => window.location.reload()}
          style={{
            padding: '10px 20px',
            borderRadius: '8px',
            border: 'none',
            background: 'var(--color-accent-dark)',
            color: 'var(--color-badge-text)',
            cursor: 'pointer',
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  const actionButtons = getActionButtons();
  const hasSelections = selectedTracks && selectedTracks.length > 0;

  return (
    <div className="animate-fade-in">
      {previewMode && (
        <PreviewStateSelector
          previewState={previewState}
          setPreviewState={setPreviewState}
        />
      )}

      {/* Welcome Banner */}
      <div style={{ marginBottom: '24px' }}>
        <h2 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--color-text-primary)' }}>
          Welcome back, {studentInfo?.first_name || 'Student'}!
        </h2>
        {currentYear?.year_label && (
          <p style={{ margin: '8px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.95rem' }}>
            Academic Year: {currentYear.year_label}
          </p>
        )}
      </div>

      {/* Form Closed Banner */}
      {!isFormOpen && (
        <div style={{
          padding: '16px 20px',
          background: 'var(--color-danger-bg)',
          borderRadius: '12px',
          border: '1px solid var(--color-danger-light)',
          marginBottom: '24px',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
        }}>
          <span style={{ fontSize: '1.5rem' }}>🔒</span>
          <div>
            <h4 style={{ margin: 0, color: 'var(--color-danger-dark)', fontSize: '1rem' }}>Enrollment Closed</h4>
            <p style={{ margin: '4px 0 0', color: 'var(--color-danger-dark)', fontSize: '0.9rem' }}>
              The enrollment form is currently closed. You cannot modify your selections at this time.
            </p>
          </div>
        </div>
      )}

      {/* Dashboard Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
        gap: '24px',
        marginBottom: '32px'
      }}>

        {/* Status & Deadline Card */}
        <div className="dashboard-card status-card">
          <div className="card-header">
            <h3>Enrollment Status</h3>
            <StatusBadge status={displayState} />
          </div>

          <div className="status-body">
            <div className="status-row">
              <span className="icon">📅</span>
              <div className="info">
                <label>Deadline</label>
                <DeadlineInfo deadline={currentYear?.window_ends_at} />
              </div>
            </div>

            <div className="status-row">
              <span className="icon">📝</span>
              <div className="info">
                <label>Form Availability</label>
                <FormStatusBadge isOpen={isFormOpen} />
              </div>
            </div>
          </div>

          <div className="card-actions">
            {actionButtons.map((btn, idx) => (
              <button
                key={idx}
                onClick={btn.onClick}
                className={`action-btn ${btn.primary ? 'primary' : 'secondary'} ${btn.danger ? 'danger' : ''}`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* My Selections Card */}
        <div className="dashboard-card selections-card">
          <div className="card-header">
            <h3>My Selections</h3>
            <span className="badge-count">{selectedTracks?.length || 0}/2 Tracks</span>
          </div>

          {!hasSelections ? (
            <div className="empty-state">
              <div className="empty-icon">📂</div>
              <p>You haven't selected any tracks yet.</p>
              <button onClick={handleStartEnrollment} className="text-btn">Start Selection</button>
            </div>
          ) : (
            <div className="selections-list">
              {selectedTracks.map((track, idx) => {
                const moduleCount = track.student_preference?.modules?.length || 0;
                return (
                  <div key={track.track_id} className="selection-item">
                    <div className="track-info">
                      <span className="track-rank" style={{ background: track.color_hex || 'var(--color-accent-dark)' }}>{idx + 1}</span>
                      <span className="track-name">{track.track_name}</span>
                    </div>
                    <span className="module-count">{moduleCount} Modules</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Progress Card */}
        <div className="dashboard-card progress-card">
          <div className="card-header">
            <h3>Progress</h3>
            <span className="percentage">
              {displayState === 'submitted_locked' || displayState === 'submitted_editable' ? '100%' :
                displayState === 'draft' ? '50%' : '0%'}
            </span>
          </div>

          <div className="progress-bar-container">
            <div className="progress-bar">
              <div
                className="progress-fill"
                style={{
                  width: displayState === 'submitted_locked' || displayState === 'submitted_editable' ? '100%' :
                    displayState === 'draft' ? '50%' : '5%'
                }}
              />
            </div>
            <div className="steps-indicator">
              <div className={`step ${displayState !== 'not_started' ? 'completed' : 'active'}`}>Start</div>
              <div className={`step ${hasSelections ? 'completed' : ''}`}>Tracks</div>
              <div className={`step ${displayState.includes('submitted') ? 'completed' : ''}`}>Modules</div>
              <div className={`step ${displayState.includes('submitted') ? 'completed' : ''}`}>Submit</div>
            </div>
          </div>
        </div>

      </div>



      {/* Withdraw Confirmation Modal */}
      <ConfirmModal
        isOpen={showWithdrawModal}
        title="Withdraw Submission?"
        message={
          displayState === 'submitted_editable' || displayState === 'submitted_locked'
            ? "Are you sure you want to withdraw your submission? This will delete all your track and module selections. You will need to resubmit before the deadline."
            : "Are you sure you want to clear all your selections? This action cannot be undone."
        }
        onConfirm={handleWithdraw}
        onCancel={() => setShowWithdrawModal(false)}
        confirmText={withdrawing ? 'Clearing...' : 'Yes, Clear All'}
        confirmStyle={{ background: 'var(--color-danger)' }}
      />
    </div>
  );
}
