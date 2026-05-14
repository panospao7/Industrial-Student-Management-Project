import React, { useState, useEffect } from 'react';
import { X, FileText, History, Copy, Clock, RefreshCw, GraduationCap, BookOpen, AlertTriangle, CheckCircle, AlertCircle, Pencil, Save, Unlock, Lock, Trash2 } from 'lucide-react';
import StudentNotesSection from './StudentNotesSection';
import StudentActivityLogSection from './StudentActivityLogSection';

const StudentDetailsModal = ({
    student,
    onClose,
    currentYearId,
    onResetSubmission,
    onOpenForm,
    onCloseForm,
    isFormClosed,
    onCopy,
    onUpdateProfile
}) => {
    const [modalTab, setModalTab] = useState('details');
    const [trackView, setTrackView] = useState('primary');
    const [isEditing, setIsEditing] = useState(false);
    const [editData, setEditData] = useState({});
    const [editErrors, setEditErrors] = useState({});
    const [isSaving, setIsSaving] = useState(false);
    const [showResetModal, setShowResetModal] = useState(false);
    const [resetMode, setResetMode] = useState('draft');

    useEffect(() => {
        setModalTab('details');
        setTrackView('primary');
        setIsEditing(false);
        setEditErrors({});
        setShowResetModal(false);
        setResetMode('draft');
    }, [student]);

    if (!student) return null;

    const isArchived = student.year_id && student.year_id !== currentYearId;

    const startEditing = () => {
        const nameParts = (student.name || '').split(' ');
        setEditData({
            registration_number: student.registration_number || '',
            first_name: nameParts[0] || '',
            last_name: nameParts.slice(1).join(' ') || '',
            email: student.email || '',
        });
        setEditErrors({});
        setIsEditing(true);
    };

    const cancelEditing = () => {
        setIsEditing(false);
        setEditData({});
        setEditErrors({});
    };

    const validateEdit = () => {
        const errors = {};
        if (!editData.registration_number?.trim()) errors.registration_number = 'Registration number is required';
        if (!editData.first_name?.trim()) errors.first_name = 'First name is required';
        if (!editData.last_name?.trim()) errors.last_name = 'Last name is required';
        if (!editData.email?.trim()) {
            errors.email = 'Email is required';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editData.email.trim())) {
            errors.email = 'Invalid email format';
        }
        return errors;
    };

    const handleSave = async () => {
        const errors = validateEdit();
        if (Object.keys(errors).length > 0) {
            setEditErrors(errors);
            return;
        }

        setIsSaving(true);
        setEditErrors({});

        try {
            if (onUpdateProfile) {
                await onUpdateProfile(student.id, {
                    registration_number: editData.registration_number.trim(),
                    first_name: editData.first_name.trim(),
                    last_name: editData.last_name.trim(),
                    email: editData.email.trim(),
                });
            }
            setIsEditing(false);
        } catch (error) {
            if (error.errors) {
                const mapped = {};
                for (const [key, msgs] of Object.entries(error.errors)) {
                    mapped[key] = Array.isArray(msgs) ? msgs[0] : msgs;
                }
                setEditErrors(mapped);
            } else {
                setEditErrors({ general: error.message || 'Failed to save changes' });
            }
        } finally {
            setIsSaving(false);
        }
    };

    const getStatusText = (status) => {
        switch (status) {
            case 'success': return 'Completed';
            case 'warning': return 'Incomplete';
            case 'destructive': return 'Not Started';
            default: return 'Unknown';
        }
    };

    const getStatusIcon = (status) => {
        switch (status) {
            case 'success': return <CheckCircle size={16} />;
            case 'warning': return <AlertTriangle size={16} />;
            case 'destructive': return <AlertCircle size={16} />;
            default: return null;
        }
    };

    const handleCopy = (text, label) => {
        if (onCopy) {
            onCopy(text, label);
        } else {
            navigator.clipboard.writeText(text);
        }
    };

    const inputStyle = {
        padding: '0.375rem 0.5rem',
        border: '1px solid var(--color-border)',
        borderRadius: '6px',
        fontSize: '0.875rem',
        background: 'var(--color-bg-primary)',
        color: 'var(--color-text-primary)',
        width: '100%',
        outline: 'none',
    };

    const inputErrorStyle = {
        ...inputStyle,
        borderColor: 'var(--color-danger)',
    };

    const errorTextStyle = {
        color: 'var(--color-danger)',
        fontSize: '0.75rem',
        marginTop: '0.25rem',
    };

    return (
        <div
            className="modal-overlay"
            onClick={onClose}
        >
            <div className="modal-content" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()} style={{ maxWidth: '800px', maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', position: 'relative' }}>
                <div style={{
                    position: 'absolute',
                    top: '1rem',
                    right: '3rem',
                    fontSize: '0.75rem',
                    color: 'var(--color-text-muted)',
                    background: 'var(--color-bg-secondary)',
                    padding: '0.25rem 0.5rem',
                    borderRadius: '4px',
                    zIndex: 1
                }}>
                    Use ↑↓ arrows to navigate, Esc to close
                </div>
                <div className="modal-header">
                    <h2>Student Details</h2>
                    <button className="close-button" aria-label="Close" onClick={onClose}>
                        <X size={20} />
                    </button>
                </div>

                {/* Modal Tabs */}
                <div className="modal-tabs">
                    <button
                        onClick={() => setModalTab('details')}
                        style={{
                            padding: '0.75rem 1rem',
                            border: 'none',
                            background: 'none',
                            cursor: 'pointer',
                            borderBottom: modalTab === 'details' ? '2px solid var(--color-info)' : '2px solid transparent',
                            color: modalTab === 'details' ? 'var(--color-info)' : 'var(--color-text-secondary)',
                            fontWeight: modalTab === 'details' ? 600 : 400,
                            fontSize: '0.875rem'
                        }}
                    >
                        Details
                    </button>
                    <button
                        onClick={() => setModalTab('notes')}
                        style={{
                            padding: '0.75rem 1rem',
                            border: 'none',
                            background: 'none',
                            cursor: 'pointer',
                            borderBottom: modalTab === 'notes' ? '2px solid var(--color-info)' : '2px solid transparent',
                            color: modalTab === 'notes' ? 'var(--color-info)' : 'var(--color-text-secondary)',
                            fontWeight: modalTab === 'notes' ? 600 : 400,
                            fontSize: '0.875rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem'
                        }}
                    >
                        <FileText size={16} />
                        Notes
                    </button>
                    <button
                        onClick={() => setModalTab('activity')}
                        style={{
                            padding: '0.75rem 1rem',
                            border: 'none',
                            background: 'none',
                            cursor: 'pointer',
                            borderBottom: modalTab === 'activity' ? '2px solid var(--color-info)' : '2px solid transparent',
                            color: modalTab === 'activity' ? 'var(--color-info)' : 'var(--color-text-secondary)',
                            fontWeight: modalTab === 'activity' ? 600 : 400,
                            fontSize: '0.875rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem'
                        }}
                    >
                        <History size={16} />
                        Activity Log
                    </button>
                </div>

                <div className="modal-body" style={{ overflowY: 'auto', flex: 1 }}>
                    {modalTab === 'details' && (
                        <>
                            {/* General error banner */}
                            {editErrors.general && (
                                <div style={{ background: 'var(--color-danger-bg)', color: 'var(--color-danger)', padding: '0.75rem 1rem', borderRadius: '6px', marginBottom: '1rem', fontSize: '0.875rem' }}>
                                    {editErrors.general}
                                </div>
                            )}

                            <div className="student-profile-header">
                                <div className="avatar-placeholder" style={{
                                    width: '64px', height: '64px', borderRadius: '50%',
                                    background: 'var(--color-bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: '1.5rem', fontWeight: 'bold', color: 'var(--color-text-primary)', flexShrink: 0
                                }}>
                                    {(isEditing ? editData.first_name?.[0] : student.name?.[0]) || '?'}
                                </div>

                                {isEditing ? (
                                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                            <div style={{ flex: 1 }}>
                                                <label style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginBottom: '0.125rem', display: 'block' }}>First Name</label>
                                                <input
                                                    style={editErrors.first_name ? inputErrorStyle : inputStyle}
                                                    value={editData.first_name}
                                                    onChange={e => setEditData(d => ({ ...d, first_name: e.target.value }))}
                                                    placeholder="First name"
                                                />
                                                {editErrors.first_name && <div style={errorTextStyle}>{editErrors.first_name}</div>}
                                            </div>
                                            <div style={{ flex: 1 }}>
                                                <label style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginBottom: '0.125rem', display: 'block' }}>Last Name</label>
                                                <input
                                                    style={editErrors.last_name ? inputErrorStyle : inputStyle}
                                                    value={editData.last_name}
                                                    onChange={e => setEditData(d => ({ ...d, last_name: e.target.value }))}
                                                    placeholder="Last name"
                                                />
                                                {editErrors.last_name && <div style={errorTextStyle}>{editErrors.last_name}</div>}
                                            </div>
                                        </div>
                                        <div>
                                            <label style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginBottom: '0.125rem', display: 'block' }}>Email</label>
                                            <input
                                                style={editErrors.email ? inputErrorStyle : inputStyle}
                                                value={editData.email}
                                                onChange={e => setEditData(d => ({ ...d, email: e.target.value }))}
                                                placeholder="Email"
                                                type="email"
                                            />
                                            {editErrors.email && <div style={errorTextStyle}>{editErrors.email}</div>}
                                        </div>
                                        <div>
                                            <label style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginBottom: '0.125rem', display: 'block' }}>Registration Number</label>
                                            <input
                                                style={editErrors.registration_number ? inputErrorStyle : inputStyle}
                                                value={editData.registration_number}
                                                onChange={e => setEditData(d => ({ ...d, registration_number: e.target.value }))}
                                                placeholder="Registration number"
                                            />
                                            {editErrors.registration_number && <div style={errorTextStyle}>{editErrors.registration_number}</div>}
                                        </div>
                                    </div>
                                ) : (
                                    <div style={{ flex: 1 }}>
                                        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{student.name}</h2>
                                        <div style={{ color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            {student.email}
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleCopy(student.email, 'Email');
                                                }}
                                                style={{
                                                    background: 'none',
                                                    border: 'none',
                                                    cursor: 'pointer',
                                                    padding: '0.25rem',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    color: 'var(--color-text-secondary)',
                                                    borderRadius: '4px',
                                                    transition: 'all 0.2s'
                                                }}
                                                onMouseEnter={(e) => {
                                                    e.currentTarget.style.backgroundColor = 'var(--color-bg-secondary)';
                                                    e.currentTarget.style.color = 'var(--color-text-dark)';
                                                }}
                                                onMouseLeave={(e) => {
                                                    e.currentTarget.style.backgroundColor = 'transparent';
                                                    e.currentTarget.style.color = 'var(--color-text-secondary)';
                                                }}
                                                title="Copy email"
                                            >
                                                <Copy size={14} />
                                            </button>
                                        </div>
                                        <div style={{ display: 'flex', gap: '1rem', marginTop: '0.25rem', alignItems: 'center' }}>
                                            <div style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                                {student.registration_number || student.id}
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleCopy(student.registration_number || student.id, 'Registration Number');
                                                    }}
                                                    style={{
                                                        background: 'none',
                                                        border: 'none',
                                                        cursor: 'pointer',
                                                        padding: '0.125rem',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        color: 'var(--color-text-muted)',
                                                        borderRadius: '4px',
                                                        transition: 'all 0.2s'
                                                    }}
                                                    onMouseEnter={(e) => {
                                                        e.currentTarget.style.color = 'var(--color-text-dark)';
                                                    }}
                                                    onMouseLeave={(e) => {
                                                        e.currentTarget.style.color = 'var(--color-text-muted)';
                                                    }}
                                                    title="Copy registration number"
                                                >
                                                    <Copy size={12} />
                                                </button>
                                            </div>
                                            {student.academic_year && (
                                                <div style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                                    <Clock size={12} /> {student.academic_year}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                <div className="admin-actions" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem', flexShrink: 0 }}>
                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                        {!isArchived && !isEditing && onUpdateProfile && (
                                            <button
                                                className="btn btn-secondary"
                                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', padding: '0.5rem 1rem' }}
                                                onClick={startEditing}
                                            >
                                                <Pencil size={16} /> Edit
                                            </button>
                                        )}
                                        {!isArchived ? (
                                            !isEditing && (
                                                <button
                                                    className="btn btn-destructive"
                                                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', padding: '0.5rem 1rem' }}
                                                    onClick={() => setShowResetModal(true)}
                                                >
                                                    <RefreshCw size={16} /> Reset Submission
                                                </button>
                                            )
                                        ) : (
                                            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', fontStyle: 'italic' }}>
                                                Read-only archived student
                                            </div>
                                        )}
                                    </div>
                                    {!isArchived && onOpenForm && onCloseForm && (
                                        (isFormClosed && student.has_form_override) || (!isFormClosed && !student.has_form_closed_override) ? (
                                            <button
                                                onClick={() => onCloseForm(student.id)}
                                                className="btn btn-secondary"
                                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', padding: '0.5rem 1rem' }}
                                            >
                                                <Lock size={16} /> Close Form for this student
                                            </button>
                                        ) : (
                                            <button
                                                onClick={() => onOpenForm(student.id)}
                                                className="btn btn-secondary"
                                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', padding: '0.5rem 1rem' }}
                                            >
                                                <Unlock size={16} /> Open Form for this student
                                            </button>
                                        )
                                    )}
                                </div>
                            </div>

                            <div className="details-grid modal-details-grid" style={{ marginBottom: '1.5rem' }}>
                                <div className="detail-card" style={{ background: 'var(--color-bg-tertiary)', padding: '1rem', borderRadius: '8px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', color: 'var(--color-text-secondary)' }}>
                                        <GraduationCap size={16} />
                                        <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>Primary Track</span>
                                    </div>
                                    <div style={{
                                        fontWeight: 600,
                                        color: student.track_color || (student.track === 'Common to All' || student.track === 'Common' ? 'var(--color-accent)' : 'inherit')
                                    }}>
                                        {student.track}
                                        {student.details?.tracks?.find(t => t.priority === 'Primary')?.status === 'draft' && (
                                            <span style={{
                                                marginLeft: '0.5rem', fontSize: '0.65rem', padding: '2px 6px', borderRadius: '10px',
                                                backgroundColor: 'var(--color-bg-tertiary)', color: 'var(--color-text-secondary)',
                                                fontWeight: 'bold', textTransform: 'uppercase',
                                                border: '1px dashed var(--color-border)',
                                                verticalAlign: 'middle',
                                            }}>
                                                DRAFT
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="detail-card" style={{ background: 'var(--color-bg-tertiary)', padding: '1rem', borderRadius: '8px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', color: 'var(--color-text-secondary)' }}>
                                        <Clock size={16} />
                                        <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>Enrollment Status</span>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        <span className={'status-badge ' + student.status}>
                                            {getStatusIcon(student.status)}
                                            <span style={{ marginLeft: '4px' }}>{getStatusText(student.status)}</span>
                                        </span>
                                        {!student.is_active && student.details?.inactive_reason && (
                                            <div style={{ marginTop: '0.25rem', fontSize: '0.8rem', color: 'var(--color-danger-dark)' }}>
                                                <div style={{ fontWeight: 600 }}>Inactive reason:</div>
                                                <div>{student.details.inactive_reason}</div>
                                                {student.details.inactive_at && (
                                                    <div style={{ marginTop: '0.25rem', color: 'var(--color-text-muted)' }}>
                                                        Deactivated at: {new Date(student.details.inactive_at).toLocaleString()}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {student.secondary_track && (
                                <div
                                    className="secondary-track-section"
                                    style={{
                                        marginBottom: '1.5rem',
                                        padding: '1rem',
                                        background: trackView === 'secondary' ? 'var(--color-success-light)' : 'var(--color-success-bg)',
                                        borderRadius: '8px',
                                        border: trackView === 'secondary' ? '2px solid var(--color-success)' : '1px solid var(--color-success-light)',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s'
                                    }}
                                    onClick={() => setTrackView(trackView === 'primary' ? 'secondary' : 'primary')}
                                >
                                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.875rem', color: 'var(--color-success-dark)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <GraduationCap size={16} /> Secondary Track Choice
                                        {trackView === 'secondary' && <span style={{ fontSize: '0.75rem', marginLeft: 'auto', color: 'var(--color-success-dark)' }}>(Viewing)</span>}
                                    </h4>
                                    <div style={{ fontWeight: 600, color: student.secondary_track.color || 'var(--color-success-dark)' }}>
                                        {student.secondary_track.name}
                                        {student.details?.tracks?.find(t => t.priority === 'Secondary')?.status === 'draft' && (
                                            <span style={{
                                                marginLeft: '0.5rem', fontSize: '0.65rem', padding: '2px 6px', borderRadius: '10px',
                                                backgroundColor: 'var(--color-bg-tertiary)', color: 'var(--color-text-secondary)',
                                                fontWeight: 'bold', textTransform: 'uppercase',
                                                border: '1px dashed var(--color-border)',
                                                verticalAlign: 'middle',
                                            }}>
                                                DRAFT
                                            </span>
                                        )}
                                    </div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>
                                        Click to view modules for this track
                                    </div>
                                </div>
                            )}

                            {/* Track View Toggle */}
                            {student.secondary_track && (
                                <div className="modal-track-tabs">
                                    <button
                                        className={`subtab-button ${trackView === 'primary' ? 'active' : ''}`}
                                        onClick={() => setTrackView('primary')}
                                    >
                                        Primary Track Modules
                                    </button>
                                    <button
                                        className={`subtab-button ${trackView === 'secondary' ? 'active' : ''}`}
                                        onClick={() => setTrackView('secondary')}
                                    >
                                        Secondary Track Modules
                                    </button>
                                </div>
                            )}

                            <div className="modules-section">
                                <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                                    <BookOpen size={18} />
                                    Selected Modules {trackView === 'secondary' && student.secondary_track && `(${student.secondary_track.name})`}
                                </h4>

                                {student.details?.modules && student.details.modules.length > 0 ? (() => {
                                    let filteredModules = student.details.modules;

                                    if (student.secondary_track) {
                                        filteredModules = student.details.modules.filter(module => {
                                            if (trackView === 'primary') {
                                                return module.primary_track_type !== null;
                                            } else {
                                                return module.secondary_track_type !== null;
                                            }
                                        });
                                    } else {
                                        filteredModules = student.details.modules.filter(module => {
                                            return module.primary_track_type !== null;
                                        });
                                    }

                                    const sortedModules = [...filteredModules].sort((a, b) => {
                                        const typeOrder = { 'CORE': 1, 'OPTIONAL': 2, 'REPLACEMENT_OPTIONAL': 3 };
                                        const aType = trackView === 'primary' ? (a.primary_track_type || a.type) : (a.secondary_track_type || a.type);
                                        const bType = trackView === 'primary' ? (b.primary_track_type || b.type) : (b.secondary_track_type || b.type);
                                        const aOrder = typeOrder[aType] || 99;
                                        const bOrder = typeOrder[bType] || 99;
                                        return aOrder - bOrder;
                                    });

                                    return (
                                        <div className="modules-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                            {sortedModules.map((module, idx) => {
                                                const moduleType = trackView === 'primary'
                                                    ? (module.primary_track_type || module.type)
                                                    : (module.secondary_track_type || module.type);
                                                const isCommon = moduleType === 'COMMON';
                                                const isCore = moduleType === 'CORE';
                                                const isOptional = moduleType === 'OPTIONAL';
                                                const isFallback = moduleType === 'REPLACEMENT_OPTIONAL';
                                                const isDraft = module.status === 'draft';
                                                const trackColor = trackView === 'primary'
                                                    ? student.track_color
                                                    : (student.secondary_track?.color || null);

                                                const moduleColor = isCommon ? 'var(--color-accent)' : (isCore ? trackColor : (isOptional ? 'var(--color-success)' : (isFallback ? 'var(--color-danger)' : null)));
                                                const borderColor = isDraft ? 'var(--color-border)' : (moduleColor ? `${moduleColor}40` : (isFallback ? 'var(--color-danger)' : 'var(--color-border)'));
                                                const backgroundColor = isDraft ? 'var(--color-bg-secondary)' : (moduleColor ? `${moduleColor}08` : (isFallback ? 'var(--color-danger-bg, #fef2f2)' : 'var(--color-bg-primary)'));

                                                return (
                                                    <div key={idx} style={{
                                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                                        padding: '0.75rem',
                                                        border: `${isDraft ? '1.5px dashed' : '1px solid'}`,
                                                        borderColor: borderColor,
                                                        backgroundColor: backgroundColor,
                                                        borderRadius: '6px',
                                                        position: 'relative',
                                                        overflow: 'hidden',
                                                        opacity: isDraft ? 0.7 : 1,
                                                    }}>
                                                        {!isDraft && moduleColor && (
                                                            <div style={{
                                                                position: 'absolute', left: 0, top: 0, bottom: 0, width: '4px',
                                                                backgroundColor: moduleColor
                                                            }} />
                                                        )}
                                                        {!isDraft && isFallback && !moduleColor && (
                                                            <div style={{
                                                                position: 'absolute', left: 0, top: 0, bottom: 0, width: '4px',
                                                                backgroundColor: 'var(--color-danger)'
                                                            }} />
                                                        )}
                                                        <div style={{ paddingLeft: (!isDraft && (moduleColor || isFallback)) ? '0.5rem' : 0 }}>
                                                            <div style={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                                {module.name}
                                                                {isDraft && (
                                                                    <span style={{
                                                                        fontSize: '0.65rem', padding: '2px 6px', borderRadius: '10px',
                                                                        backgroundColor: 'var(--color-bg-tertiary)', color: 'var(--color-text-secondary)',
                                                                        fontWeight: 'bold', textTransform: 'uppercase',
                                                                        border: '1px dashed var(--color-border)',
                                                                    }}>
                                                                        DRAFT
                                                                    </span>
                                                                )}
                                                                {!isDraft && isCommon && (
                                                                    <span style={{
                                                                        fontSize: '0.65rem', padding: '2px 6px', borderRadius: '10px',
                                                                        backgroundColor: moduleColor || 'var(--color-accent)', color: 'var(--color-bg-primary)',
                                                                        fontWeight: 'bold', textTransform: 'uppercase'
                                                                    }}>
                                                                        COMMON
                                                                    </span>
                                                                )}
                                                                {!isDraft && isCore && (
                                                                    <span style={{
                                                                        fontSize: '0.65rem', padding: '2px 6px', borderRadius: '10px',
                                                                        backgroundColor: moduleColor || 'var(--color-info)', color: 'var(--color-bg-primary)',
                                                                        fontWeight: 'bold', textTransform: 'uppercase'
                                                                    }}>
                                                                        CORE
                                                                    </span>
                                                                )}
                                                                {!isDraft && isOptional && (
                                                                    <span style={{
                                                                        fontSize: '0.65rem', padding: '2px 6px', borderRadius: '10px',
                                                                        backgroundColor: 'var(--color-success)', color: 'var(--color-bg-primary)',
                                                                        fontWeight: 'bold', textTransform: 'uppercase'
                                                                    }}>
                                                                        OPTIONAL
                                                                    </span>
                                                                )}
                                                                {!isDraft && !isCore && !isOptional && !isFallback && !isCommon && module.type && (
                                                                    <span style={{
                                                                        fontSize: '0.65rem', padding: '2px 6px', borderRadius: '10px',
                                                                        backgroundColor: 'var(--color-bg-secondary)', color: 'var(--color-text-secondary)',
                                                                        fontWeight: 'bold', textTransform: 'uppercase'
                                                                    }}>
                                                                        {module.type}
                                                                    </span>
                                                                )}
                                                                {!isDraft && isFallback && (
                                                                    <span style={{
                                                                        fontSize: '0.65rem', padding: '2px 6px', borderRadius: '10px',
                                                                        backgroundColor: 'var(--color-danger)', color: 'var(--color-bg-primary)',
                                                                        fontWeight: 'bold', textTransform: 'uppercase'
                                                                    }}>
                                                                        FALLBACK
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>{module.code}</div>
                                                        </div>
                                                        <div style={{
                                                            background: isDraft ? 'var(--color-bg-tertiary)' : 'var(--color-info-light)', color: isDraft ? 'var(--color-text-secondary)' : 'var(--color-info-dark)', padding: '0.25rem 0.5rem',
                                                            borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600
                                                        }}>
                                                            {module.credits} Credits
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    );
                                })() : (
                                    <div style={{ padding: '1rem', textAlign: 'center', background: 'var(--color-bg-tertiary)', borderRadius: '8px', color: 'var(--color-text-secondary)' }}>
                                        No modules selected yet.
                                    </div>
                                )}
                            </div>
                        </>
                    )}

                    {/* Notes Tab */}
                    {modalTab === 'notes' && (
                        <StudentNotesSection studentId={student.id} studentName={student.name} tabName="Students" />
                    )}

                    {/* Activity Log Tab */}
                    {modalTab === 'activity' && (
                        <StudentActivityLogSection studentId={student.id} />
                    )}
                </div>

                {/* Reset Submission Mode Modal */}
                {showResetModal && (
                    <div
                        className="modal-overlay"
                        style={{ position: 'absolute', inset: 0, zIndex: 10, borderRadius: 'inherit' }}
                        onClick={() => { setShowResetModal(false); setResetMode('draft'); }}
                    >
                        <div
                            className="modal-content"
                            role="dialog"
                            aria-modal="true"
                            style={{ maxWidth: '460px' }}
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="modal-header">
                                <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.125rem' }}>
                                    <RefreshCw size={18} /> Reset Submission
                                </h2>
                                <button className="modal-close" aria-label="Close" onClick={() => { setShowResetModal(false); setResetMode('draft'); }}>
                                    <X size={18} />
                                </button>
                            </div>

                            <div className="modal-section" style={{ borderBottom: 'none' }}>
                                <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                                    Choose how to reset <strong>{student.name}</strong>&apos;s submission:
                                </p>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                                    {/* Option 1 — Revert to Draft */}
                                    <label
                                        style={{
                                            display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                                            padding: '0.75rem 1rem', borderRadius: '0.5rem', cursor: 'pointer',
                                            border: `1.5px solid ${resetMode === 'draft' ? 'var(--color-info)' : 'var(--color-border)'}`,
                                            background: resetMode === 'draft' ? 'var(--color-info-light)' : 'var(--color-bg-primary)',
                                            transition: 'border-color 0.15s, background 0.15s',
                                        }}
                                    >
                                        <input
                                            type="radio"
                                            name="resetModeDetails"
                                            value="draft"
                                            checked={resetMode === 'draft'}
                                            onChange={() => setResetMode('draft')}
                                            style={{ marginTop: '3px', cursor: 'pointer', accentColor: 'var(--color-info)' }}
                                        />
                                        <span>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-text-dark)' }}>
                                                <RefreshCw size={14} /> Revert to Draft
                                            </span>
                                            <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '0.2rem' }}>
                                                Preserves track &amp; module selections. Student can re-submit from where they left off.
                                            </span>
                                        </span>
                                    </label>

                                    {/* Option 2 — Clear Completely */}
                                    <label
                                        style={{
                                            display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                                            padding: '0.75rem 1rem', borderRadius: '0.5rem', cursor: 'pointer',
                                            border: `1.5px solid ${resetMode === 'delete' ? 'var(--color-danger)' : 'var(--color-border)'}`,
                                            background: resetMode === 'delete' ? 'var(--color-danger-bg)' : 'var(--color-bg-primary)',
                                            transition: 'border-color 0.15s, background 0.15s',
                                        }}
                                    >
                                        <input
                                            type="radio"
                                            name="resetModeDetails"
                                            value="delete"
                                            checked={resetMode === 'delete'}
                                            onChange={() => setResetMode('delete')}
                                            style={{ marginTop: '3px', cursor: 'pointer', accentColor: 'var(--color-danger)' }}
                                        />
                                        <span>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-danger)' }}>
                                                <Trash2 size={14} /> Clear Completely
                                            </span>
                                            <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '0.2rem' }}>
                                                Deletes all track &amp; module selections. Student starts completely from scratch.
                                            </span>
                                        </span>
                                    </label>
                                </div>
                            </div>

                            <div className="modal-footer">
                                <button className="btn btn-secondary" onClick={() => { setShowResetModal(false); setResetMode('draft'); }}>Cancel</button>
                                <button
                                    className={`btn ${resetMode === 'delete' ? 'btn-danger' : 'btn-primary'}`}
                                    onClick={() => {
                                        setShowResetModal(false);
                                        onResetSubmission && onResetSubmission(student.id, resetMode);
                                        setResetMode('draft');
                                    }}
                                >
                                    {resetMode === 'delete'
                                        ? <><Trash2 size={15} /> Clear Completely</>
                                        : <><RefreshCw size={15} /> Revert to Draft</>
                                    }
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                <div className="modal-footer" style={{ display: 'flex', justifyContent: isEditing ? 'space-between' : 'flex-end', gap: '0.5rem' }}>
                    {isEditing ? (
                        <>
                            <button className="btn btn-secondary" onClick={cancelEditing} disabled={isSaving}>Cancel</button>
                            <button
                                className="btn btn-primary"
                                onClick={handleSave}
                                disabled={isSaving}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                            >
                                <Save size={16} />
                                {isSaving ? 'Saving...' : 'Save Changes'}
                            </button>
                        </>
                    ) : (
                        <button className="btn btn-secondary" onClick={onClose}>Close</button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default StudentDetailsModal;
