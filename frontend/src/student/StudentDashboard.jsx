import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import StudentHeader from './components/StudentHeader';
import { useToast } from '../context/ToastContext';
import TrackAndModulesStep from './views/TrackAndModulesStep';
import StudentSelectionsView from './views/StudentSelectionsView';
import SelectionPreview from './views/SelectionPreview';
import { studentAPI, studentPreferencesAPI, analyticsAPI } from '../services/api';

// --- Preview Banner ---
function PreviewBanner({ onBack }) {
  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0,
      background: 'linear-gradient(90deg, var(--color-warning) 0%, var(--color-warning-text) 100%)',
      color: 'var(--color-badge-text)', padding: '10px 20px', textAlign: 'center',
      fontWeight: 600, fontSize: '0.9rem', display: 'flex', alignItems: 'center',
      justifyContent: 'center', gap: '15px', zIndex: 9999, boxShadow: '0 2px 10px rgba(0,0,0,0.2)'
    }}>
      <span>ADMIN PREVIEW MODE — Actions are for demonstration only</span>
      <button onClick={onBack} style={{
        background: 'var(--color-bg-primary)', color: 'var(--color-warning-text)',
        border: 'none', padding: '6px 14px', borderRadius: '6px', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem'
      }}>Back to Admin</button>
    </div>
  );
}

// --- Dashboard sub-components ---
function StatusBadge({ status }) {
  const config = {
    not_started: { label: 'Not Started', color: 'var(--color-text-muted)', bg: 'var(--color-bg-tertiary)' },
    draft: { label: 'In Progress', color: 'var(--color-info-dark)', bg: 'var(--color-info-light)' },
    submitted_editable: { label: 'Submitted', color: 'var(--color-accent-dark)', bg: 'var(--color-accent-bg)' },
    submitted_locked: { label: 'Submitted', color: 'var(--color-success-dark)', bg: 'var(--color-success-bg)' },
  }[status] || { label: 'Not Started', color: 'var(--color-text-muted)', bg: 'var(--color-bg-tertiary)' };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '6px 14px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 600, color: config.color, background: config.bg }}>
      {status === 'submitted_editable' && <span style={{ marginRight: '6px' }}>✓</span>}
      {status === 'submitted_locked' && <span style={{ marginRight: '6px' }}>🔒</span>}
      {config.label}
    </span>
  );
}

function FormStatusBadge({ isOpen }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', padding: '4px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 500,
      color: isOpen ? 'var(--color-success-dark)' : 'var(--color-danger-dark)',
      background: isOpen ? 'var(--color-success-bg)' : 'var(--color-danger-bg)',
    }}>
      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: isOpen ? 'var(--color-success)' : 'var(--color-danger)', marginRight: '6px' }} />
      Form {isOpen ? 'Open' : 'Closed'}
    </span>
  );
}

function DeadlineInfo({ deadline }) {
  if (!deadline) return null;
  const d = new Date(deadline);
  const diff = d - new Date();
  const daysLeft = Math.ceil(diff / (1000 * 60 * 60 * 24));
  let text = diff < 0 ? 'Deadline passed' : daysLeft === 0 ? 'Due today!' : daysLeft === 1 ? 'Due tomorrow' : `${daysLeft} days remaining`;
  let color = diff < 0 || daysLeft <= 1 ? 'var(--color-danger)' : daysLeft <= 7 ? 'var(--color-warning)' : 'var(--color-text-primary)';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', color, marginTop: '8px' }}>
      <span>📅</span>
      <span>Deadline: {d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
      <span style={{ fontWeight: 500 }}>({text})</span>
    </div>
  );
}

