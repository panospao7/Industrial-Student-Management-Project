import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Lock, Unlock, AlertCircle, Save, Globe, Calculator, Upload, CheckCircle, Trash2, X, RotateCcw, RefreshCw } from 'lucide-react';
import { formConfigurationAPI, studentsAPI, analyticsAPI } from '../../services/api';
import QuickNoteButton from './QuickNoteButton';
import { FormConfigurationTabSkeleton } from './Skeleton';

const FormConfigurationTab = () => {
    const queryClient = useQueryClient();
    const [localConfigs, setLocalConfigs] = useState({});
    const [changedTracks, setChangedTracks] = useState({});
    const [localMinRequired, setLocalMinRequired] = useState({}); // trackId -> min_required
    const [showPublishModal, setShowPublishModal] = useState(false);
    const [showDiscardConfirm, setShowDiscardConfirm] = useState(null); // trackId or null
    const [showOpenWarning, setShowOpenWarning] = useState(false);
    const [openValidation, setOpenValidation] = useState(null); // validation result
    const [publishWarnings, setPublishWarnings] = useState([]); // warnings from publish response
    const [showResetModal, setShowResetModal] = useState(false);
    const [resetScope, setResetScope] = useState('all'); // 'all' or 'track'
    const [resetTrackId, setResetTrackId] = useState(null);
    const [resetMode, setResetMode] = useState('draft'); // 'draft' | 'delete'
    const [notifyOnToggle, setNotifyOnToggle] = useState(false); // Email notification on form toggle
    const [notifyOnReset, setNotifyOnReset] = useState(false); // Email notification on reset
    const [enrollmentDates, setEnrollmentDates] = useState({ start_date: '', deadline: '' });

    // Fetch Full Enrollment Status (poll every 10s when tab open - scheduler runs every minute when closed)
    const { data: enrollmentData } = useQuery({
        queryKey: ['enrollmentStatus'],
        queryFn: async () => {
            const response = await analyticsAPI.getEnrollmentStatus();
            return response.data;
        },
        refetchInterval: 10000,
    });

    // Sync local dates and notify preference when enrollmentData loads (datetime-local expects YYYY-MM-DDTHH:mm)
    useEffect(() => {
        if (enrollmentData) {
            const toDatetimeLocal = (v) => {
                if (!v) return '';
                const s = String(v).substring(0, 16);
                return s.includes('T') ? s : s.replace(' ', 'T');
            };
            setEnrollmentDates({
                start_date: toDatetimeLocal(enrollmentData.start_date),
                deadline: toDatetimeLocal(enrollmentData.deadline)
            });
            if (typeof enrollmentData.notify_on_auto_open === 'boolean') {
                setNotifyOnToggle(enrollmentData.notify_on_auto_open);
            }
        }
    }, [enrollmentData]);

    const isFormOpen = enrollmentData?.status === 'open';

    // Fetch Common Modules
    const { data: commonModules, isLoading: commonLoading } = useQuery({
        queryKey: ['commonModules'],
        queryFn: async () => {
            const response = await formConfigurationAPI.getCommonModules();
            return response.data || [];
        }
    });

    // Fetch All Tracks with Modules
    const { data: tracks, isLoading: tracksLoading } = useQuery({
        queryKey: ['tracks', 'full_config'],
        queryFn: async () => {
            const response = await formConfigurationAPI.getAllTracks();
            return response.data || [];
        }
    });

    // Initialize localConfigs when tracks load
    // Preserve local changes for tracks that have unsaved modifications
    useEffect(() => {
        if (tracks) {
            setLocalConfigs(prevConfigs => {
                const configs = {};
                tracks.forEach(track => {
                    // If this track has unsaved local changes, preserve them
                    if (changedTracks[track.track_id] && prevConfigs[track.track_id]) {
                        configs[track.track_id] = prevConfigs[track.track_id];
                        return;
                    }

                    const baseModules = [
                        ...(track.core_modules || []).map(m => ({ ...m, isCore: true })),
                        ...(track.optional_modules || []).map(m => ({ ...m, isCore: false }))
                    ];

                    let finalModules = baseModules;
                    if (track.has_draft && track.draft_configuration) {
                        const draftMap = new Map(track.draft_configuration.map(m => [m.module_id, m]));
                        finalModules = baseModules.map(m => {
                            const draft = draftMap.get(m.module_id);
                            if (draft) {
                                return {
                                    ...m,
                                    pivot: {
                                        ...m.pivot,
                                        semester: draft.semester,
                                        is_selectable: draft.is_selectable
                                    }
                                };
                            }
                            return m;
                        });
                    }

                    finalModules.sort((a, b) => {
                        if (a.isCore !== b.isCore) return a.isCore ? -1 : 1;
                        return a.module_name.localeCompare(b.module_name);
                    });

                    configs[track.track_id] = finalModules.map(m => ({
                        module_id: m.module_id,
                        module_name: m.module_name,
                        module_code: m.module_code,
                        credits: m.credits || 15,
                        isCore: m.isCore,
                        pivot: {
                            ...m.pivot,
                            is_selectable: m.isCore ? true : m.pivot?.is_selectable
                        }
                    }));
                });
                return configs;
            });
            // Don't reset changedTracks here - it's reset in the mutation onSuccess for the specific track
        }
    }, [tracks, changedTracks]);

    // Initialize localMinRequired from tracks data
    useEffect(() => {
        if (tracks) {
            const initialMinRequired = {};
            tracks.forEach(track => {
                const rules = track.selection_rules || [];
                const totalMinRequired = rules.reduce((sum, r) => sum + (r.min_required || 0), 0);
                initialMinRequired[track.track_id] = totalMinRequired;
            });
            setLocalMinRequired(initialMinRequired);
        }
    }, [tracks]);

    // Mutations
    // Mutation for updating enrollment status and dates
    const updateEnrollmentMutation = useMutation({
        mutationFn: async ({ status, start_date, deadline, notify }) => {
            return await analyticsAPI.updateEnrollmentStatus(status, deadline, start_date, notify);
        },
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['enrollmentStatus'] });
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['statistics'] });
            queryClient.invalidateQueries({ queryKey: ['students'] });
            alert(data?.message ?? 'Settings saved successfully.');
        },
        onError: (err) => {
            console.error('Failed to update enrollment:', err);
            alert('Failed to save settings: ' + (err.message || 'Unknown error'));
        }
    });

    // Legacy toggle mutation (updated to use the new unified endpoint)
    const toggleStatusMutation = useMutation({
        mutationFn: async ({ newStatus, notify }) => {
            return await analyticsAPI.updateEnrollmentStatus(newStatus, enrollmentDates.deadline, enrollmentDates.start_date, notify);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['enrollmentStatus'] });
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['statistics'] });
            setNotifyOnToggle(false);
        }
    });

    // Mutation for sending deadline reminders
    const sendReminderMutation = useMutation({
        mutationFn: async () => {
            return await analyticsAPI.sendDeadlineReminders();
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
        },
        onError: (err) => {
            console.error(err.message || 'Failed to send reminders');
        }
    });

    const saveDraftMutation = useMutation({
        mutationFn: async ({ trackId, modules, minRequired }) => {
            const modulesPayload = modules.map(m => ({
                module_id: m.module_id,
                semester: m.pivot.semester,
                is_selectable: m.pivot.is_selectable
            }));
            return await formConfigurationAPI.updateTrackDraft(trackId, modulesPayload, minRequired);
        },
        onSuccess: (data, variables) => {
            setChangedTracks(prev => ({ ...prev, [variables.trackId]: false }));
            queryClient.invalidateQueries({ queryKey: ['tracks', 'full_config'] });
            queryClient.invalidateQueries({ queryKey: ['tracks'] });
            queryClient.invalidateQueries({ queryKey: ['modules', 'all'] });
            queryClient.invalidateQueries({ queryKey: ['curriculumPlan'] });
        },
        onError: (err) => alert('Failed to save draft: ' + err.message)
    });

    const updateCommonMutation = useMutation({
        mutationFn: async ({ moduleId, semester, is_active }) => {
            return await formConfigurationAPI.updateCommonModule(moduleId, { semester, is_active });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['commonModules'] });
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['statistics'] });
        }
    });

    const publishTrackMutation = useMutation({
        mutationFn: async (trackId) => formConfigurationAPI.publishTrack(trackId),
        onSuccess: (response) => {
            if (response.warnings && response.warnings.length > 0) {
                setPublishWarnings(response.warnings);
            }
            queryClient.invalidateQueries({ queryKey: ['tracks', 'full_config'] });
            queryClient.invalidateQueries({ queryKey: ['tracks'] });
            queryClient.invalidateQueries({ queryKey: ['modules', 'all'] });
            queryClient.invalidateQueries({ queryKey: ['curriculumPlan'] });
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['statistics'] });
            queryClient.invalidateQueries({ queryKey: ['enrollmentStatus'] });
            queryClient.invalidateQueries({ queryKey: ['students'] });
        }
    });

    const discardDraftMutation = useMutation({
        mutationFn: async (trackId) => formConfigurationAPI.discardDraft(trackId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['tracks', 'full_config'] });
            queryClient.invalidateQueries({ queryKey: ['modules', 'all'] });
            setShowDiscardConfirm(null);
        },
        onError: (err) => alert('Failed to discard draft: ' + err.message)
    });

    const resetSubmissionsMutation = useMutation({
        mutationFn: async ({ scope, trackId, notify, mode }) => studentsAPI.resetSubmissions(scope, trackId, notify, mode),
        onSuccess: (data) => {
            setShowResetModal(false);
            setNotifyOnReset(false);
            setResetMode('draft');
            queryClient.invalidateQueries({ queryKey: ['students'] });
            queryClient.invalidateQueries({ queryKey: ['statistics'] });
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['enrollmentStatus'] });
            queryClient.invalidateQueries({ queryKey: ['activity-logs'] });
            const emailMsg = data.emails_sent > 0 ? ` (${data.emails_sent} emails sent)` : '';
            alert(data.message || `Reset ${data.affected_count} student submissions to draft.${emailMsg}`);
        },
        onError: (err) => alert('Failed to reset submissions: ' + err.message)
    });

    // Handlers
    const handleSemesterChange = (trackId, moduleId, semester) => {
        setLocalConfigs(prev => ({
            ...prev,
            [trackId]: prev[trackId].map(m =>
                m.module_id === moduleId ? { ...m, pivot: { ...m.pivot, semester } } : m
            )
        }));
        setChangedTracks(prev => ({ ...prev, [trackId]: true }));
    };

    const handleSelectableChange = (trackId, moduleId, isSelectable) => {
        setLocalConfigs(prev => ({
            ...prev,
            [trackId]: prev[trackId].map(m =>
                m.module_id === moduleId ? { ...m, pivot: { ...m.pivot, is_selectable: isSelectable } } : m
            )
        }));
        setChangedTracks(prev => ({ ...prev, [trackId]: true }));
    };

    // Credit Calculation
    const calculateCredits = (trackId) => {
        const modules = localConfigs[trackId] || [];
        const track = tracks?.find(t => t.track_id === trackId);
        if (!track) return { total: 0, core: 0, common: 0, optional: 0 };

        const coreCredits = modules.filter(m => m.isCore).reduce((sum, m) => sum + (m.credits || 15), 0);
        const commonTotal = (commonModules || [])
            .filter(m => m.is_active)
            .reduce((sum, m) => sum + (m.credits || 15), 0);

        const optionalModules = modules.filter(m => !m.isCore);
        const rules = track.selection_rules || [];
        const minModules = rules.reduce((sum, r) => sum + r.min_required, 0);
        // Sum actual credits of the first minModules optionals (mandatory slots only)
        const optionalCredits = optionalModules
            .slice(0, minModules)
            .reduce((sum, m) => sum + (m.credits || 15), 0);

        return {
            total: coreCredits + commonTotal + optionalCredits,
            core: coreCredits,
            common: commonTotal,
            optional: optionalCredits
        };
    };

    const unpublishedTracks = tracks?.filter(t => t.has_draft) || [];
    const hasUnpublished = unpublishedTracks.length > 0;

    // Handler to open form with validation
    const handleOpenForm = async () => {
        try {
            const validation = await formConfigurationAPI.validateForOpen();
            setOpenValidation(validation);

            if (!validation.can_open) {
                // Show error - cannot open
                setShowOpenWarning(true);
            } else if (validation.warnings && validation.warnings.length > 0) {
                // Show warning about unpublished drafts
                setShowOpenWarning(true);
            } else {
                // All good, open directly
                toggleStatusMutation.mutate({ newStatus: 'open', notify: notifyOnToggle });
            }
        } catch (error) {
            console.error(error);
            alert('Failed to validate: ' + error.message);
        }
    };

    const handlePublishAll = async () => {
        try {
            for (const track of unpublishedTracks) {
                await publishTrackMutation.mutateAsync(track.track_id);
            }
            setShowPublishModal(false);
            setPublishWarnings([]); // Clear warnings
            alert('All changes published successfully!');
        } catch (error) {
            console.error(error);
            alert('Error while publishing');
        }
    };

    if (tracksLoading || commonLoading) {
        return <FormConfigurationTabSkeleton />;
    }

    return (
        <>
            <div className="tab-content">
                <div className="tab-header">
                    <h2>Form Configuration</h2>
                    {hasUnpublished && (
                        <button className="add-button" onClick={() => setShowPublishModal(true)}>
                            <Upload size={16} />
                            Review & Publish ({unpublishedTracks.length})
                        </button>
                    )}
                </div>

                {/* Deadline & Availability Section */}
                <div style={{
                    background: 'var(--color-bg-primary)',
                    borderRadius: '8px',
                    padding: '1.5rem',
                    marginBottom: '1.5rem',
                    border: '1px solid var(--color-border)',
                    boxShadow: 'var(--shadow-sm)'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
                        {isFormOpen ? <Unlock size={20} style={{ color: 'var(--color-success)' }} /> : <Lock size={20} style={{ color: 'var(--color-danger)' }} />}
                        <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}>
                            Deadline & Availability
                        </h3>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem', alignItems: 'flex-end' }}>
                        {/* Manual Status Toggle */}
                        <div>
                            <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: 'var(--color-text-secondary)', marginBottom: '0.5rem' }}>
                                Form Status (Manual Override)
                            </label>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                <button
                                    role="switch"
                                    data-testid="status-toggle"
                                    aria-checked={isFormOpen}
                                    onClick={() => {
                                        const newStatus = isFormOpen ? 'closed' : 'open';
                                        if (newStatus === 'open') {
                                            handleOpenForm();
                                        } else {
                                            toggleStatusMutation.mutate({ newStatus: 'closed', notify: notifyOnToggle });
                                        }
                                    }}
                                    className={`toggle-switch ${isFormOpen ? 'active' : ''}`}
                                    style={{
                                        position: 'relative',
                                        width: '48px',
                                        height: '24px',
                                        backgroundColor: isFormOpen ? 'var(--color-success)' : 'var(--color-text-muted)',
                                        borderRadius: '12px',
                                        border: 'none',
                                        cursor: 'pointer',
                                        padding: 0,
                                        transition: 'background-color 0.2s'
                                    }}
                                >
                                    <span style={{
                                        position: 'absolute',
                                        top: '2px',
                                        left: isFormOpen ? '26px' : '2px',
                                        width: '20px',
                                        height: '20px',
                                        backgroundColor: 'var(--color-bg-primary)',
                                        borderRadius: '50%',
                                        transition: 'left 0.2s'
                                    }} />
                                </button>
                                <span style={{ fontWeight: 600, color: isFormOpen ? 'var(--color-success)' : 'var(--color-text-muted)' }}>
                                    {isFormOpen ? 'Open' : 'Closed'}
                                </span>
                            </div>
                        </div>

                        {/* Opening Date */}
                        <div>
                            <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: 'var(--color-text-secondary)', marginBottom: '0.5rem' }}>
                                Form Opens (Auto-Open)
                            </label>
                            <input
                                type="datetime-local"
                                data-testid="enrollment-start-date"
                                value={enrollmentDates.start_date ? enrollmentDates.start_date.substring(0, 16) : ''}
                                onChange={(e) => setEnrollmentDates(prev => ({ ...prev, start_date: e.target.value }))}
                                style={{
                                    width: '100%',
                                    padding: '0.625rem',
                                    borderRadius: '6px',
                                    border: '1px solid var(--color-border)',
                                    fontSize: '0.875rem'
                                }}
                            />
                        </div>

                        {/* Deadline Date */}
                        <div>
                            <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: 'var(--color-text-secondary)', marginBottom: '0.5rem' }}>
                                Form Closes (Deadline)
                            </label>
                            <input
                                type="datetime-local"
                                data-testid="enrollment-deadline"
                                value={enrollmentDates.deadline ? enrollmentDates.deadline.substring(0, 16) : ''}
                                onChange={(e) => setEnrollmentDates(prev => ({ ...prev, deadline: e.target.value }))}
                                style={{
                                    width: '100%',
                                    padding: '0.625rem',
                                    borderRadius: '6px',
                                    border: '1px solid var(--color-border)',
                                    fontSize: '0.875rem'
                                }}
                            />
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem', gap: '1rem', alignItems: 'center' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--color-text-darker)', cursor: 'pointer' }} title="Sends form_opened/form_closed email when you change status or when form auto-opens/auto-closes">
                            <input
                                type="checkbox"
                                checked={notifyOnToggle}
                                onChange={(e) => setNotifyOnToggle(e.target.checked)}
                                style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                            />
                            Notify students (manual and auto)
                        </label>
                        <button
                            onClick={() => updateEnrollmentMutation.mutate({
                                status: isFormOpen ? 'open' : 'closed',
                                start_date: enrollmentDates.start_date,
                                deadline: enrollmentDates.deadline,
                                notify: notifyOnToggle
                            })}
                            data-testid="save-settings"
                            className="btn-primary"
                            disabled={updateEnrollmentMutation.isPending}
                        >
                            <Save size={16} />
                            Save Settings
                        </button>
                    </div>

                    {enrollmentDates.deadline && (
                        <div style={{
                            marginTop: '1.5rem',
                            padding: '1rem',
                            backgroundColor: 'var(--color-info-light)',
                            borderRadius: '8px',
                            border: '1px solid var(--color-info)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                        }}>
                            <div>
                                <h4 style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-info)' }}>
                                    Deadline Reminders
                                </h4>
                                <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                                    {Math.ceil((new Date(enrollmentDates.deadline) - new Date()) / (1000 * 60 * 60 * 24)) <= 3 && Math.ceil((new Date(enrollmentDates.deadline) - new Date()) / (1000 * 60 * 60 * 24)) > 0 ? (
                                        <span style={{ color: 'var(--color-warning)', fontWeight: 600 }}>
                                            ⚠️ Deadline is in less than 3 days. Recommend sending reminders.
                                        </span>
                                    ) : (
                                        "Send an email reminder to all students who haven't submitted their preferences yet."
                                    )}
                                </p>
                            </div>
                            <button
                                onClick={() => sendReminderMutation.mutate()}
                                className="btn-secondary"
                                disabled={sendReminderMutation.isPending || !isFormOpen}
                                style={{
                                    padding: '0.5rem 1rem',
                                    fontSize: '0.8rem',
                                    backgroundColor: 'var(--color-bg-primary)',
                                    border: '1px solid var(--color-info)',
                                    color: 'var(--color-info)'
                                }}
                            >
                                {sendReminderMutation.isPending ? 'Sending...' : 'Send Reminder Now'}
                            </button>
                        </div>
                    )}
                </div>

                {/* Submission Management Section */}
                <div style={{
                    background: 'var(--color-bg-primary)',
                    borderRadius: '8px',
                    padding: '1.5rem',
                    marginBottom: '1.5rem',
                    border: '1px solid var(--color-border)',
                    boxShadow: 'var(--shadow-sm)'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                        <RotateCcw size={20} style={{ color: 'var(--color-warning)' }} />
                        <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}>
                            Submission Management
                        </h3>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
                            Reset student submissions to draft status. Students will need to re-submit their preferences.
                        </p>
                        <button
                            onClick={() => setShowResetModal(true)}
                            className="btn-danger"
                        >
                            Reset Submissions
                        </button>
                    </div>
                </div>

                {/* Common Modules Section */}
                <div className="form-config-modules-section" style={{
                    background: 'var(--color-bg-primary)',
                    borderRadius: '8px',
                    padding: '1.5rem',
                    marginBottom: '1.5rem',
                    border: '1px solid var(--color-border)',
                    boxShadow: 'var(--shadow-sm)'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                        <Globe size={20} style={{ color: 'var(--color-accent)' }} />
                        <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}>
                            Common Modules (Global)
                        </h3>
                        <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', marginLeft: 'auto' }}>
                            {commonModules?.length || 0} modules
                        </span>
                    </div>
                    <p style={{ margin: '0 0 1rem 0', color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
                        These modules are assigned to ALL students regardless of their track selection.
                    </p>

                    {commonModules && commonModules.length > 0 ? (
                        <div className="table-responsive">
                        <div className="data-table">
                            <table className="form-config-modules-table">
                                <thead>
                                    <tr>
                                        <th>Module</th>
                                        <th>Credits</th>
                                        <th className="th-semester">Semester</th>
                                        <th style={{ textAlign: 'center' }}>Active</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {commonModules.map(module => (
                                        <tr key={module.module_id}>
                                            <td>
                                                <div style={{ fontWeight: 500 }}>{module.module_name}</div>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>{module.module_code}</div>
                                            </td>
                                            <td>{module.credits}</td>
                                            <td>
                                                <select
                                                    value={module.semester || ''}
                                                    onChange={(e) => updateCommonMutation.mutate({
                                                        moduleId: module.module_id,
                                                        semester: e.target.value,
                                                        is_active: module.is_active
                                                    })}
                                                    className="form-select"
                                                >
                                                    <option value="SEMESTER_1">Semester 1</option>
                                                    <option value="SEMESTER_2">Semester 2</option>
                                                    <option value="FULL_YEAR">Year Long</option>
                                                </select>
                                            </td>
                                            <td style={{ textAlign: 'center' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={!!module.is_active}
                                                    onChange={(e) => updateCommonMutation.mutate({
                                                        moduleId: module.module_id,
                                                        semester: module.semester,
                                                        is_active: e.target.checked
                                                    })}
                                                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        </div>
                    ) : (
                        <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--color-text-secondary)', background: 'var(--color-bg-secondary)', borderRadius: '6px' }}>
                            No common modules configured.
                        </div>
                    )}
                </div>

                {/* Tracks Section */}
                <div style={{
                    background: 'var(--color-bg-primary)',
                    borderRadius: '8px',
                    padding: '1.5rem',
                    border: '1px solid var(--color-border)',
                    boxShadow: 'var(--shadow-sm)'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                        <Calculator size={20} style={{ color: 'var(--color-info)' }} />
                        <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}>
                            Track Configurations
                        </h3>
                        <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', marginLeft: 'auto' }}>
                            {tracks?.length || 0} tracks
                        </span>
                    </div>

                    {tracks?.map(track => {
                        const trackId = track.track_id;
                        const modules = localConfigs[trackId] || [];
                        const hasLocalChanges = changedTracks[trackId];
                        const hasDraft = track.has_draft;
                        const credits = calculateCredits(trackId);

                        return (
                            <div key={trackId} style={{
                                border: '1px solid var(--color-border)',
                                borderRadius: '8px',
                                marginBottom: '1rem',
                                borderLeft: hasDraft ? '4px solid var(--color-warning)' : '1px solid var(--color-border)'
                            }}>
                                {/* Track Header */}
                                <div style={{
                                    padding: '1rem 1.5rem',
                                    background: 'var(--color-bg-secondary)',
                                    borderBottom: '1px solid var(--color-border)',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center'
                                }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                            <div style={{
                                                width: '12px',
                                                height: '12px',
                                                borderRadius: '50%',
                                                backgroundColor: track.color_hex || 'var(--color-info)'
                                            }} />
                                            <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>
                                                {track.track_name}
                                            </h4>
                                            {hasDraft ? (
                                                <span className="status-badge warning">Unpublished Draft</span>
                                            ) : modules.length > 0 ? (
                                                <span className="status-badge success">Published</span>
                                            ) : (
                                                <span className="status-badge" style={{ background: 'var(--color-border)', color: 'var(--color-text-secondary)' }}>Not Configured</span>
                                            )}
                                        </div>
                                        <div style={{ marginTop: '0.5rem', fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                                            Total Credits: <strong>{credits.total}</strong>
                                            <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem' }}>
                                                (Core: {credits.core} + Common: {credits.common} + Optional: {credits.optional})
                                            </span>
                                        </div>
                                        {modules.filter(m => !m.isCore).length > 0 && (
                                            <div style={{ marginTop: '0.5rem', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                <span style={{ color: 'var(--color-text-secondary)' }}>Mandatory modules:</span>
                                                <select
                                                    value={localMinRequired[trackId] ?? 0}
                                                    onChange={(e) => {
                                                        const newValue = parseInt(e.target.value);
                                                        setLocalMinRequired(prev => ({ ...prev, [trackId]: newValue }));
                                                        setChangedTracks(prev => ({ ...prev, [trackId]: true }));
                                                    }}
                                                    style={{
                                                        padding: '0.25rem 0.5rem',
                                                        borderRadius: '4px',
                                                        border: '1px solid var(--color-border)',
                                                        fontSize: '0.875rem',
                                                        backgroundColor: 'var(--color-bg-primary)'
                                                    }}
                                                >
                                                    {[...Array(Math.min(modules.filter(m => !m.isCore).length, 10) + 1)].map((_, i) => (
                                                        <option key={i} value={i}>{i}</option>
                                                    ))}
                                                </select>
                                                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                                                    of {modules.filter(m => !m.isCore).length} optional
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                        {hasDraft && (
                                            <button
                                                onClick={() => setShowDiscardConfirm(trackId)}
                                                className="btn-secondary"
                                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                                                title="Discard draft and revert to published configuration"
                                            >
                                                <Trash2 size={16} />
                                                Discard
                                            </button>
                                        )}
                                        <button
                                            onClick={() => saveDraftMutation.mutate({ trackId, modules, minRequired: localMinRequired[trackId] })}
                                            disabled={!hasLocalChanges || saveDraftMutation.isPending}
                                            className={hasLocalChanges ? 'btn-primary' : 'btn-secondary'}
                                            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                                        >
                                            <Save size={16} />
                                            {saveDraftMutation.isPending ? 'Saving...' : (hasDraft ? 'Update Draft' : 'Save Draft')}
                                        </button>
                                    </div>
                                </div>

                                {/* Track Modules Table */}
                                <div style={{ padding: '1rem 1.5rem' }} className="form-config-table-wrapper">
                                    <div className="table-responsive">
                                    <div className="data-table">
                                        <table className="form-config-modules-table">
                                            <thead>
                                                <tr>
                                                    <th>Module</th>
                                                    <th>Type</th>
                                                    <th>Credits</th>
                                                    <th className="th-semester">Semester</th>
                                                    <th style={{ textAlign: 'center' }}>Available</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {modules.map(module => (
                                                    <tr key={module.module_id}>
                                                        <td>
                                                            <div style={{ fontWeight: 500 }}>{module.module_name}</div>
                                                            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>{module.module_code}</div>
                                                        </td>
                                                        <td>
                                                            <span className={`status-badge ${module.isCore ? 'success' : ''}`}
                                                                style={!module.isCore ? { background: 'var(--color-border)', color: 'var(--color-text-darker)' } : {}}>
                                                                {module.isCore ? 'Core' : 'Optional'}
                                                            </span>
                                                        </td>
                                                        <td>{module.credits}</td>
                                                        <td>
                                                            <select
                                                                value={module.pivot.semester || ''}
                                                                onChange={(e) => handleSemesterChange(trackId, module.module_id, e.target.value)}
                                                                className="form-select"
                                                                style={{ minWidth: '120px' }}
                                                            >
                                                <option value="">Not Set</option>
                                                <option value="SEMESTER_1">Sem 1</option>
                                                <option value="SEMESTER_2">Sem 2</option>
                                                <option value="FULL_YEAR">Year Long</option>
                                                            </select>
                                                        </td>
                                                        <td style={{ textAlign: 'center' }}>
                                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={module.isCore ? true : !!module.pivot.is_selectable}
                                                                    disabled={module.isCore}
                                                                    onChange={(e) => !module.isCore && handleSelectableChange(trackId, module.module_id, e.target.checked)}
                                                                    style={{
                                                                        width: '18px',
                                                                        height: '18px',
                                                                        cursor: module.isCore ? 'not-allowed' : 'pointer',
                                                                        opacity: module.isCore ? 0.5 : 1
                                                                    }}
                                                                />
                                                                {module.isCore && <Lock size={14} style={{ color: 'var(--color-text-muted)' }} />}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    </div>

                                    {hasDraft && !hasLocalChanges && (
                                        <div style={{
                                            marginTop: '1rem',
                                            padding: '0.75rem',
                                            background: 'var(--color-warning-bg, #fef3c7)',
                                            borderRadius: '6px',
                                            fontSize: '0.875rem',
                                            color: 'var(--color-warning-text)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.5rem'
                                        }}>
                                            <AlertCircle size={16} />
                                            Draft saved. Use "Review & Publish" to apply changes.
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Publish Modal */}
                {showPublishModal && (
                    <div className="modal-overlay" onClick={() => setShowPublishModal(false)}>
                        <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '600px' }} onClick={(e) => e.stopPropagation()}>
                            <div className="modal-header">
                                <h2>Review & Publish Changes</h2>
                                <button className="modal-close" aria-label="Close" onClick={() => setShowPublishModal(false)}>×</button>
                            </div>

                            <div className="modal-divider"></div>

                            <div className="modal-section">
                                {/* Warning when form is OPEN */}
                                {isFormOpen && (
                                    <div style={{
                                        padding: '1rem',
                                        background: 'var(--color-warning-bg, #fef3c7)',
                                        borderRadius: '6px',
                                        border: '1px solid var(--color-warning-border, #fcd34d)',
                                        marginBottom: '1rem'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', color: 'var(--color-warning)' }}>
                                            <AlertCircle size={18} />
                                            <strong>⚠️ Form is Currently OPEN</strong>
                                        </div>
                                        <p style={{ margin: '0 0 0.5rem 0', fontSize: '0.875rem', color: 'var(--color-warning-text)' }}>
                                            Publishing these changes will <strong>immediately update</strong> what students see on the enrollment form.
                                        </p>
                                        <ul style={{ margin: '0', paddingLeft: '1.25rem', fontSize: '0.875rem', color: 'var(--color-warning-text)' }}>
                                            <li>Students filling the form will see the new configuration</li>
                                            <li>Students with drafts may have invalid selections</li>
                                            <li>Already submitted preferences are not affected</li>
                                        </ul>
                                    </div>
                                )}

                                {/* Type Change Warnings */}
                                {publishWarnings.some(w => w.type === 'module_type_change') && (
                                    <div style={{
                                        padding: '1rem',
                                        background: 'var(--color-danger-bg, #fef2f2)',
                                        borderRadius: '6px',
                                        border: '1px solid var(--color-danger-border, #fecaca)',
                                        marginBottom: '1rem'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', color: 'var(--color-danger-dark)' }}>
                                            <AlertCircle size={18} />
                                            <strong>Module Type Changes Detected</strong>
                                        </div>
                                        {publishWarnings
                                            .filter(w => w.type === 'module_type_change')
                                            .map((warning, idx) => (
                                                <div key={idx}>
                                                    {warning.changes.map((change, cIdx) => (
                                                        <p key={cIdx} style={{ margin: '0.25rem 0', fontSize: '0.875rem', color: 'var(--color-danger)' }}>
                                                            • <strong>{change.module_name}</strong>: {change.old_type} → {change.new_type}
                                                        </p>
                                                    ))}
                                                    {warning.has_submissions && (
                                                        <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.875rem', color: 'var(--color-danger-dark)', fontWeight: 600 }}>
                                                            ⚠️ Students have already submitted with the previous configuration!
                                                        </p>
                                                    )}
                                                </div>
                                            ))}
                                    </div>
                                )}

                                <p style={{ marginBottom: '1rem', color: 'var(--color-text-secondary)' }}>
                                    The following tracks have unpublished draft changes:
                                </p>
                                <div className="table-responsive">
                                <div className="data-table">
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Track</th>
                                                <th>Total Credits</th>
                                                <th>Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {unpublishedTracks.map(track => (
                                                <tr key={track.track_id}>
                                                    <td>{track.track_name}</td>
                                                    <td>{calculateCredits(track.track_id).total} Credits</td>
                                                    <td><span className="status-badge warning">Draft</span></td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                </div>
                            </div>

                            <div className="modal-actions">
                                <button className="btn-secondary" onClick={() => setShowPublishModal(false)}>
                                    Cancel
                                </button>
                                <button className="btn-primary" onClick={handlePublishAll}>
                                    <CheckCircle size={16} style={{ marginRight: '0.5rem' }} />
                                    Confirm Publish
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Discard Draft Confirmation Modal */}
                {showDiscardConfirm && (
                    <div className="modal-overlay" onClick={() => setShowDiscardConfirm(null)}>
                        <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '450px' }} onClick={(e) => e.stopPropagation()}>
                            <div className="modal-header">
                                <h2>Discard Draft?</h2>
                                <button className="modal-close" aria-label="Close" onClick={() => setShowDiscardConfirm(null)}>
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="modal-divider"></div>

                            <div className="modal-section">
                                <p style={{ textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                                    Are you sure you want to discard the draft changes for
                                    <strong> {tracks?.find(t => t.track_id === showDiscardConfirm)?.track_name}</strong>?
                                </p>
                                <p style={{ textAlign: 'center', color: 'var(--color-danger)', fontSize: '0.875rem' }}>
                                    This will revert to the currently published configuration.
                                </p>
                            </div>

                            <div className="modal-actions" style={{ justifyContent: 'center' }}>
                                <button className="btn-secondary" onClick={() => setShowDiscardConfirm(null)}>
                                    Cancel
                                </button>
                                <button
                                    className="btn-danger"
                                    onClick={() => discardDraftMutation.mutate(showDiscardConfirm)}
                                    disabled={discardDraftMutation.isPending}
                                >
                                    {discardDraftMutation.isPending ? 'Discarding...' : 'Discard Draft'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Open Form Warning/Error Modal */}
                {showOpenWarning && openValidation && (
                    <div className="modal-overlay" onClick={() => setShowOpenWarning(false)}>
                        <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '550px' }} onClick={(e) => e.stopPropagation()}>
                            <div className="modal-header">
                                <h2>{openValidation.can_open ? 'Unpublished Drafts' : 'Cannot Open Form'}</h2>
                                <button className="modal-close" aria-label="Close" onClick={() => setShowOpenWarning(false)}>
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="modal-divider"></div>

                            <div className="modal-section">
                                {/* Show errors if any */}
                                {openValidation.errors && openValidation.errors.length > 0 && (
                                    <div style={{
                                        padding: '1rem',
                                        background: 'var(--color-danger-bg, #fef2f2)',
                                        borderRadius: '6px',
                                        marginBottom: '1rem',
                                        border: '1px solid var(--color-danger-border, #fecaca)'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', color: 'var(--color-danger-dark)' }}>
                                            <AlertCircle size={18} />
                                            <strong>Validation Errors</strong>
                                        </div>
                                        {openValidation.errors.map((err, idx) => (
                                            <p key={idx} style={{ margin: '0.25rem 0', color: 'var(--color-danger)', fontSize: '0.875rem' }}>
                                                • {err.message}
                                            </p>
                                        ))}
                                    </div>
                                )}

                                {/* Show warnings if any */}
                                {openValidation.warnings && openValidation.warnings.length > 0 && (
                                    <div style={{
                                        padding: '1rem',
                                        background: 'var(--color-warning-bg, #fffbeb)',
                                        borderRadius: '6px',
                                        border: '1px solid var(--color-warning-border, #fcd34d)'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', color: 'var(--color-warning)' }}>
                                            <AlertCircle size={18} />
                                            <strong>Unpublished Drafts</strong>
                                        </div>
                                        <p style={{ margin: '0 0 0.5rem 0', color: 'var(--color-warning-text)', fontSize: '0.875rem' }}>
                                            The following tracks have unpublished changes that students will NOT see:
                                        </p>
                                        {openValidation.warnings.map((warn, idx) => (
                                            <p key={idx} style={{ margin: '0.25rem 0', color: 'var(--color-warning-bg)', fontSize: '0.875rem' }}>
                                                • {warn.track_name}
                                            </p>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="modal-actions">
                                <button className="btn-secondary" onClick={() => setShowOpenWarning(false)}>
                                    Cancel
                                </button>
                                {openValidation.can_open && (
                                    <>
                                        <button
                                            className="btn-primary"
                                            onClick={() => {
                                                setShowOpenWarning(false);
                                                toggleStatusMutation.mutate({ newStatus: 'open', notify: notifyOnToggle });
                                            }}
                                        >
                                            Open Anyway
                                        </button>
                                        {openValidation.warnings.length > 0 && (
                                            <button
                                                className="btn-primary"
                                                onClick={async () => {
                                                    await handlePublishAll();
                                                    setShowOpenWarning(false);
                                                    toggleStatusMutation.mutate({ newStatus: 'open', notify: notifyOnToggle });
                                                }}
                                            >
                                                Publish All & Open
                                            </button>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* Reset Submissions Modal */}
                {showResetModal && (
                    <div className="modal-overlay" onClick={() => setShowResetModal(false)}>
                        <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
                            <div className="modal-header">
                                <h2>Reset Student Submissions</h2>
                                <button className="modal-close" aria-label="Close" onClick={() => setShowResetModal(false)}>
                                    <X size={20} />
                                </button>
                            </div>

                            <div className="modal-divider"></div>

                            <div className="modal-section">
                                <div style={{
                                    padding: '1rem',
                                    background: 'var(--color-danger-bg, #fef2f2)',
                                    borderRadius: '6px',
                                    border: '1px solid var(--color-danger-border, #fecaca)',
                                    marginBottom: '1rem'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', color: 'var(--color-danger-dark)' }}>
                                        <AlertCircle size={18} />
                                        <strong>Warning: This action cannot be undone</strong>
                                    </div>
                                    <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-danger)' }}>
                                        Resetting submissions will revert students' preferences to draft status or delete them entirely. This action cannot be undone.
                                    </p>
                                </div>

                                <div style={{ marginBottom: '1rem' }}>
                                    <label style={{ display: 'block', fontWeight: 500, marginBottom: '0.5rem' }}>
                                        Reset Scope
                                    </label>
                                    <select
                                        value={resetScope}
                                        onChange={(e) => {
                                            setResetScope(e.target.value);
                                            if (e.target.value === 'all') setResetTrackId(null);
                                        }}
                                        className="form-select"
                                        style={{ width: '100%' }}
                                    >
                                        <option value="all">All Submitted Students</option>
                                        <option value="track">Students by Track (Primary)</option>
                                    </select>
                                </div>

                                {resetScope === 'track' && (
                                    <div style={{ marginBottom: '1rem' }}>
                                        <label style={{ display: 'block', fontWeight: 500, marginBottom: '0.5rem' }}>
                                            Select Track
                                        </label>
                                        <select
                                            value={resetTrackId || ''}
                                            onChange={(e) => setResetTrackId(e.target.value ? parseInt(e.target.value) : null)}
                                            className="form-select"
                                            style={{ width: '100%' }}
                                        >
                                            <option value="">-- Select a Track --</option>
                                            {tracks?.map(track => (
                                                <option key={track.track_id} value={track.track_id}>
                                                    {track.track_name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                <div style={{ marginBottom: '1rem' }}>
                                    <label style={{ display: 'block', fontWeight: 500, marginBottom: '0.5rem' }}>
                                        Reset Mode
                                    </label>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.625rem', cursor: 'pointer', padding: '0.625rem 0.75rem', border: `1.5px solid ${resetMode === 'draft' ? 'var(--color-info)' : 'var(--color-border)'}`, borderRadius: '6px', background: resetMode === 'draft' ? 'var(--color-info-light)' : 'transparent', transition: 'border-color 0.15s, background 0.15s' }}>
                                            <input
                                                type="radio"
                                                name="resetMode"
                                                value="draft"
                                                checked={resetMode === 'draft'}
                                                onChange={() => setResetMode('draft')}
                                                style={{ marginTop: '3px', cursor: 'pointer', accentColor: 'var(--color-info)' }}
                                            />
                                            <span>
                                                <span style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-text-dark)' }}>
                                                    <RefreshCw size={14} /> Revert to Draft
                                                </span>
                                                <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '0.125rem' }}>
                                                    Preserves track &amp; module selections, sets status back to draft so students can re-submit.
                                                </span>
                                            </span>
                                        </label>
                                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.625rem', cursor: 'pointer', padding: '0.625rem 0.75rem', border: `1.5px solid ${resetMode === 'delete' ? 'var(--color-danger)' : 'var(--color-border)'}`, borderRadius: '6px', background: resetMode === 'delete' ? 'var(--color-danger-bg, #fef2f2)' : 'transparent', transition: 'border-color 0.15s, background 0.15s' }}>
                                            <input
                                                type="radio"
                                                name="resetMode"
                                                value="delete"
                                                checked={resetMode === 'delete'}
                                                onChange={() => setResetMode('delete')}
                                                style={{ marginTop: '3px', cursor: 'pointer', accentColor: 'var(--color-danger)' }}
                                            />
                                            <span>
                                                <span style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-danger)' }}>
                                                    <Trash2 size={14} /> Clear Completely
                                                </span>
                                                <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '0.125rem' }}>
                                                    Deletes all preference rows and clears enrollment flags. Students start from scratch.
                                                </span>
                                            </span>
                                        </label>
                                    </div>
                                </div>
                            </div>

                            <div className="modal-actions">
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--color-text-darker)', cursor: 'pointer', marginRight: 'auto' }}>
                                    <input
                                        type="checkbox"
                                        checked={notifyOnReset}
                                        onChange={(e) => setNotifyOnReset(e.target.checked)}
                                        style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                                    />
                                    Notify affected students
                                </label>
                                <button className="btn btn-secondary" onClick={() => setShowResetModal(false)}>
                                    Cancel
                                </button>
                                <button
                                    className={`btn ${resetMode === 'delete' ? 'btn-danger' : 'btn-primary'}`}
                                    onClick={() => resetSubmissionsMutation.mutate({ scope: resetScope, trackId: resetTrackId, notify: notifyOnReset, mode: resetMode })}
                                    disabled={resetSubmissionsMutation.isPending || (resetScope === 'track' && !resetTrackId)}
                                >
                                    {resetSubmissionsMutation.isPending
                                        ? 'Resetting...'
                                        : resetMode === 'delete'
                                            ? <><Trash2 size={15} /> Clear Completely</>
                                            : <><RefreshCw size={15} /> Reset Submissions</>
                                    }
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Quick Note Button */}
            <QuickNoteButton tabName="Form Config" />
        </>
    );
};

export default FormConfigurationTab;
