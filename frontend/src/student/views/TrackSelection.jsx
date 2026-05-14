import React, { useState, useEffect, useMemo, useRef } from 'react';
import { DndContext, closestCenter, DragOverlay, useSensor, useSensors, PointerSensor, TouchSensor } from '@dnd-kit/core';
import { DragItem } from '../components/DragItem';
import { DropZone } from '../components/DropZone';
import { getAuthToken } from '../../services/api';

export default function TrackSelection({ onComplete, onSaveDraft, initialTracks = [] }) {
  const [pool, setPool] = useState([]);
  const [selected, setSelected] = useState([null, null]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savingDraft, setSavingDraft] = useState(false);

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
        const formattedTracks = rawTracks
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
        setPool(formattedTracks);
      } catch (err) {
        console.error('Failed to load tracks:', err);
        setError('Unable to load tracks. Please try again later.');
      } finally {
        setLoading(false);
      }
    };
    fetchTracks();
  }, []);

  const hasInitialized = useRef(false);
  useEffect(() => {
    if (loading || !pool.length || !initialTracks?.length || hasInitialized.current) return;
    hasInitialized.current = true;
    const init = initialTracks.slice(0, 2).map(t => ({
      id: String(t.track_id ?? t.id),
      name: t.track_name ?? t.name,
      color: t.color_hex ?? t.color ?? '#3b82f6',
    }));
    const ids = new Set(init.map(t => t.id));
    setSelected(prev => {
      const next = [null, null];
      init.forEach((t, i) => { next[i] = t; });
      return next;
    });
    setPool(prev => prev.filter(t => !ids.has(t.id)));
  }, [loading, pool, initialTracks]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor)
  );
  const [activeId, setActiveId] = useState(null);
  const allTracks = useMemo(() => [...pool.filter(Boolean), ...selected.filter(Boolean)], [pool, selected]);
  const activeItem = useMemo(() => allTracks.find(t => t.id === activeId), [activeId, allTracks]);

  const handleDragStart = (e) => setActiveId(e.active.id);
  const handleDragEnd = (e) => {
    const { active, over } = e;
    if (!over) return;
    const trackId = active.id;
    const track = allTracks.find(t => t.id === trackId);
    const sourceSlot = selected.findIndex(t => t && t.id === trackId);
    const destSlotMatch = String(over.id).match(/^drop-slot-(\d+)$/);
    const destSlot = destSlotMatch ? parseInt(destSlotMatch[1], 10) : null;

    if (sourceSlot >= 0 && destSlot !== null) {
      setSelected(prev => {
        const next = [...prev];
        const existing = next[destSlot];
        next[destSlot] = track;
        next[sourceSlot] = existing;
        return next;
      });
      return;
    }
    if (sourceSlot < 0 && destSlot !== null && selected[destSlot] === null) {
      setPool(prev => prev.filter(t => t.id !== trackId));
      setSelected(prev => {
        const next = [...prev];
        next[destSlot] = track;
        return next;
      });
      return;
    }
    if (sourceSlot >= 0 && over.id === 'drop-pool') {
      setSelected(prev => {
        const next = [...prev];
        next[sourceSlot] = null;
        return next;
      });
      setPool(prev => [...prev, track]);
    }
  };

  const selectedTracks = selected.filter(Boolean);
  const isComplete = selectedTracks.length === 2;

  const handleSaveDraft = async () => {
    if (!onSaveDraft) return;
    setSavingDraft(true);
    try {
      await onSaveDraft(selectedTracks);
    } finally {
      setSavingDraft(false);
    }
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
      </div>
    );
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="enroll-step">
        <header className="enroll-step__header">
          <h2>Step 1: Choose Your Tracks</h2>
          <p>Select 2 tracks in order of preference. Drag to reorder or return to pool.</p>
        </header>

        <div className="track-select">
          <section className="track-select__pool">
            <h3>Available</h3>
            <DropZone id="drop-pool" className="track-pool">
              <div className="track-pool__grid">
                {pool.map((t, i) => (
                  <DragItem key={`pool-${t.id}-${i}`} id={t.id} title={t.name} color={t.color} compact />
                ))}
              </div>
              {pool.length === 0 && (
                <div className="track-pool__empty">
                  {selected.every(Boolean) ? '2 tracks selected' : 'No tracks available'}
                </div>
              )}
            </DropZone>
          </section>

          <section className="track-select__slots">
            <h3>Your order</h3>
            <div className="track-slots">
              <div className="track-slot" key="slot-0">
                <span className="track-slot__rank">1</span>
                <DropZone id="drop-slot-0" className="track-slot__zone">
                  {selected[0] ? (
                    <DragItem key="slot-0-chip" id={selected[0].id} title={selected[0].name} color={selected[0].color} compact />
                  ) : (
                    <span className="track-slot__placeholder">Drop first choice</span>
                  )}
                </DropZone>
              </div>
              <div className="track-slot" key="slot-1">
                <span className="track-slot__rank">2</span>
                <DropZone id="drop-slot-1" className="track-slot__zone">
                  {selected[1] ? (
                    <DragItem key="slot-1-chip" id={selected[1].id} title={selected[1].name} color={selected[1].color} compact />
                  ) : (
                    <span className="track-slot__placeholder">Drop second choice</span>
                  )}
                </DropZone>
              </div>
            </div>

            <div className="track-select__actions">
              {onSaveDraft && (
                <button type="button" className="btn btn--outline" onClick={handleSaveDraft} disabled={savingDraft}>
                  {savingDraft ? 'Saving...' : 'Save draft'}
                </button>
              )}
              <button
                type="button"
                className="btn btn--primary"
                disabled={!isComplete}
                onClick={() => onComplete(selectedTracks)}
              >
                Continue to modules
              </button>
            </div>
          </section>
        </div>

        <DragOverlay>
          {activeId && activeItem ? (
            <div className="drag-chip drag-chip--compact drag-chip--overlay">
              <div className="drag-chip__inner" style={{ backgroundColor: activeItem.color }}>
                <span className="drag-chip__label">{activeItem.name}</span>
                <span className="drag-chip__handle">⋮⋮</span>
              </div>
            </div>
          ) : null}
        </DragOverlay>
      </div>
    </DndContext>
  );
}
