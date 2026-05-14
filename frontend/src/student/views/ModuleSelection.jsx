import React, { useState, useEffect, useMemo } from 'react';
import { DndContext, rectIntersection, DragOverlay, useSensor, useSensors, PointerSensor, TouchSensor } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { studentPreferencesAPI, studentAPI } from '../../services/api';

function ModulePickCard({ id, name, credits, color, onSelect }) {
  return (
    <button
      type="button"
      className="module-pick-card"
      onClick={() => onSelect?.({ id, name, credits })}
      style={{ '--module-color': color }}
      title={name}
    >
      <span className="module-pick-card__indicator" style={{ background: color || 'var(--color-accent)' }} />
      <span className="module-pick-card__name">{name}</span>
      <span className="module-pick-card__credits">{credits} cr</span>
    </button>
  );
}

const DragHandleIcon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
    <circle cx="4" cy="3" r="1.2" />
    <circle cx="8" cy="3" r="1.2" />
    <circle cx="4" cy="6" r="1.2" />
    <circle cx="8" cy="6" r="1.2" />
    <circle cx="4" cy="9" r="1.2" />
    <circle cx="8" cy="9" r="1.2" />
  </svg>
);

function SortableModuleRow({ slotId, module, index, mandatoryCount, onRemove }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: slotId });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };
  const isMandatory = index < mandatoryCount;
  return (
    <div ref={setNodeRef} style={style} className={`module-order-card ${module ? 'module-order-card--filled' : ''} ${isDragging ? 'module-order-card--dragging' : ''}`} data-type={isMandatory ? 'mandatory' : 'backup'}>
      <span
        className={`module-order-card__handle ${module ? '' : 'module-order-card__handle--placeholder'}`}
        {...(module ? { ...listeners, ...attributes, 'aria-label': 'Drag to reorder' } : { 'aria-hidden': true })}
      >
        <DragHandleIcon />
      </span>
      <div className="module-order-card__content">
        {module ? (
          <>
            <span className="module-order-card__name">{module.name}</span>
            <span className="module-order-card__credits">{module.credits} credits</span>
            <button type="button" className="module-order-card__remove" onClick={() => onRemove(index)} aria-label="Remove">×</button>
          </>
        ) : (
          <span className="module-order-card__placeholder">
            {isMandatory ? 'Select mandatory...' : 'Select fallback...'}
          </span>
        )}
      </div>
    </div>
  );
}

