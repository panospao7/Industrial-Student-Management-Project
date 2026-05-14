import React from 'react';
import { useDroppable } from '@dnd-kit/core';

export function DropZone({ id, children, className, placeholder }) {
  const { isOver, setNodeRef } = useDroppable({
    id: id,
  });

  return (
    <div
      ref={setNodeRef}
      className={`drop-zone ${isOver ? 'drop-zone--over' : ''} ${className || ''}`}
    >
      {children}
      {/* Show placeholder text if empty and no children */}
      {(!children || (Array.isArray(children) && children.length === 0)) && placeholder && (
        <div className="h-full flex items-center justify-center text-gray-400 italic">
          {placeholder}
        </div>
      )}
    </div>
  );
}