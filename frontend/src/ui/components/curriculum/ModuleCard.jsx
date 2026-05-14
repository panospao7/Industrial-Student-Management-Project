import React from 'react';
import { useDraggable } from '@dnd-kit/core';
import { GripVertical, Users, AlertTriangle } from 'lucide-react';

const ModuleCard = ({ module, dragIdPrefix = '', totalStudents = 0, disabled = false, onStudentClick }) => {
    const dragId = dragIdPrefix ? `${dragIdPrefix}-${module.module_id}` : module.module_id.toString();

    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
        id: dragId,
        data: { module },
        disabled: disabled,
    });

    const style = transform ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        opacity: isDragging ? 0.8 : 1,
        zIndex: isDragging ? 999 : 1,
    } : undefined;

    // Check track-specific core requirement
    const trackId = parseInt(dragIdPrefix) || null;
    let isCoreForCurrentTrack = false;

    if (trackId) {
        const trackAssignment = module.assignments?.find(a => a.track_id === trackId);
        if (trackAssignment && trackAssignment.is_core) {
            isCoreForCurrentTrack = true;
        }
    } else {
        isCoreForCurrentTrack = module.assignments?.some(a => a.is_core);
    }

    const isCommon = module.assignments?.some(a => a.module_type_id === 1); // 1 = COMMON_ALL usually
    const displayEnrollment = module.total_enrollment ?? 0;
    const displayCore = module.core_count ?? 0;
    const displayOptional = module.optional_count ?? 0;

    return (
        <div
            ref={setNodeRef}
            style={{
                ...style,
                backgroundColor: 'var(--color-bg-primary)',
                border: '1px solid var(--color-border)',
                borderRadius: '6px',
                padding: '0.75rem',
                boxShadow: isDragging ? '0 5px 15px rgba(0,0,0,0.1)' : '0 1px 3px rgba(0,0,0,0.05)',
                cursor: isDragging ? 'grabbing' : 'grab',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                position: 'relative',
                userSelect: 'none'
            }}
            className={`module-card ${isDragging ? 'dragging' : ''}`}
        >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    {!disabled && (
                        <div {...listeners} {...attributes} style={{ cursor: 'grab', color: 'var(--color-text-muted)', touchAction: 'none' }}>
                            <GripVertical size={16} />
                        </div>
                    )}
                    <span style={{ fontWeight: '600', fontSize: '0.85rem', color: 'var(--color-primary)' }}>
                        {module.module_code}
                    </span>
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                    {isCoreForCurrentTrack && !isCommon && <span className="status-badge success" style={{ fontSize: '0.65rem', padding: '0.15rem 0.4rem' }}>Core</span>}
                    <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--color-text-secondary)', background: 'var(--color-bg-secondary)', padding: '2px 6px', borderRadius: '4px', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        {module.credits} CR
                    </span>
                </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '-0.25rem' }}>
                {isCommon ? (
                    <div
                        onClick={(e) => { e.stopPropagation(); if (onStudentClick) onStudentClick(module.module_id, 'module', module.module_name); }}
                        title={`Mandatory for all students (${totalStudents} students)\nNo selection needed.`}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            fontSize: '0.75rem',
                            color: 'var(--color-info-dark)',
                            fontWeight: '600',
                            backgroundColor: 'var(--color-info-light)',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            cursor: 'pointer'
                        }}
                    >
                        <Users size={12} />
                        Mandatory: ALL Students
                    </div>
                ) : (
                    <div
                        onClick={(e) => { e.stopPropagation(); if (onStudentClick) onStudentClick(module.module_id, 'module', module.module_name); }}
                        title={`Total Enrollment: ${displayEnrollment}\nCore Students: ${displayCore}\nOptional Selections: ${displayOptional}\nMin Capacity: ${module.min_capacity}`}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            fontSize: '0.75rem',
                            color: displayEnrollment < module.min_capacity ? 'var(--color-warning-text)' : 'var(--color-text-secondary)',
                            fontWeight: '500',
                            cursor: 'pointer'
                        }}
                    >
                        <Users size={12} />
                        {displayEnrollment} / {module.min_capacity}
                        {displayEnrollment < module.min_capacity && (
                            <AlertTriangle size={12} style={{ color: 'var(--color-warning-text)' }} />
                        )}
                    </div>
                )}
            </div>

            <div style={{ fontSize: '0.875rem', fontWeight: '500', color: 'var(--color-text-primary)', lineHeight: 1.3 }}>
                {module.module_name}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.5rem' }}>
                {isCommon ? (
                    <div
                        title={`Common Module\nSemester: ${module.assignments[0]?.semester || 'Not Set'}`}
                        style={{
                            padding: '2px 8px',
                            fontSize: '0.65rem',
                            fontWeight: '600',
                            borderRadius: '12px',
                            backgroundColor: 'var(--color-accent)',
                            color: 'var(--color-badge-text)',
                            border: '1px solid rgba(0,0,0,0.1)',
                            display: 'flex',
                            alignItems: 'center'
                        }}
                    >
                        COMMON MODULE
                    </div>
                ) : (
                    module.assignments.map(assign => {
                        const typeLabel = assign.module_type_id === 1 ? 'Common All' : (assign.is_core ? 'Core' : 'Optional');
                        return (
                            <div
                                key={assign.track_id}
                                title={`${assign.track_name}\nType: ${typeLabel}\nSemester: ${assign.semester || 'Not Set'}`}
                                style={{
                                    padding: '2px 6px',
                                    fontSize: '0.65rem',
                                    fontWeight: '600',
                                    borderRadius: '12px',
                                    backgroundColor: assign.color_hex || 'var(--color-info)',
                                    color: '#fff',
                                    border: '1px solid rgba(0,0,0,0.1)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.2rem'
                                }}
                            >
                                {assign.track_name.substring(0, 3).toUpperCase()} {typeLabel === 'Core' ? '★' : ''}
                            </div>
                        );
                    })
                )}
            </div>
        </div >
    );
};

export default ModuleCard;
