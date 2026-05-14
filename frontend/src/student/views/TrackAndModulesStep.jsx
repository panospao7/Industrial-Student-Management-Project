import React, { useState, useEffect } from 'react';
import { getAuthToken } from '../../services/api';
import ModuleSelection from './ModuleSelection';

/**
 * Combined step: pick one track and its modules together.
 * Used for both primary (step 1) and secondary (step 2) track selection.
 */
export default function TrackAndModulesStep({
  stepLabel,
  stepNumber,
  availableTracks,
  initialTrack,
  initialModules,
  onComplete,
  onBack,
  onSaveDraft,
  isLastStep,
  submitting,
}) {
  const [selectedTrack, setSelectedTrack] = useState(initialTrack || null);
  const [pool, setPool] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchTracks = async () => {
      try {
        const apiBase = process.env.REACT_APP_API_BASE_URL || 'http://localhost:8000';
        const res = await fetch(`${apiBase}/api/student/tracks`, {
          headers: { Authorization: `Bearer ${getAuthToken()}`, Accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const response = await res.json();
        const rawTracks = response.data || [];
        const seen = new Set();
        const formatted = rawTracks
          .filter(t => t.is_active === 1 || t.is_active === true)
          .map(t => ({
            id: String(t.track_id || t.id),
            name: t.track_name || t.name,
            color: t.color_hex || t.color || '#3b82f6',
          }))
          .filter(t => {
            if (seen.has(t.id)) return false;
            seen.add(t.id);
            return true;
          });
        const excludeIds = new Set((availableTracks || []).map(t => String(t.id)));
        setPool(formatted.filter(t => !excludeIds.has(t.id)));
      } catch (err) {
        console.error('Failed to load tracks:', err);
        setError('Unable to load tracks. Please try again.');
      } finally {
        setLoading(false);
      }
    };
    fetchTracks();
  }, [availableTracks]);

  useEffect(() => {
    if (initialTrack) {
      setSelectedTrack(initialTrack);
    }
  }, [initialTrack]);

  const handleTrackSelect = (track) => {
    setSelectedTrack(track);
  };

  const handleComplete = (modulesPayload) => {
    onComplete(selectedTrack, modulesPayload);
  };

  const handleSaveDraft = async (modulesPayload) => {
    if (!onSaveDraft || !selectedTrack) return;
    await onSaveDraft(selectedTrack, modulesPayload);
  };

  if (loading) {
    return (
      <div className="enroll-step">
        <div className="enroll-step__loading">Loading tracks...</div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="enroll-step">
        <div className="enroll-step__error">{error}</div>
        {onBack && (
          <button type="button" onClick={onBack} className="enroll-action-btn enroll-action-btn--secondary">
            Back
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="track-modules-step">
      <header className="enroll-step__header">
        <h2>{stepLabel}</h2>
        <p>
          {selectedTrack
            ? `Choose your optional modules for ${selectedTrack.name}.`
            : 'Select your track first, then pick its optional modules.'}
        </p>

        {stepNumber === 1 && !selectedTrack && (
          <div style={{ marginTop: '1rem', padding: '1rem', backgroundColor: 'var(--color-info-light)', borderRadius: '8px', color: 'var(--color-info-dark)', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.875rem' }}>
            <strong style={{ fontSize: '1rem' }}>Procedure Reminder:</strong>
            <ul style={{ paddingLeft: '1.5rem', margin: 0, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <li>For your submission, you must pick exactly <strong>2 tracks</strong>.</li>
              <li>Your <strong>first choice</strong> will be the track you are assigned to by default.</li>
              <li>If your first choice cannot take place (or under other circumstances), you may be assigned your <strong>second option</strong>.</li>
              <li>You can <strong>Save Draft</strong> at any time to preserve your progress without fully submitting.</li>
              <li>Ensure you complete the <strong>Submit</strong> action before the form deadline.</li>
            </ul>
          </div>
        )}
      </header>

      {/* Track selection - click to pick one */}
      <section className="track-pick-section">
        <h3 className="track-pick-section__title">
          {stepNumber === 1 ? '1. Choose your primary track' : '1. Choose your secondary track'}
        </h3>
        <div className="track-pick-grid">
          {pool.map((track) => (
            <button
              key={track.id}
              type="button"
              className={`track-pick-card ${selectedTrack?.id === track.id ? 'track-pick-card--selected' : ''}`}
              onClick={() => handleTrackSelect(track)}
              style={selectedTrack?.id === track.id ? {
                borderColor: track.color,
                background: `${track.color}20`,
              } : { '--track-color': track.color }}
            >
              <span className="track-pick-card__indicator" style={{ background: track.color }} />
              <span className="track-pick-card__name">{track.name}</span>
              {selectedTrack?.id === track.id && (
                <span className="track-pick-card__check" aria-hidden>✓</span>
              )}
            </button>
          ))}
        </div>
      </section>

      {/* Module selection - shown once track is selected */}
      {selectedTrack && (
        <section className="track-modules-section">
          <h3 className="track-pick-section__title">
            2. Choose optional modules for {selectedTrack.name}
          </h3>
          <ModuleSelection
            selectedTrack={selectedTrack}
            onComplete={handleComplete}
            onBack={onBack}
            onSaveDraft={handleSaveDraft}
            isLastTrack={isLastStep}
            backLabel={onBack ? '← Back' : undefined}
            useActionBar
            hideHeader
          />
        </section>
      )}
    </div>
  );
}
