import React from 'react';
import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';

export function DragItem({ id, title, color, disabled = false, compact = false }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id,
    disabled,
    data: { title, color },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    touchAction: 'none',
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`drag-chip ${compact ? 'drag-chip--compact' : ''} ${isDragging ? 'drag-chip--dragging' : ''}`}
    >
      <div
        {...listeners}
        {...attributes}
        className="drag-chip__inner"
        style={{ opacity: disabled ? 0.5 : isDragging ? 0.85 : 1, backgroundColor: color || 'var(--color-accent)' }}
      >
        <span className="drag-chip__label">{title}</span>
        {!disabled && <span className="drag-chip__handle" aria-hidden>⋮⋮</span>}
      </div>
    </div>
  );
}
