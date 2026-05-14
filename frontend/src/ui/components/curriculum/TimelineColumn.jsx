import React from 'react';
import { useDroppable } from '@dnd-kit/core';

const TimelineColumn = ({ id, title, children }) => {
    const { isOver, setNodeRef } = useDroppable({ id });

    return (
        <div
            ref={setNodeRef}
            style={{
                flex: 1,
                backgroundColor: isOver ? 'var(--color-bg-secondary)' : 'var(--color-bg-tertiary)',
                border: '1px solid var(--color-border)',
                borderRadius: '8px',
                minHeight: '400px',
                display: 'flex',
                flexDirection: 'column',
                transition: 'background-color 0.2s ease',
            }}
        >
            <div style={{
                padding: '1rem',
                borderBottom: '1px solid var(--color-border)',
                backgroundColor: 'var(--color-bg-primary)',
                borderTopLeftRadius: '8px',
                borderTopRightRadius: '8px',
                fontWeight: 'bold',
                textAlign: 'center',
                color: 'var(--color-text-primary)'
            }}>
                {title}
            </div>
            <div style={{
                padding: '1rem',
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem',
                overflowY: 'auto'
            }}>
                {children}
            </div>
        </div>
    );
};

export default TimelineColumn;
