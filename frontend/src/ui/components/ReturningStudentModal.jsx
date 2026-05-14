import React, { useState, useEffect } from 'react';
import { X, CheckCircle, AlertTriangle, AlertCircle, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { studentsAPI } from '../../services/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

/**
 * ReturningStudentModal - Modal for managing returning students or editing active students
 * 
 * For archived students: Shows compatibility of previous selections with current year curriculum
 * For active students: Shows direct assignment form (skips compatibility check)
 * 
 * Props:
 * - student: Student object with id and name
 * - onClose: Callback when modal is closed
 * - onSuccess: Callback when assignment is successful
 * - isArchived: Whether student is archived (default: true). If false, skips compatibility view.
 */
const buildModuleTemplate = (track) => {
    const req = track?.optional_requirement || {};
    const mandatoryCount = Math.max(req.mandatory_count ?? 0, 0);
    const extraCount = Math.max(req.effective_extra ?? 0, 0);
    return {
        mandatory: Array(mandatoryCount).fill(null),
        extra: Array(extraCount).fill(null),
    };
};

const getOrdinal = (n) => {
    const v = n % 100;
    if (v >= 11 && v <= 13) return `${n}th`;
    const s = ['th', 'st', 'nd', 'rd'];
    return `${n}${s[v % 10] || 'th'}`;
};

const getModuleStatusLabel = (moduleId, selections) => {
    const mandatory = selections?.mandatory || [];
    const extra = selections?.extra || [];
    const mandIdx = mandatory.indexOf(moduleId);
    const extraIdx = extra.indexOf(moduleId);
    if (mandIdx >= 0) return `${getOrdinal(mandIdx + 1)} optional`;
    if (extraIdx >= 0) return `${getOrdinal(extraIdx + 1)} fallback`;
    return 'other';
};

const ReturningStudentModal = ({ student, onClose, onSuccess, isArchived = true }) => {
    const queryClient = useQueryClient();
    const [showAssignmentForm, setShowAssignmentForm] = useState(!isArchived); // Start with form open for active students
    const [selectedTrack, setSelectedTrack] = useState('');
    const [secondaryTrack, setSecondaryTrack] = useState('');
    const [moduleSelections, setModuleSelections] = useState({}); // { trackId: { mandatory: [id|null], extra: [id|null] } }
    const [coreSelections, setCoreSelections] = useState({}); // { trackId: number[] } - for partial enrollment only
    const [commonSelections, setCommonSelections] = useState([]); // number[] - common modules (global, like core)
    const [isPartialEnrollment, setIsPartialEnrollment] = useState(false);
    const [adminNotes, setAdminNotes] = useState('');
    const [expandedSection, setExpandedSection] = useState('tracks');

    // Fetch compatibility data (for archived students) or just available tracks (for active students)
    // The endpoint returns available_tracks which we need for the assignment form
    const { data: compatibility, isLoading, error } = useQuery({
        queryKey: ['student-compatibility', student.id],
        queryFn: () => studentsAPI.checkCompatibility(student.id),
        enabled: !!student.id, // Always fetch to get available tracks/modules
    });

    // Pre-populate form with student's current selections (active or returning/archived)
    useEffect(() => {
        if (compatibility?.current_selections && compatibility?.available_tracks) {
            const { primary_track_id, secondary_track_id, optional_module_prefs, fallback_module_prefs, core_module_prefs, common_module_prefs, is_partial_enrollment } = compatibility.current_selections;
            const tracks = compatibility.available_tracks;

            if (primary_track_id) setSelectedTrack(String(primary_track_id));
            if (secondary_track_id) setSecondaryTrack(String(secondary_track_id));
            if (typeof is_partial_enrollment === 'boolean') setIsPartialEnrollment(is_partial_enrollment);

            const nextSelections = {};
            const trackIds = [primary_track_id, secondary_track_id].filter(Boolean);
            trackIds.forEach(trackId => {
                const track = tracks.find(t => String(t.track_id) === String(trackId));
                const template = buildModuleTemplate(track);
                const mandatory = (optional_module_prefs || []).filter(m => m.track_id === trackId).map(m => m.module_id);
                const extra = (fallback_module_prefs || []).filter(m => m.track_id === trackId).map(m => m.module_id);
                nextSelections[String(trackId)] = {
                    mandatory: template.mandatory.map((_, i) => mandatory[i] ?? null),
                    extra: template.extra.map((_, i) => extra[i] ?? null),
                };
            });
            setModuleSelections(nextSelections);

            // Prefill core selections for partial enrollment
            const nextCore = {};
            (core_module_prefs || []).forEach(m => {
                const tid = String(m.track_id);
                if (!nextCore[tid]) nextCore[tid] = [];
                nextCore[tid].push(m.module_id);
            });
            setCoreSelections(nextCore);

            // Prefill common selections (all common for full, stored for partial)
            const nextCommon = (common_module_prefs || []).map(m => m.module_id);
            setCommonSelections(nextCommon.length ? nextCommon : (compatibility.common_modules || []).map(m => m.module_id));
        }
    }, [compatibility]);

    // Admin override mutation
    const overrideMutation = useMutation({
        mutationFn: (data) => studentsAPI.adminOverridePreferences(student.id, data),
        onSuccess: (response) => {
            queryClient.invalidateQueries({ queryKey: ['students'] });
            queryClient.invalidateQueries({ queryKey: ['students', 'archive'] });
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['statistics'] });
            queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
            queryClient.invalidateQueries({ queryKey: ['notes'] });
            queryClient.invalidateQueries({ queryKey: ['student'] });
            alert(`Success: Student assigned to track with ${response.module_count} modules.`);
            if (onSuccess) onSuccess();
            onClose();
        },
        onError: (error) => {
            alert(`Failed to assign preferences: ${error.message}`);
        }
    });

    // --- SWAP LOGIC ---
    // When swapping, fit module IDs into each track's template (different tracks have different slot counts).
    const fitIdsToTrackTemplate = (moduleIds, track) => {
        const template = buildModuleTemplate(track);
        const optionalIds = (track?.modules || []).filter(m => m.module_type === 'OPTIONAL' || m.module_type === 'REPLACEMENT_OPTIONAL').map(m => m.module_id);
        const validIds = moduleIds.filter(id => optionalIds.includes(id));
        const mandatory = template.mandatory.map((_, i) => validIds[i] ?? null);
        const extra = template.extra.map((_, i) => validIds[template.mandatory.length + i] ?? null);
        return { mandatory, extra };
    };

    const handleSwapTracks = () => {
        if (!selectedTrack || !secondaryTrack || !availableTracks?.length) return;
        const oldPrimaryId = parseInt(selectedTrack);
        const oldSecondaryId = parseInt(secondaryTrack);
        const primaryTrack = availableTracks.find(t => t.track_id.toString() === selectedTrack);
        const secondaryTrackData = availableTracks.find(t => t.track_id.toString() === secondaryTrack);

        setSelectedTrack(String(oldSecondaryId));
        setSecondaryTrack(String(oldPrimaryId));
        setModuleSelections(prev => {
            const oldPrimarySelections = prev[oldPrimaryId] || { mandatory: [], extra: [] };
            const oldSecondarySelections = prev[oldSecondaryId] || { mandatory: [], extra: [] };
            const oldPrimaryIds = [...(oldPrimarySelections.mandatory || []), ...(oldPrimarySelections.extra || [])].filter(Boolean);
            const oldSecondaryIds = [...(oldSecondarySelections.mandatory || []), ...(oldSecondarySelections.extra || [])].filter(Boolean);

            // After swap: new primary was old secondary, new secondary was old primary
            const newPrimaryFitted = fitIdsToTrackTemplate(oldSecondaryIds, secondaryTrackData);
            const newSecondaryFitted = fitIdsToTrackTemplate(oldPrimaryIds, primaryTrack);

            setCoreSelections(prevCore => {
                const pc = prevCore[String(oldPrimaryId)] || prevCore[oldPrimaryId] || [];
                const sc = prevCore[String(oldSecondaryId)] || prevCore[oldSecondaryId] || [];
                return { ...prevCore, [String(oldSecondaryId)]: sc, [String(oldPrimaryId)]: pc };
            });

            return {
                ...prev,
                [oldSecondaryId]: newPrimaryFitted,
                [oldPrimaryId]: newSecondaryFitted,
            };
        });
    };
    // --- END SWAP LOGIC ---

    const handleSubmit = () => {
        if (!selectedTrack) {
            alert('Please select a primary track.');
            return;
        }
        const primaryTrackData = availableTracks.find(t => t.track_id.toString() === selectedTrack);
        const secondaryTrackData = secondaryTrack ? availableTracks.find(t => t.track_id.toString() === secondaryTrack) : null;
        const primarySelections = moduleSelections[selectedTrack];
        const secondarySelections = secondaryTrack ? moduleSelections[secondaryTrack] : null;
        const primaryOptionalIds = [...(primarySelections?.mandatory || []), ...(primarySelections?.extra || [])].filter(Boolean).map(Number);
        const secondaryOptionalIds = [...(secondarySelections?.mandatory || []), ...(secondarySelections?.extra || [])].filter(Boolean).map(Number);
        const primaryCoreCount = (coreSelections[selectedTrack] || []).filter(Boolean).length;
        if (primaryOptionalIds.length === 0 && !isPartialEnrollment) {
            alert('Please select at least one optional module for the primary track.');
            return;
        }
        if (primaryOptionalIds.length === 0 && primaryCoreCount === 0 && isPartialEnrollment) {
            alert('Please select at least one module (core or optional) for the primary track.');
            return;
        }

        // Full enrollment: include all CORE + COMMON (come with track). Partial: include only selected core + common + optional.
        const commonIds = (compatibility?.common_modules || []).map(m => m.module_id);
        const selectedCommonIds = isPartialEnrollment ? commonSelections.filter(Boolean) : commonIds;
        let primaryIds = primaryOptionalIds;
        let secondaryIds = secondaryOptionalIds;
        if (!isPartialEnrollment) {
            const primaryCore = (primaryTrackData?.modules || []).filter(m => m.module_type === 'CORE').map(m => m.module_id);
            const secondaryCore = (secondaryTrackData?.modules || []).filter(m => m.module_type === 'CORE').map(m => m.module_id);
            primaryIds = [...primaryCore, ...selectedCommonIds, ...primaryOptionalIds];
            secondaryIds = secondaryTrackData ? [...secondaryCore, ...secondaryOptionalIds] : [];
        } else {
            const primaryCore = (coreSelections[selectedTrack] || []).filter(Boolean);
            const secondaryCore = secondaryTrack ? (coreSelections[secondaryTrack] || []).filter(Boolean) : [];
            primaryIds = [...primaryCore, ...selectedCommonIds, ...primaryOptionalIds];
            secondaryIds = secondaryTrack ? [...secondaryCore, ...secondaryOptionalIds] : [];
        }

        overrideMutation.mutate({
            track_id: parseInt(selectedTrack),
            secondary_track_id: secondaryTrack ? parseInt(secondaryTrack) : null,
            primary_module_ids: primaryIds,
            secondary_module_ids: secondaryIds,
            is_partial_enrollment: isPartialEnrollment,
            admin_notes: adminNotes || null
        });
    };

    const updateCoreSelection = (trackId, moduleId, checked) => {
        const tid = String(trackId);
        setCoreSelections(prev => {
            const current = prev[tid] || [];
            if (checked) return { ...prev, [tid]: [...current.filter(id => id !== moduleId), moduleId] };
            return { ...prev, [tid]: current.filter(id => id !== moduleId) };
        });
    };

    const updateCommonSelection = (moduleId, checked) => {
        setCommonSelections(prev => {
            if (checked) return [...prev.filter(id => id !== moduleId), moduleId];
            return prev.filter(id => id !== moduleId);
        });
    };

    const updateModuleSelection = (trackId, type, index, moduleId) => {
        const tid = String(trackId);
        setModuleSelections(prev => {
            const current = prev[tid] || { mandatory: [], extra: [] };
            const next = { ...prev, [tid]: { mandatory: [...(current.mandatory || [])], extra: [...(current.extra || [])] } };
            const mid = moduleId ? Number(moduleId) : null;
            // Clear this module from any other slot (so it can move between mandatory/fallback)
            if (mid) {
                next[tid].mandatory = next[tid].mandatory.map(v => v === mid ? null : v);
                next[tid].extra = next[tid].extra.map(v => v === mid ? null : v);
            }
            next[tid][type][index] = mid;
            return next;
        });
    };


    // Show loading state while fetching data
    if (isLoading) {
        return (
            <div className="modal-overlay" onClick={onClose}>
                <div className="modal-content" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()} style={{ maxWidth: '700px' }}>
                    <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                        <RefreshCw size={24} style={{ animation: 'spin 1s linear infinite' }} />
                        <p style={{ marginTop: '1rem' }}>Loading compatibility data...</p>
                    </div>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="modal-overlay" onClick={onClose}>
                <div className="modal-content" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px' }}>
                    <div className="modal-header">
                        <h2>Compatibility Check</h2>
                        <button className="close-button" aria-label="Close" onClick={onClose}><X size={20} /></button>
                    </div>
                    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-danger)' }}>
                        <AlertCircle size={48} style={{ marginBottom: '1rem' }} />
                        <p>Failed to load compatibility data: {error.message}</p>
                    </div>
                </div>
            </div>
        );
    }

    const tracksCompat = compatibility?.compatibility?.tracks || [];
    const modulesCompat = compatibility?.compatibility?.modules || [];
    const commonModulesCompat = compatibility?.compatibility?.common_modules || [];
    const availableTracks = compatibility?.available_tracks || [];
    const availableTracksCount = tracksCompat.filter(t => t.available).length;
    const availableModulesCount = modulesCompat.filter(m => m.available).length;
    const availableCommonCount = commonModulesCompat.filter(m => m.available).length;

    // Modal title based on student type
    const modalTitle = isArchived ? 'Returning Student Management' : 'Edit Student Enrollment';

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()} style={{ maxWidth: '750px', maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <div className="modal-header">
                    <h2>{modalTitle}</h2>
                    <button className="close-button" aria-label="Close" onClick={onClose}><X size={20} /></button>
                </div>

                <div className="modal-body" style={{ overflowY: 'auto', flex: 1 }}>
                    {/* Student Info - different display for archived vs active */}
                    <div style={{
                        background: 'var(--color-bg-tertiary)',
                        padding: '1rem',
                        borderRadius: '0.5rem',
                        marginBottom: '1.5rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                    }}>
                        <div>
                            <div style={{ fontWeight: 600, fontSize: '1.1rem' }}>
                                {isArchived ? compatibility?.student?.name : student.name}
                            </div>
                            <div style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
                                {isArchived ? compatibility?.student?.email : student.email}
                            </div>
                            {isArchived && (
                                <div style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem', marginTop: '0.25rem' }}>
                                    Previous Year: {compatibility?.student?.previous_year}
                                </div>
                            )}
                        </div>
                        <div style={{ textAlign: 'right' }}>
                            <div style={{
                                background: isArchived ? 'var(--color-info-light)' : 'var(--color-accent-bg)',
                                color: isArchived ? 'var(--color-info-dark)' : 'var(--color-accent-dark)',
                                padding: '0.25rem 0.75rem',
                                borderRadius: '9999px',
                                fontSize: '0.75rem',
                                fontWeight: 500
                            }}>
                                {isArchived ? `Target: ${compatibility?.current_year}` : 'Active Student'}
                            </div>
                        </div>
                    </div>

                    {/* Compatibility Summary - ONLY for archived students */}
                    {isArchived && (
                        <div className="compat-summary-grid">
                            <div style={{
                                background: availableTracksCount === tracksCompat.length && tracksCompat.length > 0 ? 'var(--color-success-bg)' : 'var(--color-warning-bg)',
                                border: `1px solid ${availableTracksCount === tracksCompat.length && tracksCompat.length > 0 ? 'var(--color-success)' : 'var(--color-warning)'}`,
                                borderRadius: '0.5rem',
                                padding: '1rem'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                    {availableTracksCount === tracksCompat.length && tracksCompat.length > 0 ? (
                                        <CheckCircle size={18} style={{ color: 'var(--color-success)' }} />
                                    ) : (
                                        <AlertTriangle size={18} style={{ color: 'var(--color-warning)' }} />
                                    )}
                                    <span style={{ fontWeight: 600 }}>Tracks</span>
                                </div>
                                <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{availableTracksCount}/{tracksCompat.length}</div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>available in current year</div>
                            </div>

                            <div style={{
                                background: availableModulesCount === modulesCompat.length && modulesCompat.length > 0 ? 'var(--color-success-bg)' : 'var(--color-warning-bg)',
                                border: `1px solid ${availableModulesCount === modulesCompat.length && modulesCompat.length > 0 ? 'var(--color-success)' : 'var(--color-warning)'}`,
                                borderRadius: '0.5rem',
                                padding: '1rem'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                    {availableModulesCount === modulesCompat.length && modulesCompat.length > 0 ? (
                                        <CheckCircle size={18} style={{ color: 'var(--color-success)' }} />
                                    ) : (
                                        <AlertTriangle size={18} style={{ color: 'var(--color-warning)' }} />
                                    )}
                                    <span style={{ fontWeight: 600 }}>Modules</span>
                                </div>
                                <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{availableModulesCount}/{modulesCompat.length}</div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>available in current year</div>
                            </div>
                            {commonModulesCompat.length > 0 && (
                                <div style={{
                                    background: availableCommonCount === commonModulesCompat.length ? 'var(--color-success-bg)' : 'var(--color-warning-bg)',
                                    border: `1px solid ${availableCommonCount === commonModulesCompat.length ? 'var(--color-success)' : 'var(--color-warning)'}`,
                                    borderRadius: '0.5rem',
                                    padding: '1rem'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                        {availableCommonCount === commonModulesCompat.length ? (
                                            <CheckCircle size={18} style={{ color: 'var(--color-success)' }} />
                                        ) : (
                                            <AlertTriangle size={18} style={{ color: 'var(--color-warning)' }} />
                                        )}
                                        <span style={{ fontWeight: 600 }}>Common Modules</span>
                                    </div>
                                    <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{availableCommonCount}/{commonModulesCompat.length}</div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>available in current year</div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Collapsible Sections for Details */}
                    <div style={{ marginBottom: '1rem' }}>
                        <button
                            onClick={() => setExpandedSection(expandedSection === 'tracks' ? '' : 'tracks')}
                            style={{
                                width: '100%',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '0.75rem 1rem',
                                background: 'var(--color-bg-secondary)',
                                border: 'none',
                                borderRadius: '0.5rem',
                                cursor: 'pointer',
                                fontWeight: 500
                            }}
                        >
                            <span>Previous Track Selections</span>
                            {expandedSection === 'tracks' ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                        {expandedSection === 'tracks' && tracksCompat.length > 0 && (
                            <div style={{ padding: '1rem', background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)', borderTop: 'none', borderRadius: '0 0 0.5rem 0.5rem' }}>
                                {tracksCompat.map((track, idx) => (
                                    <div key={track.track_id} style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '0.5rem 0',
                                        borderBottom: idx < tracksCompat.length - 1 ? '1px solid var(--color-bg-secondary)' : 'none'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <span
                                                style={{
                                                    width: '8px',
                                                    height: '8px',
                                                    borderRadius: '50%',
                                                    background: track.color_hex || 'var(--color-text-secondary)'
                                                }}
                                            />
                                            <span style={{ fontWeight: 500 }}>{track.track_name}</span>
                                            <span style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>({track.track_code})</span>
                                            {track.preference_rank === 1 && (
                                                <span style={{
                                                    background: 'var(--color-info-light)',
                                                    color: 'var(--color-info-dark)',
                                                    fontSize: '0.65rem',
                                                    padding: '0.15rem 0.4rem',
                                                    borderRadius: '4px'
                                                }}>
                                                    Primary
                                                </span>
                                            )}
                                        </div>
                                        <span style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.25rem',
                                            fontSize: '0.875rem',
                                            color: track.available ? 'var(--color-success)' : 'var(--color-danger)'
                                        }}>
                                            {track.available ? (
                                                <><CheckCircle size={14} /> Available</>
                                            ) : (
                                                <><AlertCircle size={14} /> {track.reason}</>
                                            )}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    <div style={{ marginBottom: '1.5rem' }}>
                        <button
                            onClick={() => setExpandedSection(expandedSection === 'modules' ? '' : 'modules')}
                            style={{
                                width: '100%',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '0.75rem 1rem',
                                background: 'var(--color-bg-secondary)',
                                border: 'none',
                                borderRadius: '0.5rem',
                                cursor: 'pointer',
                                fontWeight: 500
                            }}
                        >
                            <span>Previous Module Selections</span>
                            {expandedSection === 'modules' ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </button>
                        {expandedSection === 'modules' && modulesCompat.length > 0 && (() => {
                            // Group modules by track
                            const modulesByTrack = {};
                            modulesCompat.forEach(module => {
                                const trackId = module.track_id;
                                if (!modulesByTrack[trackId]) {
                                    // Find track info from tracksCompat
                                    const trackInfo = tracksCompat.find(t => t.track_id === trackId);
                                    modulesByTrack[trackId] = {
                                        trackInfo: trackInfo || { track_name: 'Unknown Track', track_code: '', color_hex: 'var(--color-text-secondary)' },
                                        modules: []
                                    };
                                }
                                modulesByTrack[trackId].modules.push(module);
                            });

                            const trackIds = Object.keys(modulesByTrack);

                            return (
                                <div style={{ padding: '1rem', background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)', borderTop: 'none', borderRadius: '0 0 0.5rem 0.5rem' }}>
                                    {trackIds.map((trackId, trackIdx) => {
                                        const { trackInfo, modules } = modulesByTrack[trackId];
                                        const isPrimary = trackInfo?.preference_rank === 1;

                                        return (
                                            <div key={trackId} style={{ marginBottom: trackIdx < trackIds.length - 1 ? '1rem' : 0 }}>
                                                {/* Track Header */}
                                                <div style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '0.5rem',
                                                    marginBottom: '0.5rem',
                                                    padding: '0.5rem',
                                                    background: 'var(--color-bg-tertiary)',
                                                    borderRadius: '0.25rem'
                                                }}>
                                                    <span
                                                        style={{
                                                            width: '10px',
                                                            height: '10px',
                                                            borderRadius: '50%',
                                                            background: trackInfo?.color_hex || 'var(--color-text-secondary)'
                                                        }}
                                                    />
                                                    <span style={{ fontWeight: 600 }}>{trackInfo?.track_name}</span>
                                                    <span style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>({trackInfo?.track_code})</span>
                                                    {isPrimary && (
                                                        <span style={{
                                                            background: 'var(--color-info-light)',
                                                            color: 'var(--color-info-dark)',
                                                            fontSize: '0.65rem',
                                                            padding: '0.15rem 0.4rem',
                                                            borderRadius: '4px',
                                                            marginLeft: 'auto'
                                                        }}>
                                                            Primary
                                                        </span>
                                                    )}
                                                    {!isPrimary && trackIds.length > 1 && (
                                                        <span style={{
                                                            background: 'var(--color-success-light)',
                                                            color: 'var(--color-success-dark)',
                                                            fontSize: '0.65rem',
                                                            padding: '0.15rem 0.4rem',
                                                            borderRadius: '4px',
                                                            marginLeft: 'auto'
                                                        }}>
                                                            Secondary
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Modules for this track - sorted: CORE first, then OPTIONAL, then FALLBACK */}
                                                <div style={{ maxHeight: '150px', overflowY: 'auto' }}>
                                                    {[...modules].sort((a, b) => {
                                                        const order = { 'core': 1, 'mandatory': 2, 'extra': 3 };
                                                        return (order[a.category] || 99) - (order[b.category] || 99);
                                                    }).map((module, idx) => {
                                                        // Determine display category based on category field
                                                        const isCore = module.category === 'core';
                                                        const isMandatory = module.category === 'mandatory';

                                                        // Style based on StudentsTab pattern: CORE=purple, OPTIONAL=green, FALLBACK=red
                                                        let categoryLabel, categoryBg, categoryColor, borderColor;
                                                        if (isCore) {
                                                            categoryLabel = 'CORE';
                                                            categoryBg = 'var(--color-accent-bg)';
                                                            categoryColor = 'var(--color-accent-dark)';
                                                            borderColor = 'var(--color-accent-border)';
                                                        } else if (isMandatory) {
                                                            categoryLabel = 'OPTIONAL';
                                                            categoryBg = 'var(--color-success-light)';
                                                            categoryColor = 'var(--color-success-dark)';
                                                            borderColor = 'var(--color-success)';
                                                        } else {
                                                            categoryLabel = 'FALLBACK';
                                                            categoryBg = 'var(--color-danger-bg)';
                                                            categoryColor = 'var(--color-danger)';
                                                            borderColor = 'var(--color-danger)';
                                                        }

                                                        return (
                                                            <div key={`${trackId}-${module.module_id}`} style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                padding: '0.5rem 0.75rem',
                                                                borderBottom: idx < modules.length - 1 ? '1px solid var(--color-bg-secondary)' : 'none',
                                                                borderLeft: `3px solid ${borderColor}`
                                                            }}>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                                    <span style={{ fontWeight: 500 }}>{module.module_code}</span>
                                                                    <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>{module.module_name}</span>
                                                                    <span style={{
                                                                        fontSize: '0.65rem',
                                                                        background: categoryBg,
                                                                        color: categoryColor,
                                                                        padding: '0.1rem 0.4rem',
                                                                        borderRadius: '4px',
                                                                        fontWeight: 600
                                                                    }}>
                                                                        {categoryLabel}
                                                                    </span>
                                                                </div>
                                                                <span style={{
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: '0.25rem',
                                                                    fontSize: '0.75rem',
                                                                    color: module.available ? 'var(--color-success)' : 'var(--color-danger)'
                                                                }}>
                                                                    {module.available ? (
                                                                        <><CheckCircle size={12} /> OK</>
                                                                    ) : (
                                                                        <><AlertCircle size={12} /> {module.reason}</>
                                                                    )}
                                                                </span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            );
                        })()}
                    </div>

                    {/* Common Modules (All Tracks) - collapsible */}
                    {commonModulesCompat.length > 0 && (
                        <div style={{ marginBottom: '1.5rem' }}>
                            <button
                                onClick={() => setExpandedSection(expandedSection === 'common' ? '' : 'common')}
                                style={{
                                    width: '100%',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    padding: '0.75rem 1rem',
                                    background: 'var(--color-bg-secondary)',
                                    border: 'none',
                                    borderRadius: '0.5rem',
                                    cursor: 'pointer',
                                    fontWeight: 500
                                }}
                            >
                                <span>Common Modules (All Tracks)</span>
                                {expandedSection === 'common' ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                            </button>
                            {expandedSection === 'common' && (
                                <div style={{ padding: '1rem', background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)', borderTop: 'none', borderRadius: '0 0 0.5rem 0.5rem' }}>
                                    {commonModulesCompat.map((module, idx) => (
                                        <div key={module.module_id} style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            padding: '0.5rem 0.75rem',
                                            borderBottom: idx < commonModulesCompat.length - 1 ? '1px solid var(--color-bg-secondary)' : 'none',
                                            borderLeft: '3px solid var(--color-info)'
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                <span style={{ fontWeight: 500 }}>{module.module_code}</span>
                                                <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>{module.module_name}</span>
                                                <span style={{
                                                    fontSize: '0.65rem',
                                                    background: 'var(--color-info-light)',
                                                    color: 'var(--color-info-dark)',
                                                    padding: '0.1rem 0.4rem',
                                                    borderRadius: '4px',
                                                    fontWeight: 600
                                                }}>
                                                    COMMON
                                                </span>
                                            </div>
                                            <span style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.25rem',
                                                fontSize: '0.75rem',
                                                color: module.available ? 'var(--color-success)' : 'var(--color-danger)'
                                            }}>
                                                {module.available ? (
                                                    <><CheckCircle size={12} /> OK</>
                                                ) : (
                                                    <><AlertCircle size={12} /> {module.reason}</>
                                                )}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Admin Assignment Form */}
                    <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '1.5rem' }}>
                        <button
                            onClick={() => setShowAssignmentForm(!showAssignmentForm)}
                            className="btn btn-primary"
                            style={{ width: '100%', marginBottom: '1rem' }}
                        >
                            {showAssignmentForm ? 'Hide Assignment Form' : 'Assign Track & Modules Manually'}
                        </button>

                        {showAssignmentForm && (() => {
                            const primaryOptional = selectedTrack
                                ? [...(moduleSelections[selectedTrack]?.mandatory || []), ...(moduleSelections[selectedTrack]?.extra || [])].filter(Boolean)
                                : [];
                            const primaryCore = (coreSelections[selectedTrack] || []).filter(Boolean);
                            const primaryIds = isPartialEnrollment ? [...primaryCore, ...primaryOptional] : primaryOptional;
                            return (
                            <div style={{ background: 'var(--color-bg-tertiary)', padding: '1rem', borderRadius: '0.5rem' }}>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', marginBottom: '1rem' }}>
                                    <div style={{ flex: 1 }}>
                                        <label style={{ display: 'block', fontWeight: 500, marginBottom: '0.5rem' }}>
                                            Primary Track *
                                        </label>
                                        <select
                                            value={selectedTrack}
                                            onChange={(e) => {
                                                const newVal = e.target.value;
                                                const track = newVal ? availableTracks.find(t => t.track_id.toString() === newVal) : null;
                                                const template = track ? buildModuleTemplate(track) : { mandatory: [], extra: [] };
                                                let newPrimary = template;
                                                if (newVal) {
                                                    const selections = compatibility?.current_selections;
                                                    const mandatoryHist = (selections?.optional_module_prefs || []).filter(m => m.track_id === parseInt(newVal)).map(m => m.module_id);
                                                    const extraHist = (selections?.fallback_module_prefs || []).filter(m => m.track_id === parseInt(newVal)).map(m => m.module_id);
                                                    if (mandatoryHist.length > 0 || extraHist.length > 0) {
                                                        newPrimary = {
                                                            mandatory: template.mandatory.map((_, i) => mandatoryHist[i] ?? null),
                                                            extra: template.extra.map((_, i) => extraHist[i] ?? null),
                                                        };
                                                    }
                                                }
                                                setSelectedTrack(newVal);
                                                setModuleSelections(prev => {
                                                    const next = { ...prev };
                                                    if (newVal) next[newVal] = newPrimary;
                                                    else delete next[selectedTrack];
                                                    return next;
                                                });
                                                if (newVal && isPartialEnrollment) {
                                                    const track = availableTracks.find(t => t.track_id.toString() === newVal);
                                                    const core = (track?.modules || []).filter(m => m.module_type === 'CORE').map(m => m.module_id);
                                                    const prefill = (compatibility?.current_selections?.core_module_prefs || []).filter(m => m.track_id === parseInt(newVal)).map(m => m.module_id);
                                                    setCoreSelections(prev => ({ ...prev, [newVal]: prefill.length ? prefill : core }));
                                                }
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '0.5rem',
                                                border: '1px solid var(--color-border)',
                                                borderRadius: '0.375rem',
                                                fontSize: '0.875rem'
                                            }}
                                        >
                                            <option value="">Select a track...</option>
                                            {availableTracks.map(track => (
                                                <option key={track.track_id} value={track.track_id}>
                                                    {track.track_name} ({track.track_code})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Swap Button */}
                                    <div style={{ paddingTop: '1.75rem' }}>
                                        <button
                                            onClick={handleSwapTracks}
                                            disabled={!selectedTrack || !secondaryTrack}
                                            title="Swap Primary and Secondary Tracks"
                                            style={{
                                                padding: '0.5rem',
                                                border: '1px solid var(--color-border)',
                                                borderRadius: '0.375rem',
                                                background: 'var(--color-bg-primary)',
                                                cursor: (!selectedTrack || !secondaryTrack) ? 'not-allowed' : 'pointer',
                                                color: 'var(--color-text-primary)',
                                                height: '38px', // Match select height approximately
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center'
                                            }}
                                        >
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                <path d="M7 16V4M7 4L3 8M7 4L11 8M17 8v12M17 20l4-4M17 20l-4-4" />
                                            </svg>
                                        </button>
                                    </div>

                                    <div style={{ flex: 1 }}>
                                        <label style={{ display: 'block', fontWeight: 500, marginBottom: '0.5rem' }}>
                                            Secondary Track (Optional)
                                        </label>
                                        <select
                                            value={secondaryTrack}
                                            onChange={(e) => {
                                                const newVal = e.target.value;
                                                const oldVal = secondaryTrack;
                                                setSecondaryTrack(newVal);
                                                setModuleSelections(prev => {
                                                    const next = { ...prev };
                                                    if (oldVal) delete next[oldVal];
                                                    if (newVal) {
                                                        const track = availableTracks.find(t => t.track_id.toString() === newVal);
                                                        const template = buildModuleTemplate(track);
                                                        const selections = compatibility?.current_selections;
                                                        const mandatoryHist = (selections?.optional_module_prefs || []).filter(m => m.track_id === parseInt(newVal)).map(m => m.module_id);
                                                        const extraHist = (selections?.fallback_module_prefs || []).filter(m => m.track_id === parseInt(newVal)).map(m => m.module_id);
                                                        if (mandatoryHist.length > 0 || extraHist.length > 0) {
                                                            next[newVal] = {
                                                                mandatory: template.mandatory.map((_, i) => mandatoryHist[i] ?? null),
                                                                extra: template.extra.map((_, i) => extraHist[i] ?? null),
                                                            };
                                                        } else {
                                                            next[newVal] = template;
                                                        }
                                                    }
                                                    return next;
                                                });
                                                if (newVal && isPartialEnrollment) {
                                                    const track = availableTracks.find(t => t.track_id.toString() === newVal);
                                                    const core = (track?.modules || []).filter(m => m.module_type === 'CORE').map(m => m.module_id);
                                                    const prefill = (compatibility?.current_selections?.core_module_prefs || []).filter(m => m.track_id === parseInt(newVal)).map(m => m.module_id);
                                                    setCoreSelections(prev => ({ ...prev, [newVal]: prefill.length ? prefill : core }));
                                                }
                                            }}
                                            style={{
                                                width: '100%',
                                                padding: '0.5rem',
                                                border: '1px solid var(--color-border)',
                                                borderRadius: '0.375rem',
                                                fontSize: '0.875rem'
                                            }}
                                        >
                                            <option value="">None</option>
                                            {availableTracks
                                                .filter(t => t.track_id.toString() !== selectedTrack)
                                                .map(track => (
                                                    <option key={track.track_id} value={track.track_id}>
                                                        {track.track_name} ({track.track_code})
                                                    </option>
                                                ))}
                                        </select>
                                    </div>
                                </div>

                                {selectedTrack && (() => {
                                    // Get modules for selected tracks
                                    const primaryTrackData = availableTracks.find(t => t.track_id.toString() === selectedTrack);
                                    const secondaryTrackData = secondaryTrack ? availableTracks.find(t => t.track_id.toString() === secondaryTrack) : null;
                                    const commonModulesList = compatibility?.common_modules || [];

                                    const renderModuleSelectors = (trackData, trackLabel) => {
                                        if (!trackData) return null;
                                        const trackId = trackData.track_id;
                                        const selections = moduleSelections[trackId] || buildModuleTemplate(trackData);
                                        const available = (trackData.modules || []).filter(m => m.module_type === 'OPTIONAL' || m.module_type === 'REPLACEMENT_OPTIONAL');
                                        const coreModules = (trackData.modules || []).filter(m => m.module_type === 'CORE');

                                        // Show all optional modules in every dropdown so admin sees full status (optional/fallback/other)
                                        const allOptions = available;

                                        return (
                                            <div key={trackId} style={{ marginBottom: '1rem' }}>
                                                <div style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '0.5rem',
                                                    padding: '0.5rem',
                                                    background: 'var(--color-bg-tertiary)',
                                                    borderRadius: '0.25rem 0.25rem 0 0',
                                                    border: '1px solid var(--color-border)',
                                                    borderBottom: 'none'
                                                }}>
                                                    <span style={{
                                                        width: '10px',
                                                        height: '10px',
                                                        borderRadius: '50%',
                                                        background: trackData.color_hex || 'var(--color-text-secondary)'
                                                    }} />
                                                    <span style={{ fontWeight: 600 }}>{trackData.track_name}</span>
                                                    <span style={{
                                                        fontSize: '0.65rem',
                                                        background: trackLabel === 'Primary' ? 'var(--color-info-light)' : 'var(--color-success-light)',
                                                        color: trackLabel === 'Primary' ? 'var(--color-info-dark)' : 'var(--color-success-dark)',
                                                        padding: '0.15rem 0.4rem',
                                                        borderRadius: '4px',
                                                        marginLeft: 'auto'
                                                    }}>{trackLabel}</span>
                                                </div>
                                                <div style={{
                                                    border: '1px solid var(--color-border)',
                                                    borderRadius: '0 0 0.25rem 0.25rem',
                                                    padding: '0.75rem',
                                                    background: 'var(--color-bg-primary)'
                                                }}>
                                                    {coreModules.length > 0 && (
                                                        <div style={{ marginBottom: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--color-border)' }}>
                                                            <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.875rem', fontWeight: 600 }}>
                                                                Core Modules {isPartialEnrollment ? '(pick which to include)' : '(pre-ticked, included with track)'}
                                                            </h4>
                                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                                                {coreModules.map((m) => {
                                                                    const tid = String(trackId);
                                                                    const selected = (coreSelections[tid] || []).includes(m.module_id);
                                                                    return isPartialEnrollment ? (
                                                                        <label
                                                                            key={m.module_id}
                                                                            style={{
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                                gap: '0.35rem',
                                                                                padding: '0.25rem 0.5rem',
                                                                                background: selected ? 'var(--color-accent-bg)' : 'var(--color-bg-secondary)',
                                                                                color: selected ? 'var(--color-accent-dark)' : 'var(--color-text-secondary)',
                                                                                borderRadius: '0.25rem',
                                                                                fontSize: '0.8rem',
                                                                                border: `1px solid ${selected ? 'var(--color-accent)' : 'var(--color-border)'}`,
                                                                                cursor: 'pointer'
                                                                            }}
                                                                        >
                                                                            <input
                                                                                type="checkbox"
                                                                                checked={selected}
                                                                                onChange={(e) => updateCoreSelection(trackId, m.module_id, e.target.checked)}
                                                                                style={{ margin: 0 }}
                                                                            />
                                                                            {m.module_name}
                                                                        </label>
                                                                    ) : (
                                                                        <span
                                                                            key={m.module_id}
                                                                            style={{
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                                gap: '0.35rem',
                                                                                padding: '0.25rem 0.5rem',
                                                                                background: 'var(--color-accent-bg)',
                                                                                color: 'var(--color-accent-dark)',
                                                                                borderRadius: '0.25rem',
                                                                                fontSize: '0.8rem',
                                                                                border: '1px solid var(--color-accent)'
                                                                            }}
                                                                        >
                                                                            ✓ {m.module_name}
                                                                        </span>
                                                                    );
                                                                })}
                                                            </div>
                                                        </div>
                                                    )}
                                                    <div style={{ marginBottom: selections.extra?.length ? '0.75rem' : 0 }}>
                                                        <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.875rem', fontWeight: 600 }}>
                                                            Required Modules ({selections.mandatory?.filter(Boolean).length || 0}/{selections.mandatory?.length || 0})
                                                        </h4>
                                                        {(!selections.mandatory || selections.mandatory.length === 0) && (
                                                            <p style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', margin: 0 }}>No optional modules required.</p>
                                                        )}
                                                        {(selections.mandatory || []).map((value, index) => (
                                                            <select
                                                                key={`mandatory-${trackId}-${index}`}
                                                                value={value || ''}
                                                                onChange={(e) => updateModuleSelection(trackId, 'mandatory', index, e.target.value || null)}
                                                                style={{
                                                                    width: '100%',
                                                                    padding: '0.5rem',
                                                                    marginBottom: '0.5rem',
                                                                    border: '1px solid var(--color-border)',
                                                                    borderRadius: '0.375rem',
                                                                    fontSize: '0.875rem'
                                                                }}
                                                            >
                                                                <option value="">Select module</option>
                                                                {allOptions.map((module) => (
                                                                    <option key={module.module_id} value={module.module_id}>
                                                                        {module.module_name} ({getModuleStatusLabel(module.module_id, selections)})
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        ))}
                                                    </div>
                                                    {selections.extra?.length > 0 && (
                                                        <div>
                                                            <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.875rem', fontWeight: 600 }}>
                                                                Fallback Modules ({selections.extra.filter(Boolean).length}/{selections.extra.length})
                                                            </h4>
                                                            {selections.extra.map((value, index) => (
                                                                <select
                                                                    key={`extra-${trackId}-${index}`}
                                                                    value={value || ''}
                                                                    onChange={(e) => updateModuleSelection(trackId, 'extra', index, e.target.value || null)}
                                                                    style={{
                                                                        width: '100%',
                                                                        padding: '0.5rem',
                                                                        marginBottom: '0.5rem',
                                                                        border: '1px solid var(--color-border)',
                                                                        borderRadius: '0.375rem',
                                                                        fontSize: '0.875rem'
                                                                    }}
                                                                >
                                                                    <option value="">Select module</option>
                                                                    {allOptions.map((module) => (
                                                                        <option key={module.module_id} value={module.module_id}>
                                                                            {module.module_name} ({getModuleStatusLabel(module.module_id, selections)})
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    };

                                    return (
                                        <div style={{ marginBottom: '1rem' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                                <label style={{ fontWeight: 500 }}>
                                                    Modules to Assign ({primaryIds.length} selected) *
                                                </label>
                                            </div>
                                            {commonModulesList.length > 0 && (
                                                <div style={{ marginBottom: '1rem', padding: '0.75rem', background: 'var(--color-bg-secondary)', borderRadius: '0.375rem', border: '1px solid var(--color-border)' }}>
                                                    <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.875rem', fontWeight: 600 }}>
                                                        Common Modules {isPartialEnrollment ? '(pick which to include)' : '(pre-picked, part of curriculum)'}
                                                    </h4>
                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                                        {commonModulesList.map((m) => {
                                                            const selected = commonSelections.includes(m.module_id);
                                                            return isPartialEnrollment ? (
                                                                <label
                                                                    key={m.module_id}
                                                                    style={{
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        gap: '0.35rem',
                                                                        padding: '0.25rem 0.5rem',
                                                                        background: selected ? 'var(--color-accent-bg)' : 'var(--color-bg-primary)',
                                                                        color: selected ? 'var(--color-accent-dark)' : 'var(--color-text-secondary)',
                                                                        borderRadius: '0.25rem',
                                                                        fontSize: '0.8rem',
                                                                        border: `1px solid ${selected ? 'var(--color-accent)' : 'var(--color-border)'}`,
                                                                        cursor: 'pointer'
                                                                    }}
                                                                >
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={selected}
                                                                        onChange={(e) => updateCommonSelection(m.module_id, e.target.checked)}
                                                                        style={{ margin: 0 }}
                                                                    />
                                                                    {m.module_name}
                                                                </label>
                                                            ) : (
                                                                <span
                                                                    key={m.module_id}
                                                                    style={{
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        gap: '0.35rem',
                                                                        padding: '0.25rem 0.5rem',
                                                                        background: 'var(--color-accent-bg)',
                                                                        color: 'var(--color-accent-dark)',
                                                                        borderRadius: '0.25rem',
                                                                        fontSize: '0.8rem',
                                                                        border: '1px solid var(--color-accent)'
                                                                    }}
                                                                >
                                                                    ✓ {m.module_name}
                                                                </span>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                            {renderModuleSelectors(primaryTrackData, 'Primary')}
                                            {secondaryTrackData && renderModuleSelectors(secondaryTrackData, 'Secondary')}
                                            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>
                                                Showing modules for selected track(s) in current year curriculum. In dropdowns: <strong>1st/2nd optional</strong> = picked order; <strong>1st/2nd fallback</strong> = backup order; <strong>other</strong> = not selected.
                                            </div>
                                        </div>
                                    );
                                })()}

                                <div style={{ marginBottom: '1rem' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={isPartialEnrollment}
                                            onChange={(e) => {
                                                const checked = e.target.checked;
                                                setIsPartialEnrollment(checked);
                                                if (checked && Object.keys(coreSelections).length === 0 && availableTracks?.length) {
                                                    const next = {};
                                                    [selectedTrack, secondaryTrack].filter(Boolean).forEach(tid => {
                                                        const track = availableTracks.find(t => t.track_id.toString() === tid);
                                                        const core = (track?.modules || []).filter(m => m.module_type === 'CORE').map(m => m.module_id);
                                                        if (core.length) next[tid] = core;
                                                    });
                                                    setCoreSelections(next);
                                                }
                                                if (checked && commonSelections.length === 0 && (compatibility?.common_modules || []).length > 0) {
                                                    setCommonSelections((compatibility.common_modules || []).map(m => m.module_id));
                                                }
                                            }}
                                        />
                                        <span style={{ fontWeight: 500 }}>Partial Enrollment</span>
                                        <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.75rem' }}>
                                            (Student only needs to complete specific modules)
                                        </span>
                                    </label>
                                </div>

                                <div style={{ marginBottom: '1rem' }}>
                                    <label style={{ display: 'block', fontWeight: 500, marginBottom: '0.5rem' }}>
                                        Admin Notes (Optional)
                                    </label>
                                    <textarea
                                        value={adminNotes}
                                        onChange={(e) => setAdminNotes(e.target.value)}
                                        placeholder="E.g., Retaking failed modules from previous year..."
                                        style={{
                                            width: '100%',
                                            padding: '0.5rem',
                                            border: '1px solid var(--color-border)',
                                            borderRadius: '0.375rem',
                                            fontSize: '0.875rem',
                                            minHeight: '80px',
                                            resize: 'vertical'
                                        }}
                                    />
                                </div>

                                <button
                                    onClick={handleSubmit}
                                    className="btn btn-primary"
                                    disabled={!selectedTrack || primaryIds.length === 0 || overrideMutation.isPending}
                                    style={{ width: '100%' }}
                                >
                                    {overrideMutation.isPending ? 'Assigning...' : 'Assign Selections & Restore Student'}
                                </button>
                            </div>
                            );
                        })()}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ReturningStudentModal;
