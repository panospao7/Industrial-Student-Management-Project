import React, { useState } from 'react';
import { BookOpen, GraduationCap } from 'lucide-react';
import { transformPreferencesToStudentDetails } from '../utils/transformPreferences';

/**
 * Student-only view of tracks and modules.
 * Copied from StudentDetailsModal modules section (Option C - no shared component).
 * Uses same module type mapping: CORE, OPTIONAL, REPLACEMENT_OPTIONAL (FALLBACK).
 *
 * @param {Object} preferencesResponse - Raw response from studentPreferencesAPI.get()
 */
export default function StudentSelectionsView({ preferencesResponse }) {
  const [trackView, setTrackView] = useState('primary');

  const viewData = transformPreferencesToStudentDetails(preferencesResponse);
  const student = {
    track: viewData.track,
    track_color: viewData.track_color,
    secondary_track: viewData.secondary_track,
    details: viewData.details,
  };

  if (!student.track) {
    return (
      <div style={{ padding: '1rem', textAlign: 'center', background: 'var(--color-bg-tertiary)', borderRadius: '8px', color: 'var(--color-text-secondary)' }}>
        No tracks selected yet.
      </div>
    );
  }

  let filteredModules = student.details?.modules || [];
  if (student.secondary_track) {
    filteredModules = student.details.modules.filter((module) => {
      if (trackView === 'primary') {
        return module.primary_track_type !== null;
      }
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

  return (
    <div className="modules-section">
      {/* Primary Track Choice - always show when we have tracks */}
      <div
        className="primary-track-section"
        style={{
          marginBottom: student.secondary_track ? '1rem' : 0,
          padding: '1rem',
          background: trackView === 'primary' ? 'var(--color-info-light)' : 'var(--color-info-bg, #eff6ff20)',
          borderRadius: '8px',
          border: trackView === 'primary' ? '2px solid var(--color-info)' : '1px solid var(--color-info-light, #93c5fd)',
          cursor: student.secondary_track ? 'pointer' : 'default',
          transition: 'all 0.2s',
        }}
        onClick={student.secondary_track ? () => setTrackView('primary') : undefined}
      >
        <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.875rem', color: 'var(--color-info-dark)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <GraduationCap size={16} /> Primary Track Choice
          {trackView === 'primary' && student.secondary_track && <span style={{ fontSize: '0.75rem', marginLeft: 'auto', color: 'var(--color-info-dark)' }}>(Viewing)</span>}
        </h4>
        <div style={{ fontWeight: 600, color: student.track_color || 'var(--color-info-dark)' }}>
          {student.track}
        </div>
        {student.secondary_track && (
          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>
            Click to view modules for this track
          </div>
        )}
      </div>

      {student.secondary_track && (
        <div
          className="secondary-track-section"
          style={{
            marginBottom: '1rem',
            padding: '1rem',
            background: trackView === 'secondary' ? 'var(--color-success-light)' : 'var(--color-success-bg)',
            borderRadius: '8px',
            border: trackView === 'secondary' ? '2px solid var(--color-success)' : '1px solid var(--color-success-light)',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          onClick={() => setTrackView('secondary')}
        >
          <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.875rem', color: 'var(--color-success-dark)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <GraduationCap size={16} /> Secondary Track Choice
            {trackView === 'secondary' && <span style={{ fontSize: '0.75rem', marginLeft: 'auto', color: 'var(--color-success-dark)' }}>(Viewing)</span>}
          </h4>
          <div style={{ fontWeight: 600, color: student.secondary_track.color || 'var(--color-success-dark)' }}>
            {student.secondary_track.name}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>
            Click to view modules for this track
          </div>
        </div>
      )}

      {student.secondary_track && (
        <div className="modal-track-tabs" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
          <button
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
            Primary Track Modules
          </button>
          <button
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
            Secondary Track Modules
          </button>
        </div>
      )}

      <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
        <BookOpen size={18} />
        Selected Modules {trackView === 'secondary' && student.secondary_track && `(${student.secondary_track.name})`}
      </h4>

      {sortedModules.length > 0 ? (
        <div className="modules-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {sortedModules.map((module, idx) => {
            const moduleType = trackView === 'primary'
              ? (module.primary_track_type || module.type)
              : (module.secondary_track_type || module.type);
            const isCommon = moduleType === 'COMMON';
            const isCore = moduleType === 'CORE';
            const isOptional = moduleType === 'OPTIONAL';
            const isFallback = moduleType === 'REPLACEMENT_OPTIONAL';
            const trackColor = trackView === 'primary'
              ? student.track_color
              : (student.secondary_track?.color || null);

            const moduleColor = isCommon ? 'var(--color-accent)' : (isCore ? trackColor : (isOptional ? 'var(--color-success)' : (isFallback ? 'var(--color-danger)' : null)));
            const borderColor = moduleColor ? `${moduleColor}40` : (isFallback ? 'var(--color-danger)' : 'var(--color-border)');
            const backgroundColor = moduleColor ? `${moduleColor}08` : (isFallback ? 'var(--color-danger-bg, #fef2f2)' : 'var(--color-bg-primary)');

            return (
              <div
                key={idx}
                className="selection-module-row"
                style={{
                  borderColor,
                  backgroundColor,
                }}
              >
                {moduleColor && (
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: '4px',
                      backgroundColor: moduleColor,
                    }}
                  />
                )}
                {isFallback && !moduleColor && (
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: '4px',
                      backgroundColor: 'var(--color-danger)',
                    }}
                  />
                )}
                <div className="selection-module-main" style={{ paddingLeft: (moduleColor || isFallback) ? '0.5rem' : 0 }}>
                  <div style={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {module.name}
                    {isCommon && (
                      <span
                        style={{
                          fontSize: '0.65rem',
                          padding: '2px 6px',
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
                          fontSize: '0.65rem',
                          padding: '2px 6px',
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
                          fontSize: '0.65rem',
                          padding: '2px 6px',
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
                    {!isCore && !isOptional && !isFallback && !isCommon && module.type && (
                      <span
                        style={{
                          fontSize: '0.65rem',
                          padding: '2px 6px',
                          borderRadius: '10px',
                          backgroundColor: 'var(--color-bg-secondary)',
                          color: 'var(--color-text-secondary)',
                          fontWeight: 'bold',
                          textTransform: 'uppercase',
                        }}
                      >
                        {module.type}
                      </span>
                    )}
                    {isFallback && (
                      <span
                        style={{
                          fontSize: '0.65rem',
                          padding: '2px 6px',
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
                <div
                  className="selection-module-credits"
                  style={{
                    background: 'var(--color-info-light)',
                    color: 'var(--color-info-dark)',
                    padding: '0.25rem 0.5rem',
                    borderRadius: '4px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                  }}
                >
                  {module.credits} Credits
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ padding: '1rem', textAlign: 'center', background: 'var(--color-bg-tertiary)', borderRadius: '8px', color: 'var(--color-text-secondary)' }}>
          No modules selected yet.
        </div>
      )}
    </div>
  );
}
