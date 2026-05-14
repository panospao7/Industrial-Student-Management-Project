import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { DndContext, DragOverlay, closestCorners } from '@dnd-kit/core';
import { curriculumAPI, academicYearAPI, studentsAPI, analyticsAPI } from '../../services/api';
import TimelineColumn from './curriculum/TimelineColumn';
import ModuleCard from './curriculum/ModuleCard';
import CreditSummary from './curriculum/CreditSummary';
import { Save, AlertCircle, RotateCcw, FileEdit, CheckCircle2, Lock, Users, AlertTriangle } from 'lucide-react';
import { FormConfigurationTabSkeleton } from './Skeleton'; // Reusing skeleton loader
import StudentDrillDownModal from './StudentDrillDownModal';
import StudentDetailsModal from './StudentDetailsModal';
import QuickNoteButton from './QuickNoteButton';

const CurriculumPlannerTab = () => {
    const queryClient = useQueryClient();
    const [planModules, setPlanModules] = useState([]);
    const [tracks, setTracks] = useState([]);
    const [activeDragModule, setActiveDragModule] = useState(null);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
    const [selectedYearId, setSelectedYearId] = useState('');
    const [drillDownModal, setDrillDownModal] = useState({ isOpen: false, type: '', entityId: null, entityName: '' });
    const [studentDetailsModal, setStudentDetailsModal] = useState({ isOpen: false, student: null });
    const [isFetchingStudent, setIsFetchingStudent] = useState(false);

    const handleStudentClick = (entityId, type, entityName) => {
        setDrillDownModal({ isOpen: true, type, entityId, entityName });
    };

    // Fetch full student details when a drilldown row is clicked
    const handleStudentRowClick = async (student) => {
        try {
            setIsFetchingStudent(true);
            // We use studentsAPI.getAll with search parameter to find the specific student
            // Email is unique and reliably searchable in the backend
            const searchTerm = student.email;

            const response = await studentsAPI.getAll({
                search: searchTerm,
                year_id: selectedYearId
            });

            if (response.data && response.data.length > 0) {
                // Find exact match by user_id
                const fullStudent = response.data.find(s => s.id === student.id) || response.data[0];
                setStudentDetailsModal({ isOpen: true, student: fullStudent });
            } else {
                // Fallback to basic data if API call fails to find the student
                console.warn('Could not fetch full student details, falling back to basic data');
                setStudentDetailsModal({ isOpen: true, student });
            }
        } catch (error) {
            console.error('Error fetching full student details:', error);
            // Fallback to basic data on error
            setStudentDetailsModal({ isOpen: true, student });
        } finally {
            setIsFetchingStudent(false);
        }
    };

    // Fetch enrollment status (for Open Form button visibility)
    const { data: enrollmentStatusData } = useQuery({
        queryKey: ['analytics', 'enrollment-status'],
        queryFn: () => analyticsAPI.getEnrollmentStatus(),
    });
    const isFormClosed = !(enrollmentStatusData?.data?.is_open ?? true);

    const resetSubmissionMutation = useMutation({
        mutationFn: async (userId) => {
            return await studentsAPI.delete(userId);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['statistics'] });
            queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
            queryClient.invalidateQueries({ queryKey: ['student'] });
            queryClient.invalidateQueries({ queryKey: ['curriculumPlan'] });
            setStudentDetailsModal({ isOpen: false, student: null });
            alert('Student submission has been reset successfully.');
        },
        onError: (error) => {
            alert(`Failed to reset submission: ${error.message}`);
        }
    });

    const openFormMutation = useMutation({
        mutationFn: (userId) => studentsAPI.openForm(userId),
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['statistics'] });
            alert(data?.message || 'Form opened for student.');
            if (studentDetailsModal.student) {
                handleStudentRowClick(studentDetailsModal.student);
            }
        },
        onError: (error) => {
            alert(`Open form failed: ${error.message}`);
        }
    });

    const closeFormMutation = useMutation({
        mutationFn: (userId) => studentsAPI.closeForm(userId),
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['statistics'] });
            alert(data?.message || 'Form closed for student.');
            if (studentDetailsModal.student) {
                handleStudentRowClick(studentDetailsModal.student);
            }
        },
        onError: (error) => {
            alert(`Close form failed: ${error.message}`);
        }
    });

    const handleUpdateProfile = async (userId, data) => {
        try {
            const result = await studentsAPI.updateProfile(userId, data);
            setStudentDetailsModal((prev) => ({
                ...prev,
                student: prev.student ? {
                    ...prev.student,
                    name: result.student.name,
                    email: result.student.email,
                    registration_number: result.student.registration_number,
                } : null
            }));

            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['statistics'] });
            queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
            return result;
        } catch (error) {
            throw error;
        }
    };

    const handleResetSubmission = (userId) => {
        if (window.confirm('Are you sure you want to reset this student\'s submission? This will delete all their track and module selections. This action cannot be undone.')) {
            resetSubmissionMutation.mutate(userId);
        }
    };

    const handleOpenForm = (userId) => {
        if (window.confirm('Open the enrollment form for this student? They will have access to submit until 7 days from now.')) {
            openFormMutation.mutate(userId);
        }
    };

    const handleCloseForm = (userId) => {
        if (window.confirm('Revoke this student\'s per-student form access? They will no longer be able to submit until the form is reopened (globally or for them).')) {
            closeFormMutation.mutate(userId);
        }
    };

    const handleCopyText = (text, label) => {
        navigator.clipboard.writeText(text);
    };

    // Fetch Academic Years
    const { data: yearsData } = useQuery({
        queryKey: ['academicYears'],
        queryFn: async () => {
            const res = await academicYearAPI.getAll();
            // The API returns the array directly, no 'data' wrapper
            return res.data || res;
        }
    });

    useEffect(() => {
        if (yearsData && yearsData.length > 0 && !selectedYearId) {
            const current = yearsData.find(y => y.is_current);
            setSelectedYearId(current ? current.year_id : yearsData[0].year_id);
        }
    }, [yearsData, selectedYearId]);

    const { data, isLoading, isFetching } = useQuery({
        queryKey: ['curriculumPlan', selectedYearId],
        queryFn: async () => {
            if (!selectedYearId) return null;
            const res = await curriculumAPI.getPlan(selectedYearId);
            return res.data;
        },
        enabled: !!selectedYearId
    });

    useEffect(() => {
        if (data) {
            // Deep copy to allow local mutations safely
            setPlanModules(JSON.parse(JSON.stringify(data.modules)));
            setTracks(data.tracks);
            setHasUnsavedChanges(false);
        }
    }, [data]);

    const savePlanMutation = useMutation({
        mutationFn: async () => {
            const trackDrafts = {};
            tracks.forEach(track => { trackDrafts[track.track_id] = []; });

            planModules.forEach(mod => {
                mod.assignments.forEach(assign => {
                    if (trackDrafts[assign.track_id]) {
                        trackDrafts[assign.track_id].push({
                            module_id: mod.module_id,
                            semester: assign.semester,
                            is_selectable: assign.is_selectable
                        });
                    }
                });
            });

            return await curriculumAPI.updatePlan({ track_drafts: trackDrafts });
        },
        onSuccess: () => {
            setHasUnsavedChanges(false);
            queryClient.invalidateQueries({ queryKey: ['curriculumPlan'] });
            queryClient.invalidateQueries({ queryKey: ['tracks', 'full_config'] });
            queryClient.invalidateQueries({ queryKey: ['tracks'] });
            queryClient.invalidateQueries({ queryKey: ['modules', 'all'] });
            alert('Curriculum plan saved as draft. You must still publish through Form Configuration to make changes live.');
        },
        onError: (err) => alert('Failed to save plan: ' + err.message)
    });

    const handleDragStart = (event) => {
        const { active } = event;
        // The active.id is now formatted as {trackId}-{moduleId}
        const moduleIdRaw = active.id.toString().split('-').pop();
        const moduleId = parseInt(moduleIdRaw);
        const draggedModule = planModules.find(m => m.module_id === moduleId);
        setActiveDragModule(draggedModule);
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        setActiveDragModule(null);

        if (!over) return;

        // active.id is formatted as {trackId}-{moduleId}, over.id is {trackId}-{SEMESTER}
        const moduleIdRaw = active.id.toString().split('-').pop();
        const moduleId = parseInt(moduleIdRaw);

        const overIdParts = over.id.toString().split('-');
        // Extract semester from droppable ID (e.g. "1-FULL_YEAR" -> "FULL_YEAR")
        let newSemester = overIdParts.slice(1).join('-');
        if (!newSemester) newSemester = overIdParts[0]; // fallback if no dash

        setPlanModules(prevModules => {
            // Find module
            const moduleIndex = prevModules.findIndex(m => m.module_id === moduleId);
            if (moduleIndex === -1) return prevModules;

            const mod = prevModules[moduleIndex];

            // Core modules validation check (can be expanded later)
            // if (newSemester === 'UNASSIGNED' && mod.assignments.some(a => a.is_core)) {
            //    alert("Core modules must be assigned to a semester.");
            //    return prevModules; 
            // }

            // Ensure we aren't mutating blindly if there's no change
            const alreadyInSemester = mod.assignments.every(a => (a.semester || 'UNASSIGNED') === newSemester);
            if (alreadyInSemester) return prevModules;

            // Mark unsaved
            setHasUnsavedChanges(true);

            // Clone to trigger re-render
            const updatedModules = [...prevModules];
            updatedModules[moduleIndex] = {
                ...mod,
                assignments: mod.assignments.map(assign => ({
                    ...assign,
                    semester: newSemester === 'UNASSIGNED' ? null : newSemester
                }))
            };

            return updatedModules;
        });
    };

    const resetPlan = () => {
        if (window.confirm("Are you sure you want to revert all local changes to the last saved plan?")) {
            setPlanModules(JSON.parse(JSON.stringify(data.modules)));
            setHasUnsavedChanges(false);
        }
    };

    if (isLoading || !selectedYearId) return <FormConfigurationTabSkeleton />;

    const isHistorical = data?.is_historical || false;

    return (
        <>
        <div className="tab-content" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', opacity: isFetching ? 0.7 : 1, transition: 'opacity 0.2s' }}>
            <div className="tab-header curriculum-header">
                <div>
                    <h2>Curriculum Planner</h2>
                    <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
                        Drag and drop modules to assign them to semesters. Changes automatically affect all associated tracks.
                    </p>
                </div>
                <div className="curriculum-header-controls">
                    <select
                        value={selectedYearId}
                        onChange={(e) => {
                            if (hasUnsavedChanges) {
                                if (!window.confirm("You have unsaved changes. Discard them and switch years?")) {
                                    return;
                                }
                                setHasUnsavedChanges(false);
                            }
                            setSelectedYearId(e.target.value);
                        }}
                        className="form-control curriculum-year-select"
                        aria-label="Select academic year"
                    >
                        {yearsData?.map(year => (
                            <option key={year.year_id} value={year.year_id}>
                                {year.year_label} {year.is_current ? '(Current)' : ''}
                            </option>
                        ))}
                    </select>

                    <div style={{ display: 'flex', gap: '0.75rem' }}>
                        <button
                            onClick={resetPlan}
                            disabled={!hasUnsavedChanges || isHistorical}
                            className="btn-secondary"
                            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', opacity: (hasUnsavedChanges && !isHistorical) ? 1 : 0.5 }}
                        >
                            <RotateCcw size={16} /> Revert Changes
                        </button>
                        <button
                            onClick={() => savePlanMutation.mutate()}
                            disabled={!hasUnsavedChanges || savePlanMutation.isPending || isHistorical}
                            className="btn-primary"
                            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', opacity: (!isHistorical) ? 1 : 0.5 }}
                        >
                            <Save size={16} /> {savePlanMutation.isPending ? 'Saving...' : 'Save Drafts'}
                        </button>
                    </div>
                </div>
            </div>

            {isHistorical && (
                <div style={{ padding: '0.75rem 1rem', background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: '6px', color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                    <Lock size={18} /> You are viewing a historical snapshot. The planner is read-only.
                </div>
            )}

            {hasUnsavedChanges && !isHistorical && (
                <div style={{ padding: '0.75rem 1rem', background: 'var(--color-warning-bg)', border: '1px solid var(--color-warning-light)', borderRadius: '6px', color: 'var(--color-warning-text)', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                    <AlertCircle size={18} /> You have unsaved changes. Remember to click "Save Drafts" when finished.
                </div>
            )}

            <CreditSummary tracks={tracks} planModules={planModules} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                <DndContext
                    key={`dnd-context-${selectedYearId}`}
                    collisionDetection={closestCorners}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                >
                    {tracks.map(track => {
                        const trackModules = planModules.filter(m => m.assignments.some(a => a.track_id === track.track_id));

                        const trackCols = {
                            'UNASSIGNED': [],
                            'SEMESTER_1': [],
                            'SEMESTER_2': [],
                            'FULL_YEAR': []
                        };

                        trackModules.forEach(mod => {
                            const assign = mod.assignments.find(a => a.track_id === track.track_id);
                            const col = assign?.semester || 'UNASSIGNED';
                            if (trackCols[col]) trackCols[col].push(mod);
                            else trackCols['UNASSIGNED'].push(mod);
                        });

                        // Sort each column: Core -> Common -> Optional -> Enrollment (Desc) -> Alphabetical
                        Object.keys(trackCols).forEach(col => {
                            trackCols[col].sort((a, b) => {
                                const assignA = a.assignments.find(x => x.track_id === track.track_id);
                                const assignB = b.assignments.find(x => x.track_id === track.track_id);

                                const getPriority = (assign) => {
                                    if (!assign) return 3;
                                    if (assign.is_core && assign.module_type_id !== 1) return 1; // Track-specific Core
                                    if (assign.module_type_id === 1) return 2; // Common All
                                    return 3; // Optional
                                };

                                const prioA = getPriority(assignA);
                                const prioB = getPriority(assignB);

                                if (prioA !== prioB) return prioA - prioB;

                                // If same priority, sort by total enrollment descending
                                const enrollA = a.total_enrollment ?? 0;
                                const enrollB = b.total_enrollment ?? 0;
                                if (enrollA !== enrollB) return enrollB - enrollA;

                                return a.module_name.localeCompare(b.module_name);
                            });
                        });

                        return (
                            <div key={`${track.track_id}-${selectedYearId}`} style={{
                                background: 'var(--color-bg-primary)',
                                borderRadius: '8px',
                                padding: '1.5rem',
                                border: '1px solid var(--color-border)',
                                borderLeft: `4px solid ${track.color_hex || 'var(--color-primary)'}`,
                                boxShadow: 'var(--shadow-sm)'
                            }}>
                                <div className="curriculum-track-header">
                                    <div className="curriculum-track-header-left">
                                        <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}>{track.track_name}</h3>
                                        <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', background: 'var(--color-bg-secondary)', padding: '2px 8px', borderRadius: '12px' }}>
                                            {trackModules.length} Modules
                                        </span>
                                        {track.has_draft ? (
                                            <div
                                                title="This track is pulling modules from the unpublished Form Draft."
                                                style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.75rem', color: 'var(--color-warning-text)', background: 'var(--color-warning-bg)', padding: '2px 6px', borderRadius: '4px', fontWeight: '500' }}
                                            >
                                                <FileEdit size={12} /> Editing Draft
                                            </div>
                                        ) : (
                                            <div
                                                title="This track is pulling modules from the live Published Configuration."
                                                style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.75rem', color: 'var(--color-success-dark)', background: 'var(--color-success-bg)', padding: '2px 6px', borderRadius: '4px', fontWeight: '500' }}
                                            >
                                                <CheckCircle2 size={12} /> Live Form
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexShrink: 0 }}>
                                        <div
                                            onClick={() => handleStudentClick(track.track_id, 'track', track.track_name)}
                                            title={`Enrolled Students: ${track.enrollment_count}\nMinimum Required: ${track.min_students}`}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.35rem',
                                                padding: '4px 8px',
                                                borderRadius: '6px',
                                                fontSize: '0.85rem',
                                                fontWeight: '600',
                                                backgroundColor: track.enrollment_count < track.min_students ? 'var(--color-warning-bg)' : 'var(--color-bg-secondary)',
                                                color: track.enrollment_count < track.min_students ? 'var(--color-warning-text)' : 'var(--color-text-primary)',
                                                border: track.enrollment_count < track.min_students ? '1px solid var(--color-warning-light)' : '1px solid var(--color-border)',
                                                cursor: 'pointer'
                                            }}
                                        >
                                            <Users size={14} />
                                            {track.enrollment_count} / {track.min_students}
                                            {track.enrollment_count < track.min_students && (
                                                <AlertTriangle size={14} style={{ color: 'var(--color-warning-text)' }} />
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="curriculum-timeline">
                                    <TimelineColumn id={`${track.track_id}-UNASSIGNED`} title="Not Set">
                                        {trackCols['UNASSIGNED'].map(m => <ModuleCard key={`${track.track_id}-${m.module_id}-${selectedYearId}`} dragIdPrefix={track.track_id} module={m} totalStudents={data?.total_students} disabled={isHistorical} onStudentClick={handleStudentClick} />)}
                                    </TimelineColumn>
                                    <TimelineColumn id={`${track.track_id}-SEMESTER_1`} title="Semester 1">
                                        {trackCols['SEMESTER_1'].map(m => <ModuleCard key={`${track.track_id}-${m.module_id}-${selectedYearId}`} dragIdPrefix={track.track_id} module={m} totalStudents={data?.total_students} disabled={isHistorical} onStudentClick={handleStudentClick} />)}
                                    </TimelineColumn>
                                    <TimelineColumn id={`${track.track_id}-SEMESTER_2`} title="Semester 2">
                                        {trackCols['SEMESTER_2'].map(m => <ModuleCard key={`${track.track_id}-${m.module_id}-${selectedYearId}`} dragIdPrefix={track.track_id} module={m} totalStudents={data?.total_students} disabled={isHistorical} onStudentClick={handleStudentClick} />)}
                                    </TimelineColumn>
                                    <TimelineColumn id={`${track.track_id}-FULL_YEAR`} title="Year Long">
                                        {trackCols['FULL_YEAR'].map(m => <ModuleCard key={`${track.track_id}-${m.module_id}-${selectedYearId}`} dragIdPrefix={track.track_id} module={m} totalStudents={data?.total_students} disabled={isHistorical} onStudentClick={handleStudentClick} />)}
                                    </TimelineColumn>
                                </div>
                            </div>
                        );
                    })}
                    <DragOverlay>
                        {activeDragModule ? <ModuleCard module={activeDragModule} dragIdPrefix="overlay" totalStudents={data?.total_students} disabled={isHistorical} /> : null}
                    </DragOverlay>
                </DndContext>
            </div>

            <StudentDrillDownModal
                isOpen={drillDownModal.isOpen || isFetchingStudent}
                onClose={() => {
                    if (!isFetchingStudent) {
                        setDrillDownModal(prev => ({ ...prev, isOpen: false }))
                    }
                }}
                type={drillDownModal.type}
                entityId={drillDownModal.entityId}
                entityName={isFetchingStudent ? 'Loading student details...' : drillDownModal.entityName}
                yearId={selectedYearId}
                onStudentRowClick={handleStudentRowClick}
            />

            {studentDetailsModal.isOpen && studentDetailsModal.student && (
                <StudentDetailsModal
                    isOpen={studentDetailsModal.isOpen}
                    onClose={() => setStudentDetailsModal({ isOpen: false, student: null })}
                    student={studentDetailsModal.student}
                    onUpdateProfile={handleUpdateProfile}
                    onResetSubmission={handleResetSubmission}
                    onOpenForm={handleOpenForm}
                    onCloseForm={handleCloseForm}
                    isFormClosed={isFormClosed}
                    currentYearId={selectedYearId}
                    onCopy={handleCopyText}
                />
            )}
        </div>
        <QuickNoteButton tabName="Planner" />
        </>
    );
};

export default CurriculumPlannerTab;