function ConfirmModal({ isOpen, title, message, onConfirm, onCancel, confirmText = 'Confirm', confirmStyle = {}, loading }) {
  if (!isOpen) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
      <div role="alertdialog" aria-modal="true" style={{ background: 'var(--color-bg-primary)', borderRadius: '12px', padding: '24px', maxWidth: '400px', width: '90%', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '1.2rem', color: 'var(--color-text-primary)' }}>{title}</h3>
        <p style={{ margin: '0 0 20px', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>{message}</p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
          <button onClick={onCancel} disabled={loading} style={{ padding: '10px 20px', borderRadius: '8px', border: '1px solid var(--color-border)', background: 'var(--color-bg-primary)', color: 'var(--color-text-primary)', fontWeight: 500, cursor: 'pointer' }}>Cancel</button>
          <button onClick={onConfirm} disabled={loading} style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', background: confirmStyle.background || 'var(--color-danger)', color: 'var(--color-badge-text)', fontWeight: 500, cursor: 'pointer', ...confirmStyle }}>{loading ? 'Processing...' : confirmText}</button>
        </div>
      </div>
    </div>
  );
}

// --- Dashboard Page (built from scratch) ---
function DashboardPage({ studentInfo, previewMode, previewState, setPreviewState, isFormOpen: isFormOpenProp, previewSelectionWindow }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [preferencesResponse, setPreferencesResponse] = useState(null);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  const preferencesWindow = preferencesResponse?.meta?.selection_window || null;
  const selectionWindow = preferencesWindow ?? previewSelectionWindow ?? null;
  const isFormOpen = selectionWindow != null ? !!selectionWindow?.is_open : (isFormOpenProp ?? false);

  const displayState = useMemo(() => {
    if (previewMode) return previewState;
    if (!preferencesResponse?.data) return 'not_started';
    const tracks = preferencesResponse.data;
    const hasSubmitted = tracks.some(t => t.student_preference?.status === 'submitted');
    const hasDraft = tracks.some(t => t.student_preference?.status === 'draft');
    if (hasSubmitted) return isFormOpen ? 'submitted_editable' : 'submitted_locked';
    if (hasDraft) return 'draft';
    return 'not_started';
  }, [previewMode, previewState, preferencesResponse, isFormOpen]);

  const selectedTracks = useMemo(() => {
    if (!preferencesResponse?.data) return [];
    return preferencesResponse.data
      .filter(t => t.student_preference)
      .sort((a, b) => (a.student_preference?.track_rank ?? 99) - (b.student_preference?.track_rank ?? 99));
  }, [preferencesResponse]);

  useEffect(() => {
    if (previewMode) {
      setLoading(false);
      return;
    }
    const fetchData = async () => {
      try {
        setLoading(true);
        const [, prefsRes] = await Promise.all([
          studentAPI.getProfile().catch(() => ({ data: null })),
          studentPreferencesAPI.get().catch(() => null),
        ]);
        if (prefsRes) setPreferencesResponse(prefsRes);
      } catch (err) {
        console.error('Failed to fetch dashboard data:', err);
        setError('Failed to load data. Please try again.');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [previewMode]);

  const base = previewMode ? '/student/preview' : '/student';
  const handleStartEnrollment = () => navigate(`${base}/enroll`);
  const handleContinue = () => navigate(`${base}/enroll`);
  const handleEditSubmission = () => navigate(`${base}/enroll`);
  const toast = useToast();
  const handleWithdraw = async () => {
    setWithdrawing(true);
    try {
      await studentPreferencesAPI.withdraw();
      const prefs = await studentPreferencesAPI.get();
      setPreferencesResponse(prefs);
    } catch (err) {
      console.error('Withdraw failed:', err);
      if (err.status === 403) {
        toast.error(err.message || 'Enrollment is closed.');
        navigate(base);
      } else {
        toast.error(err.message || 'Failed to withdraw. Please try again.');
      }
    } finally {
      setWithdrawing(false);
      setShowWithdrawModal(false);
    }
  };

  const actionButtons = (() => {
    if (!isFormOpen) {
      if (displayState === 'submitted_locked' || displayState === 'submitted_editable') {
        return [{ label: 'View Submission', onClick: handleContinue, primary: true }];
      }
      return [];
    }
    switch (displayState) {
      case 'not_started': return [{ label: 'Start Enrollment', onClick: handleStartEnrollment, primary: true }];
      case 'draft': return [
        { label: 'Continue Editing', onClick: handleContinue, primary: true },
        { label: 'Clear All', onClick: () => setShowWithdrawModal(true), primary: false, danger: true },
      ];
      case 'submitted_editable': return [
        { label: 'Edit Submission', onClick: handleEditSubmission, primary: true },
        { label: 'Withdraw Submission', onClick: () => setShowWithdrawModal(true), primary: false, danger: true },
      ];
      case 'submitted_locked': return [{ label: 'View Submission', onClick: handleContinue, primary: true }];
      default: return [{ label: 'Start Enrollment', onClick: handleStartEnrollment, primary: true }];
    }
  })();

  if (loading) return <div style={{ padding: '60px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>Loading...</div>;
  if (error) return (
    <div style={{ padding: '60px', textAlign: 'center' }}>
      <div style={{ color: 'var(--color-danger)', marginBottom: '16px' }}>{error}</div>
      <button onClick={() => window.location.reload()} style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', background: 'var(--color-accent-dark)', color: 'var(--color-badge-text)', cursor: 'pointer' }}>Retry</button>
    </div>
  );

  const firstName = studentInfo?.first_name || studentInfo?.name?.split(' ')[0] || 'Student';

  return (
    <div className="animate-fade-in">
      {previewMode && (
        <div style={{ marginBottom: '20px', padding: '12px 16px', background: 'var(--color-warning-bg)', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--color-warning-text)' }}>Preview State:</span>
          <select value={previewState} onChange={e => setPreviewState(e.target.value)} aria-label="Preview state" style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--color-warning)', background: 'var(--color-bg-primary)', fontSize: '0.9rem', cursor: 'pointer' }}>
            {['not_started', 'draft', 'submitted_editable', 'submitted_locked'].map(s => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
        </div>
      )}

      <div style={{ marginBottom: '24px' }}>
        <h2 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--color-text-primary)' }}>Welcome back, {firstName}!</h2>
        {selectionWindow?.year_label && <p style={{ margin: '8px 0 0', color: 'var(--color-text-secondary)', fontSize: '0.95rem' }}>Academic Year: {selectionWindow.year_label}</p>}
      </div>

      {!isFormOpen && (
        <div style={{ padding: '16px 20px', background: 'var(--color-danger-bg)', borderRadius: '12px', border: '1px solid var(--color-danger-light)', marginBottom: '24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '1.5rem' }}>🔒</span>
          <div>
            <h4 style={{ margin: 0, color: 'var(--color-danger-dark)', fontSize: '1rem' }}>Enrollment Closed</h4>
            <p style={{ margin: '4px 0 0', color: 'var(--color-danger-dark)', fontSize: '0.9rem' }}>The enrollment form is currently closed. You cannot modify your selections at this time.</p>
          </div>
        </div>
      )}

      <div className="dashboard-cards-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px', marginBottom: '32px' }}>
        <div className="dashboard-card status-card" style={{ background: 'var(--color-bg-secondary)', borderRadius: '12px', padding: '1.5rem', border: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--color-text-primary)' }}>Enrollment Status</h3>
            <StatusBadge status={displayState} />
          </div>
          <div style={{ marginBottom: '1rem' }}>
            <div style={{ marginBottom: '0.75rem' }}>
              <label style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '4px' }}>Deadline</label>
              <DeadlineInfo deadline={selectionWindow?.window_ends_at} />
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', display: 'block', marginBottom: '4px' }}>Form Availability</label>
              <FormStatusBadge isOpen={isFormOpen} />
            </div>
          </div>
          <div className="status-card-progress" style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>Progress</span>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-accent)' }}>
                {displayState === 'submitted_locked' || displayState === 'submitted_editable' ? '100%' :
                  displayState === 'draft' ? '50%' : '0%'}
              </span>
            </div>
            <div className="progress-bar" style={{ height: 6, background: 'var(--color-bg-tertiary)', borderRadius: 3, overflow: 'hidden' }}>
              <div
                className="progress-fill"
                style={{
                  height: '100%',
                  width: displayState === 'submitted_locked' || displayState === 'submitted_editable' ? '100%' :
                    displayState === 'draft' ? '50%' : '5%',
                  background: 'var(--color-accent)',
                  borderRadius: 3,
                  transition: 'width 0.3s ease',
                }}
              />
            </div>
            <div className="steps-indicator" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.35rem', fontSize: '0.65rem', color: 'var(--color-text-muted)' }}>
              <span className={displayState !== 'not_started' ? 'completed' : 'active'}>Tracks</span>
              <span className={selectedTracks.length > 0 ? 'completed' : ''}>Modules</span>
              <span className={displayState.includes('submitted') ? 'completed' : ''}>Submit</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {actionButtons.map((btn, idx) => (
              <button key={idx} onClick={btn.onClick} className={`btn ${btn.primary ? 'btn-primary' : 'btn-secondary'} ${btn.danger ? 'btn-danger' : ''}`} style={{ padding: '8px 16px', borderRadius: '8px', fontSize: '0.9rem', cursor: 'pointer', border: btn.danger ? '1px solid var(--color-danger)' : 'none' }}>
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="dashboard-card selections-card" style={{ background: 'var(--color-bg-secondary)', borderRadius: '12px', padding: '1.5rem', border: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--color-text-primary)' }}>My Selections</h3>
            <span style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', fontWeight: 500 }}>{selectedTracks.length}/2 Tracks</span>
          </div>
          {selectedTracks.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', background: 'var(--color-bg-tertiary)', borderRadius: '8px', color: 'var(--color-text-secondary)' }}>
              <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📂</div>
              <p style={{ margin: 0 }}>You haven't selected any tracks yet.</p>
              {isFormOpen && (
                <button onClick={handleStartEnrollment} className="btn btn-primary" style={{ marginTop: '0.75rem', padding: '8px 16px' }}>Start Selection</button>
              )}
            </div>
          ) : (
            <StudentSelectionsView preferencesResponse={preferencesResponse} />
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={showWithdrawModal}
        title="Withdraw Submission?"
        message={displayState === 'submitted_editable' || displayState === 'submitted_locked'
          ? 'Are you sure you want to withdraw your submission? This will delete all your track and module selections. You will need to resubmit before the deadline.'
          : 'Are you sure you want to clear all your selections? This action cannot be undone.'}
        onConfirm={handleWithdraw}
        onCancel={() => setShowWithdrawModal(false)}
        confirmText="Yes, Clear All"
        confirmStyle={{ background: 'var(--color-danger)' }}
        loading={withdrawing}
      />
    </div>
  );
}

// --- Stepper ---
function EnrollmentStepper({ step, totalSteps = 2 }) {
  const steps = [
    { num: 1, label: 'Primary' },
    { num: 2, label: 'Secondary' },
  ].slice(0, totalSteps);
  return (
    <div className="enrollment-stepper">
      {steps.map((s, i) => (
        <React.Fragment key={s.num}>
          <div className={`enrollment-stepper__step ${step >= s.num ? 'completed' : ''} ${step === s.num ? 'active' : ''}`}>
            <span className="enrollment-stepper__dot">{step > s.num ? '✓' : s.num}</span>
            <span className="enrollment-stepper__label">{s.label}</span>
          </div>
          {i < steps.length - 1 && <div className="enrollment-stepper__connector" />}
        </React.Fragment>
      ))}
    </div>
  );
}

// --- Enrollment Flow ---
function EnrollmentFlow({ studentInfo, previewMode }) {
  const navigate = useNavigate();
  const toast = useToast();
  const base = previewMode ? '/student/preview' : '/student';
  const [step, setStep] = useState(1);
  const [userSelection, setUserSelection] = useState({ tracks: [], modules: {} });
  const [submitting, setSubmitting] = useState(false);
  const [preferencesResponse, setPreferencesResponse] = useState(null);

  // Fetch preferences for pre-fill (draft/submitted)
  useEffect(() => {
    if (previewMode) return;
    studentPreferencesAPI.get()
      .then(res => setPreferencesResponse(res))
      .catch(() => setPreferencesResponse(null));
  }, [previewMode]);

  // Initialize userSelection from draft when preferencesResponse loads
  useEffect(() => {
    if (!preferencesResponse?.data) return;
    const prefTracks = preferencesResponse.data
      .filter(t => t.student_preference)
      .sort((a, b) => (a.student_preference?.track_rank ?? 99) - (b.student_preference?.track_rank ?? 99));
    if (prefTracks.length === 0) return;
    const tracks = prefTracks.map(t => ({
      id: String(t.track_id),
      name: t.track_name || t.name,
      color: t.color_hex || t.color || '#3b82f6',
    }));
    const modules = {};
    prefTracks.forEach(t => {
      const prefs = (t.student_preference?.modules || [])
        .sort((a, b) => (a.preference_rank ?? 0) - (b.preference_rank ?? 0));
      if (prefs.length > 0) {
        modules[String(t.track_id)] = prefs.map(p => ({
          module_id: p.module_id,
          preference_rank: p.preference_rank,
          category: p.category ?? 'mandatory',
        }));
      }
    });
    setUserSelection(prev => {
      if (prev.tracks.length > 0) return prev;
      return { tracks, modules };
    });
  }, [preferencesResponse]);

  const primaryTrack = userSelection.tracks[0] || null;
  const secondaryTrack = userSelection.tracks[1] || null;

  const handleStepComplete = async (track, modulesPayload) => {
    const existingSecondary = userSelection.tracks[1];
    const newTracks = step === 1
      ? [track, existingSecondary && existingSecondary.id !== track.id ? existingSecondary : null].filter(Boolean)
      : [primaryTrack, track];
    const newModules = { ...userSelection.modules, [track.id]: modulesPayload };
    setUserSelection({ tracks: newTracks, modules: newModules });

    if (step === 1) {
      setStep(2);
      return;
    }

    if (previewMode) {
      alert('Preview Mode: Submission would be sent here in student mode.');
      navigate(base);
      return;
    }

    setSubmitting(true);
    try {
      await studentPreferencesAPI.save({
        status: 'submitted',
        track_preferences: newTracks.map((t, i) => ({ track_id: parseInt(t.id, 10), preference_rank: i + 1 })),
        module_preferences: newTracks.map(t => ({
          track_id: parseInt(t.id, 10),
          modules: (newModules[t.id] || []).map((m, i) => ({
            module_id: parseInt(m.module_id ?? m.id, 10),
            preference_rank: i + 1,
            category: m.category ?? (i < 2 ? 'mandatory' : 'extra'),
          })),
        })),
      });
      toast.success('Selection Complete! Your preferences have been saved.');
      navigate(base);
    } catch (err) {
      if (err.status === 403) {
        toast.error(err.message || 'Enrollment is closed.');
        navigate(base);
      } else {
        const msg = err.errors ? Object.entries(err.errors).map(([f, m]) => `${f}: ${Array.isArray(m) ? m[0] : m}`).join('\n') : err.message;
        toast.error(`Failed to save preferences: ${msg}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveDraft = async (track, modulesPayload) => {
    if (previewMode) return;
    const tracksSoFar = step === 1 ? [track] : [primaryTrack, track];
    const modulesSoFar = step === 1 ? { [track.id]: modulesPayload } : { ...userSelection.modules, [track.id]: modulesPayload };
    setSubmitting(true);
    try {
      await studentPreferencesAPI.save({
        status: 'draft',
        track_preferences: tracksSoFar.map((t, i) => ({ track_id: parseInt(t.id, 10), preference_rank: i + 1 })),
        module_preferences: tracksSoFar.map(t => ({
          track_id: parseInt(t.id, 10),
          modules: (modulesSoFar[t.id] || []).map((m, i) => ({
            module_id: parseInt(m.module_id ?? m.id, 10),
            preference_rank: i + 1,
            category: m.category ?? (i < 2 ? 'mandatory' : 'extra'),
          })),
        })),
      });
      setUserSelection({ tracks: tracksSoFar, modules: modulesSoFar });
      const res = await studentPreferencesAPI.get();
      setPreferencesResponse(res);
    } catch (err) {
      if (err.status === 403) {
        toast.error(err.message || 'Enrollment is closed.');
        navigate(base);
      } else {
        const msg = err.errors ? Object.entries(err.errors).map(([f, m]) => `${f}: ${Array.isArray(m) ? m[0] : m}`).join('\n') : err.message;
        toast.error(`Failed to save draft: ${msg}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackToStep1 = () => setStep(1);

  return (
    <div className="enrollment-flow">
      <div style={{ marginBottom: '16px' }}>
        <button
          type="button"
          onClick={() => navigate(base)}
          className="enrollment-back-btn"
        >
          ← Back to Dashboard
        </button>
      </div>

      <EnrollmentStepper step={step} totalSteps={2} />

      <div className="enrollment-flow__layout">
        <div className="enrollment-flow__main">
          {step === 1 && (
            <TrackAndModulesStep
              stepLabel="Step 1: Primary track and modules"
              stepNumber={1}
              availableTracks={[]}
              initialTrack={primaryTrack}
              initialModules={primaryTrack ? userSelection.modules[primaryTrack.id] : null}
              onComplete={handleStepComplete}
              onBack={null}
              onSaveDraft={handleSaveDraft}
              isLastStep={false}
              submitting={submitting}
            />
          )}
          {step === 2 && (
            <>
              <TrackAndModulesStep
                stepLabel="Step 2: Secondary track and modules"
                stepNumber={2}
                availableTracks={primaryTrack ? [primaryTrack] : []}
                initialTrack={secondaryTrack}
                initialModules={secondaryTrack ? userSelection.modules[secondaryTrack.id] : null}
                onComplete={handleStepComplete}
                onBack={handleBackToStep1}
                onSaveDraft={handleSaveDraft}
                isLastStep={true}
                submitting={submitting}
              />
              {submitting && (
                <div className="enrollment-saving">
                  ⏳ Saving...
                </div>
              )}
            </>
          )}
        </div>

        <aside className="enrollment-flow__preview">
          <div className="selection-preview-card">
            <h3 className="selection-preview-card__title">Your selection</h3>
            <SelectionPreview
              userSelection={userSelection}
              preferencesResponse={preferencesResponse}
              compact={false}
            />
          </div>
        </aside>
      </div>

      <div className="enrollment-flow__preview-mobile">
        <div className="selection-preview-card selection-preview-card--collapsible">
          <SelectionPreview
            userSelection={userSelection}
            preferencesResponse={preferencesResponse}
            compact={true}
          />
        </div>
      </div>
    </div>
  );
}

// --- Main StudentDashboard ---
export default function StudentDashboard({ previewMode = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [studentInfo, setStudentInfo] = useState(null);
  const [loading, setLoading] = useState(!previewMode);
  const [error, setError] = useState(null);
  const [previewState, setPreviewState] = useState('not_started');

  const { data: enrollmentData, isLoading: enrollmentLoading } = useQuery({
    queryKey: ['enrollmentStatus'],
    queryFn: async () => {
      const res = await analyticsAPI.getEnrollmentStatus();
      return res?.data || res;
    },
    staleTime: 15000,
    refetchOnWindowFocus: true,
  });
  const enrollmentStatus = enrollmentData ?? {};
  const isFormOpen = enrollmentLoading ? false : (enrollmentStatus?.is_open ?? false);

  const isEnrollRoute = location.pathname.includes('/enroll');

  // Route guard: block /enroll when form is closed, redirect to dashboard with toast
  useEffect(() => {
    if (!enrollmentLoading && !isFormOpen && isEnrollRoute) {
      toast.warning('The enrollment form is closed.');
    }
  }, [enrollmentLoading, isFormOpen, isEnrollRoute, toast]);

  useEffect(() => {
    if (previewMode) {
      setStudentInfo({ name: 'Preview Mode', first_name: 'Preview', id: 'ADMIN-PREVIEW', email: 'admin@york.cityofyork.ac', department: 'Computer Science Department' });
      setLoading(false);
      return;
    }
    studentAPI.getProfile()
      .then(res => {
        const u = res?.data || res || {};
        setStudentInfo({ name: `${u.first_name || ''} ${u.last_name || ''}`.trim() || 'Student', first_name: u.first_name, id: u.user_id, email: u.email, department: 'Computer Science Department' });
      })
      .catch(err => {
        console.error('Failed to fetch profile:', err);
        setError('Failed to load student profile.');
      })
      .finally(() => setLoading(false));
  }, [previewMode]);

  if (loading) return <div className="p-8 text-center">Loading profile...</div>;
  if (error) return <div className="p-8 text-center text-red-500">{error}</div>;
  if (!studentInfo) return <div className="p-8 text-center">Loading student data...</div>;

  if (!enrollmentLoading && !isFormOpen && isEnrollRoute) {
    return <Navigate to={previewMode ? '/student/preview' : '/student'} replace />;
  }

  const previewBanner = previewMode ? <PreviewBanner onBack={() => navigate('/')} /> : null;

  return (
    <>
      {previewBanner}
      <div className="student-layout" style={{ paddingTop: previewMode ? '50px' : '0' }}>
        <div className="student-container">
          <StudentHeader name={studentInfo.name} id={studentInfo.id} email={studentInfo.email} department={studentInfo.department} />
          {isEnrollRoute ? (
            <EnrollmentFlow studentInfo={studentInfo} previewMode={previewMode} />
          ) : (
            <DashboardPage
              studentInfo={studentInfo}
              previewMode={previewMode}
              previewState={previewState}
              setPreviewState={setPreviewState}
              isFormOpen={isFormOpen}
              previewSelectionWindow={previewMode ? { is_open: isFormOpen, window_ends_at: enrollmentStatus?.deadline } : null}
            />
          )}
        </div>
      </div>
    </>
  );
}
