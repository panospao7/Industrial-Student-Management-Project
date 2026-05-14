import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, Send } from 'lucide-react';
import { studentPreferencesAPI, studentAPI } from '../../services/api';

const emptyTrackSlots = [
  { rank: 1, trackId: null },
  { rank: 2, trackId: null },
];

const StudentSelectionPanel = ({ onBack }) => {
  const queryClient = useQueryClient();
  const [trackSlots, setTrackSlots] = useState(emptyTrackSlots);
  const [activeSlot, setActiveSlot] = useState(1);
  const [moduleSelections, setModuleSelections] = useState({});
  const [formMessage, setFormMessage] = useState(null);
  const [formError, setFormError] = useState(null);
  const initializedRef = useRef(false);

  const {
    data: preferencesResponse,
    isLoading: preferencesLoading,
    error: preferencesError,
  } = useQuery({
    queryKey: ['studentPreferences'],
    queryFn: () => studentPreferencesAPI.get(),
  });

  const {
    data: profileResponse,
    error: profileError,
  } = useQuery({
    queryKey: ['studentProfile'],
    queryFn: () => studentAPI.getProfile(),
    retry: 1,
  });

  const selectionWindow = preferencesResponse?.meta?.selection_window;
  const tracks = useMemo(() => preferencesResponse?.data || [], [preferencesResponse?.data]);
  const tracksById = useMemo(() => {
    return tracks.reduce((acc, track) => {
      acc[track.track_id] = track;
      return acc;
    }, {});
  }, [tracks]);

  const buildModuleTemplate = (track) => {
    const requirements = track.optional_requirement || {};
    const mandatorySlots = Math.max(requirements.mandatory_count || 0, 0);
    const extraSlots = Math.max(requirements.effective_extra || 0, 0);

    return {
      mandatory: Array(mandatorySlots).fill(null),
      extra: Array(extraSlots).fill(null),
    };
  };

  // Prefill track slots and module selections once data is available
  useEffect(() => {
    if (!tracks.length || initializedRef.current) return;

    const sortedPreferences = tracks
      .filter((track) => track.student_preference?.track_rank)
      .sort(
        (a, b) =>
          (a.student_preference?.track_rank || 0) - (b.student_preference?.track_rank || 0)
      )
      .slice(0, 2);

    if (sortedPreferences.length) {
      const nextSlots = emptyTrackSlots.map((slot, index) => ({
        ...slot,
        trackId: sortedPreferences[index]?.track_id ?? null,
      }));
      setTrackSlots(nextSlots);

      const prefilledModules = {};
      sortedPreferences.forEach((track) => {
        const template = buildModuleTemplate(track);
        const modules = (track.student_preference?.modules || []).sort(
          (a, b) => a.preference_rank - b.preference_rank
        );
        const mandatory = modules
          .filter((module) => module.category === 'mandatory')
          .map((module) => module.module_id);
        const extra = modules
          .filter((module) => module.category === 'extra')
          .map((module) => module.module_id);

        prefilledModules[track.track_id] = {
          mandatory: template.mandatory.map((_, idx) => mandatory[idx] ?? null),
          extra: template.extra.map((_, idx) => extra[idx] ?? null),
        };
      });

      setModuleSelections(prefilledModules);
    }

    initializedRef.current = true;
  }, [tracks]);

  const isWindowOpen = selectionWindow?.is_open !== false;

  const assignTrackToSlot = (rank, trackId) => {
    setTrackSlots((prev) => {
      const existingSlotIndex = prev.findIndex((slot) => slot.trackId === trackId);
      const nextSlots = prev.map((slot) => ({ ...slot }));

      if (existingSlotIndex !== -1) {
        nextSlots[existingSlotIndex].trackId = null;
      }

      nextSlots[rank - 1].trackId = trackId;
      return nextSlots;
    });

    if (trackId && !moduleSelections[trackId]) {
      const track = tracksById[trackId];
      if (track) {
        setModuleSelections((prev) => ({
          ...prev,
          [trackId]: buildModuleTemplate(track),
        }));
      }
    }

    setActiveSlot(rank === 1 ? 2 : 1);
  };

  const removeTrackFromSlot = (rank) => {
    setTrackSlots((prev) =>
      prev.map((slot) => (slot.rank === rank ? { ...slot, trackId: null } : slot))
    );
  };

  const updateModuleSelection = (trackId, type, index, moduleId) => {
    const normalizedModuleId =
      moduleId === null || moduleId === '' ? null : Number(moduleId);

    setModuleSelections((prev) => {
      const current = prev[trackId] || { mandatory: [], extra: [] };
      const cloned = {
        mandatory: [...current.mandatory],
        extra: [...current.extra],
      };

      // Prevent duplicates across mandatory + extra
      if (normalizedModuleId) {
        const alreadyUsed =
          cloned.mandatory.includes(normalizedModuleId) ||
          cloned.extra.includes(normalizedModuleId);
        if (alreadyUsed) {
          // Remove from wherever it currently exists
          cloned.mandatory = cloned.mandatory.map((value) =>
            value === normalizedModuleId ? null : value
          );
          cloned.extra = cloned.extra.map((value) =>
            value === normalizedModuleId ? null : value
          );
        }
      }

      cloned[type][index] = normalizedModuleId || null;

      return {
        ...prev,
        [trackId]: cloned,
      };
    });
  };

  const buildPayload = (status) => {
    const track_preferences = trackSlots
      .filter((slot) => slot.trackId)
      .map((slot) => ({
        track_id: slot.trackId,
        preference_rank: slot.rank,
      }));

    const module_preferences = track_preferences.map((pref) => {
      const selections = moduleSelections[pref.track_id] || { mandatory: [], extra: [] };
      const modules = [];

      selections.mandatory.forEach((moduleId, index) => {
        if (moduleId) {
          modules.push({
            module_id: moduleId,
            category: 'mandatory',
            preference_rank: index + 1,
          });
        }
      });

      selections.extra.forEach((moduleId, index) => {
        if (moduleId) {
          modules.push({
            module_id: moduleId,
            category: 'extra',
            preference_rank: selections.mandatory.length + index + 1,
          });
        }
      });

      return {
        track_id: pref.track_id,
        modules,
      };
    });

    return {
      status,
      track_preferences,
      module_preferences,
    };
  };

  const validateBeforeSubmit = () => {
    const issues = [];

    const filledTracks = trackSlots.filter((slot) => slot.trackId);
    if (filledTracks.length < 2) {
      issues.push('Please choose primary and secondary tracks.');
    }

    filledTracks.forEach((slot) => {
      const track = tracksById[slot.trackId];
      if (!track) return;
      const requirements = track.optional_requirement || {};
      const selected = moduleSelections[slot.trackId] || { mandatory: [], extra: [] };
      const mandatoryFilled = selected.mandatory.filter(Boolean).length;
      const extraFilled = selected.extra.filter(Boolean).length;

      if (mandatoryFilled < (requirements.mandatory_count || 0)) {
        issues.push(
          `${track.track_name}: select ${requirements.mandatory_count} required modules.`
        );
      }

      if (extraFilled < (requirements.effective_extra || 0)) {
        issues.push(
          `${track.track_name}: select ${requirements.effective_extra} fallback modules.`
        );
      }
    });

    return issues;
  };

  const mutation = useMutation({
    mutationFn: (payload) => studentPreferencesAPI.save(payload),
    onSuccess: (_, variables) => {
      setFormMessage(
        variables.status === 'submitted'
          ? 'Preferences submitted successfully.'
          : 'Draft saved.'
      );
      setFormError(null);
      queryClient.invalidateQueries({ queryKey: ['studentPreferences'] });
    },
    onError: async (error) => {
      const fallback = error?.message || 'Failed to save preferences.';
      const validationErrors = error?.errors
        ? Object.values(error.errors)
            .flat()
            .join('\n')
        : null;
      setFormError(validationErrors || fallback);
      setFormMessage(null);
    },
  });

  const handleSave = (status) => {
    if (!isWindowOpen) {
      setFormError('The selection window is closed.');
      return;
    }

    if (status === 'submitted') {
      const validationIssues = validateBeforeSubmit();
      if (validationIssues.length) {
        setFormError(validationIssues.join('\n'));
        setFormMessage(null);
        return;
      }
    }

    mutation.mutate(buildPayload(status));
  };

  const renderTrackCard = (track) => {
    const isSelected = trackSlots.some((slot) => slot.trackId === track.track_id);
    const gradient = `linear-gradient(135deg, ${track.color_hex} 0%, #ffffff 160%)`;
    const disabled = !isWindowOpen;

    return (
      <button
        key={track.track_id}
        className={`student-track-card ${isSelected ? 'selected' : ''}`}
        style={{ backgroundImage: gradient }}
        disabled={disabled}
        onClick={() => assignTrackToSlot(activeSlot, track.track_id)}
      >
        <div className='track-name'>{track.track_name}</div>
      </button>
    );
  };

  const renderModuleSelectors = (trackId) => {
    const track = tracksById[trackId];
    if (!track) return null;
    const selections = moduleSelections[trackId] || buildModuleTemplate(track);
    const available = track.optional_modules || [];

    const makeOptions = (currentType) => {
      const takenIds = [
        ...(selections.mandatory || []),
        ...(selections.extra || []),
      ].filter(Boolean);

      return available.filter((module) => {
        if (!module) return false;
        if (!takenIds.includes(module.module_id)) return true;
        return (
          (currentType === 'mandatory' && selections.mandatory.includes(module.module_id)) ||
          (currentType === 'extra' && selections.extra.includes(module.module_id))
        );
      });
    };

    return (
      <div className='module-selector'>
        <div className='module-section'>
          <h4>
            Required Modules{' '}
            <span>
              ({selections.mandatory.filter(Boolean).length}/
              {selections.mandatory.length})
            </span>
          </h4>
          {selections.mandatory.length === 0 && (
            <p className='module-hint'>No optional modules required for this track.</p>
          )}
          {selections.mandatory.map((value, index) => (
            <select
              key={`mandatory-${trackId}-${index}`}
              className='module-select'
              value={value || ''}
              disabled={!isWindowOpen}
              onChange={(e) =>
                updateModuleSelection(trackId, 'mandatory', index, e.target.value || null)
              }
            >
              <option value=''>Select module</option>
              {makeOptions('mandatory').map((module) => (
                <option key={module.module_id} value={module.module_id}>
                  {module.module_name}
                </option>
              ))}
            </select>
          ))}
        </div>

        {selections.extra.length > 0 && (
          <div className='module-section'>
            <h4>
              Fallback Modules{' '}
              <span>
                ({selections.extra.filter(Boolean).length}/{selections.extra.length})
              </span>
            </h4>
            {selections.extra.map((value, index) => (
              <select
                key={`extra-${trackId}-${index}`}
                className='module-select'
                value={value || ''}
                disabled={!isWindowOpen}
                onChange={(e) =>
                  updateModuleSelection(trackId, 'extra', index, e.target.value || null)
                }
              >
                <option value=''>Select module</option>
                {makeOptions('extra').map((module) => (
                  <option key={module.module_id} value={module.module_id}>
                    {module.module_name}
                  </option>
                ))}
              </select>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderSlot = (slot) => {
    const selectedTrack = tracksById[slot.trackId];
    return (
      <div
        key={slot.rank}
        className={`preference-slot ${activeSlot === slot.rank ? 'active' : ''}`}
      >
        <div className='slot-header'>
          <div>
            <p className='slot-label'>Preference {slot.rank}</p>
            <p className='slot-value'>
              {selectedTrack ? selectedTrack.track_name : 'Not selected'}
            </p>
          </div>
          <div className='slot-actions'>
            {selectedTrack && (
              <button
                className='slot-button danger'
                disabled={!isWindowOpen}
                onClick={() => removeTrackFromSlot(slot.rank)}
              >
                Clear
              </button>
            )}
          </div>
        </div>
        {selectedTrack && (
          <div className='slot-body'>
            <p className='slot-description'>{selectedTrack.description}</p>
            {renderModuleSelectors(selectedTrack.track_id)}
          </div>
        )}
      </div>
    );
  };

  const profile = profileResponse?.data;
  const windowDates =
    selectionWindow?.window_starts_at && selectionWindow?.window_ends_at
      ? `${selectionWindow.window_starts_at} → ${selectionWindow.window_ends_at}`
      : null;

  return (
    <div className='student-panel'>
      <div className='panel-header'>
        <div>
          <p className='student-name'>
            {profile ? `${profile.first_name} ${profile.last_name}` : 'Student'}
          </p>
          <p className='student-meta'>
            {profile?.email} {profile?.current_year ? `• ${profile.current_year}` : ''}
          </p>
          {profileError && (
            <p className='error-message'>
              Failed to load student profile. Ensure you are authenticated as a student.
            </p>
          )}
        </div>
        {selectionWindow && (
          <div className='window-banner'>
            <span className={`status-dot ${isWindowOpen ? 'open' : 'closed'}`} />
            {isWindowOpen ? 'Selection window is open' : 'Selection window is closed'}
            {windowDates && <span className='window-dates'>{windowDates}</span>}
          </div>
        )}
      </div>

      {preferencesLoading && <p className='loading-message'>Loading tracks…</p>}
      {preferencesError && (
        <p className='error-message'>
          Failed to load track preferences. {preferencesError.message}
        </p>
      )}

      {!preferencesLoading && !preferencesError && (
        <div className='student-grid'>
          <section className='track-column'>
            <h3>Choose Your Tracks</h3>
            <p>Select a track and assign it to an active preference slot.</p>
            <div className='track-card-vertical'>
              {tracks.map((track) => renderTrackCard(track))}
            </div>
          </section>

          <section className='preference-column'>
            <h3>Your Preference Order</h3>
            <div className='preference-slots'>
              {trackSlots.map((slot) => renderSlot(slot))}
            </div>
          </section>
        </div>
      )}

      {(formMessage || formError) && (
        <div className={`form-feedback ${formError ? 'error' : 'success'}`}>
          {formError || formMessage}
        </div>
      )}

      <div className='form-actions'>
        <button
          className='secondary-button'
          disabled={mutation.isPending || !isWindowOpen}
          onClick={() => handleSave('draft')}
        >
          <Save size={16} />
          Save Draft
        </button>
        <button
          className='primary-button'
          disabled={mutation.isPending || !isWindowOpen}
          onClick={() => handleSave('submitted')}
        >
          <Send size={16} />
          Submit Preferences
        </button>
      </div>
    </div>
  );
};

export default StudentSelectionPanel;