export default function ModuleSelection({ selectedTrack, onComplete, onBack, onSaveDraft, isLastTrack = true, backLabel = '← Back to tracks', useActionBar = false, hideHeader = false }) {
  const [coreModules, setCoreModules] = useState([]);
  const [commonModules, setCommonModules] = useState([]);
  const [optionalModules, setOptionalModules] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [trackData, setTrackData] = useState(null);
  const [savingDraft, setSavingDraft] = useState(false);

  useEffect(() => {
    if (!selectedTrack?.id) {
      setError('No track selected');
      setLoading(false);
      return;
    }
    const fetchModules = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await studentPreferencesAPI.get();
        const tracks = response.data || [];
        const track = tracks.find(t =>
          String(t.track_id) === String(selectedTrack.id) || t.track_name === selectedTrack.name
        );
        if (!track) {
          setError('Selected track not found');
          setLoading(false);
          return;
        }
        setTrackData(track);
        const cores = (track.core_modules || []).map(m => ({ id: String(m.module_id), name: m.module_name, credits: m.credits }));
        const optSeen = new Set();
        const allOptionals = (track.optional_modules || [])
          .map(m => ({ id: String(m.module_id), name: m.module_name, credits: m.credits }))
          .filter(m => {
            if (optSeen.has(m.id)) return false;
            optSeen.add(m.id);
            return true;
          });
        const optMap = new Map(allOptionals.map(m => [m.id, m]));
        setCoreModules(cores);

        const commonRes = await studentAPI.getCommonModules().catch(() => ({ data: [] }));
        setCommonModules(commonRes.data || []);

        const optReq = track.optional_requirement;
        const mandatoryCount = optReq?.mandatory_count || 0;
        const effectiveExtra = optReq?.effective_extra || 0;
        const totalRequired = optReq?.total_required || mandatoryCount + effectiveExtra;
        const rawPrefs = (track.student_preference?.modules || [])
          .sort((a, b) => (a.preference_rank ?? 0) - (b.preference_rank ?? 0));
        const mandatoryPrefs = rawPrefs.filter(p => p.category === 'mandatory');
        const extraPrefs = rawPrefs.filter(p => p.category !== 'mandatory');
        const toModule = (p) => {
          const m = optMap.get(String(p.module_id));
          return m ? { id: m.id, name: m.name, credits: m.credits } : null;
        };
        const initSelected = Array(totalRequired).fill(null);
        mandatoryPrefs.slice(0, mandatoryCount).forEach((p, i) => {
          const m = toModule(p);
          if (m && i < initSelected.length) initSelected[i] = m;
        });
        extraPrefs.slice(0, totalRequired - mandatoryCount).forEach((p, i) => {
          const m = toModule(p);
          if (m && mandatoryCount + i < initSelected.length) initSelected[mandatoryCount + i] = m;
        });
        const initIds = new Set(initSelected.filter(Boolean).map(m => m.id));
        setSelected(initSelected);
        setOptionalModules(allOptionals.filter(m => !initIds.has(m.id)));
      } catch (err) {
        console.error('Failed to load modules:', err);
        setError('Unable to load modules. Please try again.');
      } finally {
        setLoading(false);
      }
    };
    fetchModules();
  }, [selectedTrack]);

  const theme = useMemo(() => {
    const c = selectedTrack?.color || '#3b82f6';
    return { main: c };
  }, [selectedTrack?.color]);

  const handleSelect = (module) => {
    const idx = selected.findIndex(s => s === null);
    if (idx === -1) return;
    const next = [...selected];
    next[idx] = module;
    setSelected(next);
    setOptionalModules(prev => prev.filter(m => m.id !== module.id));
  };

  const handleDeselect = (index) => {
    const m = selected[index];
    if (!m) return;
    setOptionalModules(prev => [...prev, m]);
    const next = [...selected];
    next[index] = null;
    setSelected(next);
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = parseInt(String(active.id).replace('slot-', ''), 10);
    const newIdx = parseInt(String(over.id).replace('slot-', ''), 10);
    if (!isNaN(oldIdx) && !isNaN(newIdx)) setSelected(prev => arrayMove(prev, oldIdx, newIdx));
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } })
  );
  const [activeDragId, setActiveDragId] = useState(null);
  const mandatoryCount = trackData?.optional_requirement?.mandatory_count || 0;
  const overlayContent = useMemo(() => {
    if (!activeDragId) return null;
    const idStr = String(activeDragId);
    if (idStr.startsWith('slot-')) {
      const idx = parseInt(idStr.replace('slot-', ''), 10);
      const m = selected[idx];
      const isMandatory = idx < mandatoryCount;
      return m ? { module: m, isMandatory } : null;
    }
    return null;
  }, [activeDragId, selected, mandatoryCount]);

  const buildPayload = () => {
    return selected.filter(Boolean).map((m, i) => ({
      module_id: parseInt(m.id, 10),
      preference_rank: i + 1,
      category: i < mandatoryCount ? 'mandatory' : 'extra',
    }));
  };

  const backupCount = selected.length - mandatoryCount;
  const isComplete = selected.every(s => s !== null);
  const sortableIds = selected.map((_, i) => `slot-${i}`);

  if (loading) {
    return (
      <div className="enroll-step">
        <div className="enroll-step__loading">Loading modules...</div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="enroll-step">
        <div className="enroll-step__error">{error}</div>
        <button type="button" onClick={onBack} className="enroll-action-btn enroll-action-btn--secondary" style={{ marginTop: '1rem' }}>← Back</button>
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={rectIntersection}
      onDragStart={(e) => setActiveDragId(e.active.id)}
      onDragEnd={(e) => { handleDragEnd(e); setActiveDragId(null); }}
      onDragCancel={() => setActiveDragId(null)}
    >
      <div className="enroll-step">
        {!hideHeader && (
          <header className="enroll-step__header">
            <h2>Step 2: Choose Optional Modules</h2>
            <p>
              Track: <strong style={{ color: theme.main }}>{selectedTrack?.name || 'Unknown'}</strong>. Select {selected.length} optional modules ({mandatoryCount} mandatory, {backupCount} fallback). Drag to reorder.
            </p>
          </header>
        )}

        <div className="module-select">
          <section className="module-select__left">
            <div className="module-pick-section">
              <h3 className="module-pick-section__title">Core modules (included)</h3>
              <div className="module-core-grid">
                {coreModules.map(m => (
                  <div key={m.id} className="module-core-card" style={{ borderLeftColor: theme.main }}>
                    {m.name}
                  </div>
                ))}
              </div>
            </div>

            {commonModules.length > 0 && (
              <div className="module-pick-section" style={{ marginTop: '1.5rem' }}>
                <h3 className="module-pick-section__title">Common modules (included)</h3>
                <div className="module-core-grid">
                  {commonModules.map(m => (
                    <div key={m.module_id} className="module-core-card" style={{ borderLeftColor: 'var(--color-accent)' }}>
                      {m.module_name}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="module-pick-section" style={{ marginTop: '1.5rem' }}>
              <h3 className="module-pick-section__title">Optional pool</h3>
              <p className="module-pick-section__hint">Tap a module to add it to your order.</p>
              <div className="module-pick-grid">
                {optionalModules.map(m => (
                  <ModulePickCard
                    key={m.id}
                    id={m.id}
                    name={m.name}
                    credits={m.credits}
                    color={theme.main}
                    onSelect={handleSelect}
                  />
                ))}
              </div>
              {optionalModules.length === 0 && (
                <div className="module-pick-empty">All selected</div>
              )}
            </div>

            {onBack && (
              <button type="button" onClick={onBack} className="module-back">{backLabel}</button>
            )}
          </section>

          <section className="module-select__right your-order-card">
            <header className="your-order-card__header">
              <h3 className="your-order-card__title">Your order</h3>
              <div className="your-order-card__legend">
                <span className="your-order-card__legend-item your-order-card__legend-item--mandatory">
                  <span className="your-order-card__legend-dot" />
                  Mandatory
                </span>
                <span className="your-order-card__legend-item your-order-card__legend-item--backup">
                  <span className="your-order-card__legend-dot" />
                  Fallback
                </span>
              </div>
              <div style={{ marginTop: '0.75rem', padding: '0.75rem', backgroundColor: 'var(--color-bg-tertiary)', borderRadius: '6px', fontSize: '0.8rem', color: 'var(--color-text-secondary)', lineHeight: '1.4' }}>
                <div style={{ marginBottom: '0.5rem' }}>
                  <span className="your-order-card__legend-dot" style={{ backgroundColor: 'var(--color-success)', marginRight: '4px', display: 'inline-block' }} />
                  <strong>Mandatory choices:</strong> The first {mandatoryCount} modules.
                </div>
                <div style={{ marginBottom: '0.5rem' }}>
                  <span className="your-order-card__legend-dot" style={{ backgroundColor: 'var(--color-danger)', marginRight: '4px', display: 'inline-block' }} />
                  <strong>Fallback choices:</strong> The {backupCount} subsequent modules, assigned if a mandatory module cannot run.
                </div>
                <div>
                  <strong>Preference Order:</strong> Modules higher in your list convey stronger preference. <em>Drag and drop to reorder!</em>
                </div>
              </div>
            </header>
            <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
              <div className="module-order-list">
                {selected.map((module, i) => (
                  <SortableModuleRow
                    key={`slot-${i}`}
                    slotId={`slot-${i}`}
                    module={module}
                    index={i}
                    mandatoryCount={mandatoryCount}
                    onRemove={handleDeselect}
                  />
                ))}
              </div>
            </SortableContext>
            <div className={`module-select__actions ${useActionBar ? 'module-select__actions--bar' : ''}`}>
              {onSaveDraft && (
                <button type="button" className="enroll-action-btn enroll-action-btn--secondary" onClick={async () => { setSavingDraft(true); try { await onSaveDraft(buildPayload()); } finally { setSavingDraft(false); } }} disabled={savingDraft}>
                  {savingDraft ? 'Saving...' : 'Save progress'}
                </button>
              )}
              <button type="button" className="enroll-action-btn enroll-action-btn--primary" disabled={!isComplete} onClick={() => onComplete(buildPayload())}>
                {isLastTrack ? 'Submit' : 'Continue'}
              </button>
            </div>
          </section>
        </div>

        <DragOverlay dropAnimation={{ duration: 200, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
          {overlayContent ? (
            <div className="module-order-card module-order-card--overlay module-order-card--filled" data-type={overlayContent.isMandatory ? 'mandatory' : 'backup'}>
              <span className="module-order-card__handle" aria-hidden>
                <DragHandleIcon />
              </span>
              <div className="module-order-card__content">
                <span className="module-order-card__name">{overlayContent.module.name}</span>
                <span className="module-order-card__credits">{overlayContent.module.credits} credits</span>
              </div>
            </div>
          ) : null}
        </DragOverlay>
      </div>
    </DndContext>
  );
}
