import React, { useState, useMemo } from 'react';
import { BookOpen, ChevronDown, ChevronUp } from 'lucide-react';

/**
 * Live preview of user selection during enrollment.
 * Renders the same visual structure as StudentSelectionsView but from in-memory userSelection.
 *
 * @param {Object} userSelection - { tracks: [{id, name, color}], modules: { [trackId]: [{module_id, preference_rank, category}] } }
 * @param {Object} preferencesResponse - Raw response from studentPreferencesAPI.get() for track data lookup
 * @param {boolean} compact - If true, show condensed summary (for mobile collapsed state)
 */
export default function SelectionPreview({ userSelection, preferencesResponse, compact = false }) {
  const [trackView, setTrackView] = useState('primary');
  const [expanded, setExpanded] = useState(!compact);

  const viewData = useMemo(() => {
    const tracks = userSelection?.tracks || [];
    const modulesByTrack = userSelection?.modules || {};
    const tracksData = preferencesResponse?.data || [];
    const commonModules = preferencesResponse?.common_modules || [];

    if (tracks.length === 0) {
      return {
        track: null,
        track_color: null,
        secondary_track: null,
        details: { modules: [] },
      };
    }

    const primaryTrack = tracks[0];
    const secondaryTrack = tracks[1] || null;
    const primaryTrackData = tracksData.find(
      (t) => String(t.track_id) === String(primaryTrack.id) || t.track_name === primaryTrack.name
    );
    const secondaryTrackData = secondaryTrack
      ? tracksData.find(
        (t) => String(t.track_id) === String(secondaryTrack.id) || t.track_name === secondaryTrack.name
      )
      : null;

    const modules = [];

    // Common modules
    commonModules.forEach((m) => {
      modules.push({
        code: m.module_code,
        name: m.module_name,
        credits: m.credits,
        primary_track_type: 'COMMON',
        secondary_track_type: 'COMMON',
        type: 'COMMON',
      });
    });

    const buildTrackModules = (trackData, track, isPrimary) => {
      if (!trackData) return;

      // Core modules
      (trackData.core_modules || []).forEach((m) => {
        modules.push({
          code: m.module_code,
          name: m.module_name,
          credits: m.credits,
          primary_track_type: isPrimary ? 'CORE' : null,
          secondary_track_type: isPrimary ? null : 'CORE',
          type: 'CORE',
        });
      });

      // Optional/fallback from user selection
      const mandatoryCount = trackData.optional_requirement?.mandatory_count ?? 0;
      const optMap = new Map(
        (trackData.optional_modules || []).map((m) => [String(m.module_id), m])
      );
      const prefModules = (modulesByTrack[track.id] || [])
        .sort((a, b) => (a.preference_rank ?? 0) - (b.preference_rank ?? 0));

      prefModules.forEach((pref, idx) => {
        const mod = optMap.get(String(pref.module_id));
        if (mod) {
          const type = idx < mandatoryCount ? 'OPTIONAL' : 'REPLACEMENT_OPTIONAL';
          modules.push({
            code: mod.module_code,
            name: mod.module_name,
            credits: mod.credits,
            primary_track_type: isPrimary ? type : null,
            secondary_track_type: isPrimary ? null : type,
            type,
          });
        }
      });
    };

    buildTrackModules(primaryTrackData, primaryTrack, true);
    if (secondaryTrack && secondaryTrackData) {
      buildTrackModules(secondaryTrackData, secondaryTrack, false);
    }

    return {
      track: primaryTrack.name,
      track_color: primaryTrack.color || null,
      secondary_track: secondaryTrack
        ? { name: secondaryTrack.name, color: secondaryTrack.color }
        : null,
      details: { modules },
    };
  }, [userSelection, preferencesResponse]);

  const student = {
    track: viewData.track,
    track_color: viewData.track_color,
    secondary_track: viewData.secondary_track,
    details: viewData.details,
  };

  const trackCount = userSelection?.tracks?.length || 0;
  const moduleCount = (student.details?.modules || []).length;

  let filteredModules = student.details?.modules || [];
  if (student.secondary_track) {
    filteredModules = student.details.modules.filter((module) => {
      if (trackView === 'primary') return module.primary_track_type !== null;
      return module.secondary_track_type !== null;
    });
  } else {
    filteredModules = student.details.modules.filter((module) => module.primary_track_type !== null);
  }

  const sortedModules = [...filteredModules].sort((a, b) => {
    const typeOrder = { COMMON: 0, CORE: 1, OPTIONAL: 2, REPLACEMENT_OPTIONAL: 3 };
    const aType = trackView === 'primary' ? (a.primary_track_type || a.type) : (a.secondary_track_type || a.type);
    const bType = trackView === 'primary' ? (b.primary_track_type || b.type) : (b.secondary_track_type || b.type);
    const aOrder = typeOrder[aType] || 99;
    const bOrder = typeOrder[bType] || 99;
    return aOrder - bOrder;
  });

  const summaryText =
    trackCount === 0
      ? 'No tracks selected'
      : `${trackCount} track${trackCount !== 1 ? 's' : ''}, ${moduleCount} module${moduleCount !== 1 ? 's' : ''}`;

  if (compact && !expanded) {
    return (
      <button
        type="button"
        className="selection-preview-toggle"
        onClick={() => setExpanded(true)}
        aria-expanded="false"
      >
        <span className="selection-preview-toggle__label">Your selection</span>
        <span className="selection-preview-toggle__summary">{summaryText}</span>
        <ChevronDown size={18} className="selection-preview-toggle__icon" />
      </button>
    );
  }

  const ModuleList = () => (
    <div className="modules-section">
      {student.secondary_track && (
        <div className="modal-track-tabs" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
          <button
            type="button"
            className={`subtab-button ${trackView === 'primary' ? 'active' : ''}`}
            onClick={() => setTrackView('primary')}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: '6px',
              border: '1px solid var(--color-border)',
              background: trackView === 'primary' ? 'var(--color-info)' : 'var(--color-bg-secondary)',
              color: trackView === 'primary' ? 'var(--color-badge-text)' : 'var(--color-text-primary)',
              cursor: 'pointer',
              fontSize: '0.875rem',
            }}
          >
            Primary Track
          </button>
          <button
            type="button"
            className={`subtab-button ${trackView === 'secondary' ? 'active' : ''}`}
            onClick={() => setTrackView('secondary')}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: '6px',
              border: '1px solid var(--color-border)',
              background: trackView === 'secondary' ? 'var(--color-info)' : 'var(--color-bg-secondary)',
              color: trackView === 'secondary' ? 'var(--color-badge-text)' : 'var(--color-text-primary)',
              cursor: 'pointer',
              fontSize: '0.875rem',
            }}
          >
            Secondary Track
          </button>
        </div>
      )}

      <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', fontSize: '0.9rem' }}>
        <BookOpen size={16} />
        Selected Modules {trackView === 'secondary' && student.secondary_track && `(${student.secondary_track.name})`}
      </h4>

      {sortedModules.length > 0 ? (
        <div className="modules-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {sortedModules.map((module, idx) => {
            const moduleType =
              trackView === 'primary'
                ? (module.primary_track_type || module.type)
                : (module.secondary_track_type || module.type);
            const isCommon = moduleType === 'COMMON';
            const isCore = moduleType === 'CORE';
            const isOptional = moduleType === 'OPTIONAL';
            const isFallback = moduleType === 'REPLACEMENT_OPTIONAL';
            const trackColor =
              trackView === 'primary'
                ? student.track_color
                : student.secondary_track?.color || null;

            const moduleColor = isCommon
              ? 'var(--color-accent)'
              : isCore
                ? trackColor
                : isOptional
                  ? 'var(--color-success)'
                  : isFallback
                    ? 'var(--color-danger)'
                    : null;
            const borderColor = moduleColor
              ? `${moduleColor}40`
              : isFallback
                ? 'var(--color-danger)'
                : 'var(--color-border)';
            const backgroundColor = moduleColor
              ? `${moduleColor}08`
              : isFallback
                ? 'var(--color-danger-bg, #fef2f2)'
                : 'var(--color-bg-primary)';

            return (
              <div
                key={`${module.code}-${idx}`}
                className="selection-preview-module-row"
                style={{
                  borderColor,
                  backgroundColor,
                }}
              >
                {moduleColor && (
                  <div
                    className="selection-preview-module-bar"
                    style={{ backgroundColor: moduleColor }}
                  />
                )}
                {isFallback && !moduleColor && (
                  <div
                    className="selection-preview-module-bar"
                    style={{ backgroundColor: 'var(--color-danger)' }}
                  />
                )}
                <div className="selection-preview-module-main" style={{ paddingLeft: (moduleColor || isFallback) ? '0.5rem' : 0 }}>
                  <div className="selection-preview-module-header">
                    {module.name}
                    {isCommon && (
                      <span
                        style={{
                          fontSize: '0.6rem',
                          padding: '2px 5px',
                          borderRadius: '10px',
                          backgroundColor: moduleColor || 'var(--color-accent)',
                          color: 'var(--color-bg-primary)',
                          fontWeight: 'bold',
                          textTransform: 'uppercase',
                        }}
                      >
                        COMMON
                      </span>
                    )}
                    {isCore && (
                      <span
                        style={{
                          fontSize: '0.6rem',
                          padding: '2px 5px',
                          borderRadius: '10px',
                          backgroundColor: moduleColor || 'var(--color-info)',
                          color: 'var(--color-bg-primary)',
                          fontWeight: 'bold',
                          textTransform: 'uppercase',
                        }}
                      >
                        CORE
                      </span>
                    )}
                    {isOptional && (
                      <span
                        style={{
                          fontSize: '0.6rem',
                          padding: '2px 5px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--color-success)',
                          color: 'var(--color-bg-primary)',
                          fontWeight: 'bold',
                          textTransform: 'uppercase',
                        }}
                      >
                        OPTIONAL
                      </span>
                    )}
                    {isFallback && (
                      <span
                        style={{
                          fontSize: '0.6rem',
                          padding: '2px 5px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--color-danger)',
                          color: 'var(--color-bg-primary)',
                          fontWeight: 'bold',
                          textTransform: 'uppercase',
                        }}
                      >
                        FALLBACK
                      </span>
                    )}
                  </div>
                  {/* Removed module.code explicitly to hide Module ID */}
                </div>
                <div className="selection-preview-module-credits">
                  {module.credits} cr
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div
          style={{
            padding: '0.75rem',
            textAlign: 'center',
            background: 'var(--color-bg-tertiary)',
            borderRadius: '8px',
            color: 'var(--color-text-secondary)',
            fontSize: '0.875rem',
          }}
        >
          No modules selected yet.
        </div>
      )}

      <div className="selection-preview-legend" style={{ marginTop: '0.75rem', fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
        <span><span className="module-legend__dot mandatory" style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: 'var(--color-success)', marginRight: 4 }} /> Mandatory</span>
        <span style={{ marginLeft: '1rem' }}><span className="module-legend__dot backup" style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: 'var(--color-danger)', marginRight: 4 }} /> Backup</span>
      </div>
    </div>
  );

  if (!student.track) {
    if (compact) {
      return (
        <div className="selection-preview">
          <button
            type="button"
            className="selection-preview-toggle"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
          >
            <span className="selection-preview-toggle__label">Your selection</span>
            <span className="selection-preview-toggle__summary">No tracks selected</span>
            {expanded ? <ChevronUp size={18} className="selection-preview-toggle__icon" /> : <ChevronDown size={18} className="selection-preview-toggle__icon" />}
          </button>
          {expanded && (
            <div style={{ padding: '1rem', textAlign: 'center', background: 'var(--color-bg-tertiary)', borderRadius: '8px', color: 'var(--color-text-secondary)', marginTop: '0.5rem' }}>
              No tracks selected yet.
            </div>
          )}
        </div>
      );
    }
    return (
      <div className="selection-preview selection-preview--empty">
        <div
          style={{
            padding: '1rem',
            textAlign: 'center',
            background: 'var(--color-bg-tertiary)',
            borderRadius: '8px',
            color: 'var(--color-text-secondary)',
          }}
        >
          No tracks selected yet.
        </div>
      </div>
    );
  }

  return (
    <div className="selection-preview">
      {compact && (
        <button
          type="button"
          className="selection-preview-toggle"
          onClick={() => setExpanded(false)}
          aria-expanded="true"
        >
          <span className="selection-preview-toggle__label">Your selection</span>
          <span className="selection-preview-toggle__summary">{summaryText}</span>
          <ChevronUp size={18} className="selection-preview-toggle__icon" />
        </button>
      )}
      {(!compact || expanded) && <ModuleList />}
    </div>
  );
}
