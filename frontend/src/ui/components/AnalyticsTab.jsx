import React, { useState } from 'react';
import { AlertCircle, CheckCircle, Eye, Folder, Users, BookOpen, AlertTriangle, Settings, Mail, Unlock, Lock } from 'lucide-react';
import { analyticsAPI, studentsAPI, emailAPI } from '../../services/api';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import StudentDrillDownModal from './StudentDrillDownModal';
import StudentDetailsModal from './StudentDetailsModal';
import ReturningStudentModal from './ReturningStudentModal';
import { useAcademicYear } from '../../context/AcademicYearContext';
import { EmailComposerModal } from './EmailTab';
import QuickNoteButton from './QuickNoteButton';

const TRACK_COLORS = ['var(--color-chart-1)', 'var(--color-chart-4)', 'var(--color-chart-3)', 'var(--color-chart-2)', 'var(--color-danger)', 'var(--color-chart-5)', 'var(--color-chart-6)', 'var(--color-chart-7)', 'var(--color-chart-8)'];

const getTrackColor = (trackName, fallbackColor) => {
  if (fallbackColor && fallbackColor !== 'var(--color-text-muted)') {
    return fallbackColor;
  }
  if (!trackName) return TRACK_COLORS[0];
  let hash = 0;
  for (let i = 0; i < trackName.length; i++) {
    hash = trackName.charCodeAt(i) + ((hash << 5) - hash);
  }
  return TRACK_COLORS[Math.abs(hash) % TRACK_COLORS.length];
};

const AnalyticsTab = () => {
  const queryClient = useQueryClient();
  const { currentYearId } = useAcademicYear();
  const [modalEntityName, setModalEntityName] = useState('');

  // Email composer state
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailRecipients, setEmailRecipients] = useState([]);

  // Modal states
  const [modalType, setModalType] = useState(null);
  const [modalEntityId, setModalEntityId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [interactionType, setInteractionType] = useState(null);

  // Drill-down and Edit states
  const [targetStudentEmail, setTargetStudentEmail] = useState(null);

  // Fetch target student details for modal
  const { data: studentDetailsResponse, isLoading: isLoadingStudentDetails } = useQuery({
    queryKey: ['student', targetStudentEmail],
    queryFn: () => studentsAPI.getAll({ search: targetStudentEmail }),
    enabled: !!targetStudentEmail,
  });

  const targetStudent = studentDetailsResponse?.data?.[0];

  // Open form mutations
  const openFormMutation = useMutation({
    mutationFn: (userId) => studentsAPI.openForm(userId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      alert(data?.message || 'Form opened for student.');
    },
    onError: (error) => {
      alert(`Open form failed: ${error.message}`);
    }
  });

  const openFormBulkMutation = useMutation({
    mutationFn: (userIds) => studentsAPI.openFormBulk(userIds),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      alert(data?.message || `Form opened for ${data?.opened_count ?? 0} student(s).`);
    },
    onError: (error) => {
      alert(`Open form failed: ${error.message}`);
    }
  });

  const closeFormMutation = useMutation({
    mutationFn: (userId) => studentsAPI.closeForm(userId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      alert(data?.message || 'Form closed for student.');
    },
    onError: (error) => {
      alert(`Close form failed: ${error.message}`);
    }
  });

  const closeFormBulkMutation = useMutation({
    mutationFn: (userIds) => studentsAPI.closeFormBulk(userIds),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      alert(data?.message || `Form closed for ${data?.closed_count ?? 0} student(s).`);
    },
    onError: (error) => {
      alert(`Close form failed: ${error.message}`);
    }
  });

  // Reset submission mutation
  const resetSubmissionMutation = useMutation({
    mutationFn: async (userId) => await studentsAPI.delete(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['student'] });
      alert('Student submission reset successfully');
      if (modalOpen) handleCloseModal();
    },
    onError: (error) => {
      alert(`Failed to reset submission: ${error.message}`);
    }
  });

  // Fetch enrollment status (for Open Form button visibility)
  const { data: enrollmentStatusData } = useQuery({
    queryKey: ['analytics', 'enrollment-status'],
    queryFn: () => analyticsAPI.getEnrollmentStatus(),
  });
  const isFormClosed = !(enrollmentStatusData?.data?.is_open ?? true);

  // Fetch missing submissions for selected year
  const { data: missingSubmissionsData, isLoading: missingLoading } = useQuery({
    queryKey: ['analytics', 'missing-submissions', currentYearId],
    queryFn: () => analyticsAPI.getMissingSubmissions(currentYearId),
    enabled: !!currentYearId,
  });

  // Fetch low enrollment data for selected year
  const { data: lowEnrollmentData, isLoading: lowEnrollmentLoading } = useQuery({
    queryKey: ['analytics', 'low-enrollment', currentYearId],
    queryFn: () => analyticsAPI.getLowEnrollment(currentYearId),
    enabled: !!currentYearId,
  });

  // Fetch email templates
  const { data: templates = [] } = useQuery({
    queryKey: ['email-templates'],
    queryFn: emailAPI.getTemplates,
  });

  // Send bulk email mutation
  const sendBulkMutation = useMutation({
    mutationFn: emailAPI.sendBulk,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['email-logs'] });
      setEmailModalOpen(false);
      alert(`${data.message}`);
    },
  });

  // Open email composer with specific students
  const handleEmailStudents = (students) => {
    // Normalize student objects to have user_id (some have id, some have user_id)
    const normalizedStudents = students.map(s => ({
      user_id: s.user_id || s.id,
      name: s.name,
      email: s.email
    }));
    setEmailRecipients(normalizedStudents);
    setEmailModalOpen(true);
  };



  const handleOpenModal = (type, entityId, entityName) => {
    setModalType(type);
    setModalEntityId(entityId);
    setModalEntityName(entityName);
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setModalType(null);
    setModalEntityId(null);
    setModalEntityName('');
    setInteractionType(null);
    setTargetStudentEmail(null);
  };

  const handleRowClick = (student) => {
    setTargetStudentEmail(student.email);
    setInteractionType('details');
  };

  const handleEditClick = (student, e) => {
    e.stopPropagation();
    setTargetStudentEmail(student.email);
    setInteractionType('edit');
  };

  const handleResetSubmission = (studentId) => {
    if (window.confirm('Are you sure you want to reset this student\'s submission? This action cannot be undone.')) {
      resetSubmissionMutation.mutate(studentId);
    }
  };

  const missingSubmissions = missingSubmissionsData?.data || [];
  const lowEnrollment = lowEnrollmentData?.data || {};
  const lowTracks = lowEnrollment.tracks || [];
  const lowModules = lowEnrollment.modules || [];
  const affectedStudents = lowEnrollment.affected_students || [];

  return (
    <>
    <div className="tab-content">
      <div className="tab-header">
        <h2>Analytics & Enrollment Management</h2>
      </div>



      {/* Missing Submissions Section */}
      <div style={{
        background: 'var(--color-bg-primary)',
        borderRadius: '8px',
        padding: '1.5rem',
        marginBottom: '1.5rem',
        border: '1px solid var(--color-border)',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div className="analytics-section-header">
          <AlertCircle size={20} style={{ color: 'var(--color-warning)' }} />
          <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}>
            Missing Submissions
          </h3>
          {missingSubmissionsData?.meta && (
            <span className="meta-count">
              {missingSubmissionsData.meta.total} of {missingSubmissionsData.meta.total_active_students} active students
            </span>
          )}
          {missingSubmissions.length > 0 && (
            <>
              <button
                onClick={() => handleEmailStudents(missingSubmissions)}
                className="btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem' }}
              >
                <Mail size={14} />
                Email These Students
              </button>
              <>
                <button
                  onClick={() => {
                    const eligible = isFormClosed
                      ? missingSubmissions.map(s => s.id || s.user_id)
                      : missingSubmissions.filter(s => s.has_form_closed_override).map(s => s.id || s.user_id);
                    if (eligible.length === 0) {
                      alert(isFormClosed ? 'No eligible students.' : 'None have a close override to revoke.');
                      return;
                    }
                    const msg = isFormClosed
                      ? `Open form for all ${eligible.length} students with missing submissions? They will have access until 7 days from now.`
                      : `Revoke close override for ${eligible.length} student(s)?`;
                    if (window.confirm(msg)) {
                      openFormBulkMutation.mutate(eligible);
                    }
                  }}
                  disabled={openFormBulkMutation.isPending}
                  className="btn-secondary"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem' }}
                >
                  <Unlock size={14} />
                  Open Form for All
                </button>
                {(() => {
                  const eligible = isFormClosed
                    ? missingSubmissions.filter(s => s.has_form_override)
                    : missingSubmissions;
                  return eligible.length > 0 && (
                    <button
                      onClick={() => {
                        const ids = eligible.map(s => s.id || s.user_id);
                        const msg = isFormClosed
                          ? `Revoke per-student form access for ${ids.length} student(s) with missing submissions?`
                          : `Close form for ${ids.length} student(s)? They will lose access until 7 days from now.`;
                        if (window.confirm(msg)) {
                          closeFormBulkMutation.mutate(ids);
                        }
                      }}
                      disabled={closeFormBulkMutation.isPending}
                      className="btn-secondary"
                      style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem' }}
                    >
                      <Lock size={14} />
                      Close Form for All ({eligible.length})
                    </button>
                  );
                })()}
              </>
            </>
          )}
        </div>

        {missingLoading ? (
          <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>Loading...</div>
        ) : missingSubmissions.length === 0 ? (
          <div style={{
            padding: '1rem',
            textAlign: 'center',
            color: 'var(--color-success)',
            background: 'var(--color-success-bg)',
            borderRadius: '6px',
            border: '1px solid var(--color-success)'
          }}>
            <CheckCircle size={20} style={{ marginBottom: '0.5rem' }} />
            <div>All active students have submitted their preferences!</div>
          </div>
        ) : (
          <div>
            <div className="data-table">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {missingSubmissions.map((student) => (
                    <tr key={student.id}>
                      <td>{student.name || 'N/A'}</td>
                      <td className="email-cell">{student.email}</td>
                      <td>
                        <span style={{
                          padding: '0.25rem 0.75rem',
                          background: 'var(--color-warning-bg)',
                          color: 'var(--color-warning-text)',
                          borderRadius: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 500
                        }}>
                          Not Submitted
                        </span>
                      </td>
                      <td>
                        {(isFormClosed && student.has_form_override) || (!isFormClosed && !student.has_form_closed_override) ? (
                          <button
                            onClick={() => {
                              if (window.confirm(isFormClosed ? 'Revoke this student\'s per-student form access?' : 'Close form for this student? They will lose access until 7 days from now.')) {
                                closeFormMutation.mutate(student.id || student.user_id);
                              }
                            }}
                            disabled={closeFormMutation.isPending}
                            title="Close form for this student"
                            style={{
                              padding: '0.25rem 0.5rem',
                              background: 'var(--color-warning)',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              fontSize: '0.8rem'
                            }}
                          >
                            <Lock size={14} />
                            Close Form
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              if (window.confirm(isFormClosed ? 'Open form for this student? They will have access until 7 days from now.' : 'Revoke close override for this student?')) {
                                openFormMutation.mutate(student.id || student.user_id);
                              }
                            }}
                            disabled={openFormMutation.isPending}
                            title="Open form for this student"
                            style={{
                              padding: '0.25rem 0.5rem',
                              background: 'var(--color-info)',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              fontSize: '0.8rem'
                            }}
                          >
                            <Unlock size={14} />
                            Open Form
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Affected Students Section */}
      {affectedStudents.length > 0 && (
        <div style={{
          background: 'var(--color-bg-primary)',
          borderRadius: '8px',
          padding: '1.5rem',
          marginBottom: '1.5rem',
          border: '1px solid var(--color-border)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div className="analytics-section-header">
            <Users size={20} style={{ color: 'var(--color-danger)' }} />
            <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}>
              Affected Students ({affectedStudents.length})
            </h3>
            <button
              onClick={() => handleEmailStudents(affectedStudents)}
              className="btn-primary analytics-section-action"
              style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem' }}
            >
              <Mail size={14} />
              Email These Students
            </button>
          </div>
          <div style={{
            padding: '0.75rem',
            background: 'var(--color-warning-bg)',
            borderRadius: '6px',
            fontSize: '0.875rem',
            color: 'var(--color-warning-text)',
            marginBottom: '1rem'
          }}>
            These students have selected tracks or modules that are below the minimum enrollment threshold.
            They may need to be notified or reassigned.
          </div>
          <div>
            <div className="data-table">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Low Enrollment Tracks</th>
                    <th>Low Enrollment Modules</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {affectedStudents.map((student) => (
                    <tr
                      key={student.id}
                      className="hover:bg-gray-50 transition-colors cursor-pointer"
                      onClick={() => handleRowClick(student)}
                    >
                      <td>{student.name || 'N/A'}</td>
                      <td className="email-cell">{student.email}</td>
                      <td>
                        {student.low_enrollment_tracks && student.low_enrollment_tracks.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                            {student.low_enrollment_tracks.map((trackName, idx) => (
                              <span
                                key={`track-${student.id}-${idx}`}
                                style={{
                                  padding: '0.25rem 0.75rem',
                                  background: getTrackColor(trackName, student.low_enrollment_track_colors?.[idx]),
                                  color: 'white',
                                  borderRadius: '4px',
                                  fontSize: '0.75rem'
                                }}
                              >
                                {trackName}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--color-text-muted)' }}>-</span>
                        )}
                      </td>
                      <td>
                        {student.low_enrollment_modules && student.low_enrollment_modules.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                            {student.low_enrollment_modules.map((moduleName, idx) => {
                              const moduleType = student.low_enrollment_module_types?.[idx];
                              const upperType = moduleType ? moduleType.toUpperCase() : null;
                              const color = upperType === 'CORE'
                                ? '#3b82f6'
                                : (upperType === 'OPTIONAL' || upperType === 'REPLACEMENT_OPTIONAL')
                                  ? '#10b981'
                                  : '#6366f1';
                              return (
                                <span
                                  key={`module-${student.id}-${idx}`}
                                  style={{
                                    padding: '0.25rem 0.75rem',
                                    background: 'white',
                                    color: color,
                                    border: `2px solid ${color}`,
                                    borderRadius: '4px',
                                    fontSize: '0.75rem',
                                    fontWeight: 500
                                  }}
                                >
                                  {moduleName}
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--color-text-muted)' }}>-</span>
                        )}
                      </td>
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={(e) => handleEditClick(student, e)}
                          className="btn-secondary"
                          title="Edit Enrollment"
                          style={{ padding: '0.375rem 0.5rem' }}
                        >
                          <Settings size={18} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Low Enrollment Alerts */}
      <div style={{
        background: 'var(--color-bg-primary)',
        borderRadius: '8px',
        padding: '1.5rem',
        border: '1px solid var(--color-border)',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div className="analytics-section-header">
          <AlertTriangle size={20} style={{ color: 'var(--color-danger)' }} />
          <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600 }}>
            Low Enrollment Alerts
          </h3>
          {lowEnrollmentData?.meta && (
            <span className="meta-count">
              {lowEnrollmentData.meta.low_track_count} tracks, {lowEnrollmentData.meta.low_module_count} modules
            </span>
          )}
        </div>

        {lowEnrollmentLoading ? (
          <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>Loading...</div>
        ) : (
          <>
            {/* Low Enrollment Tracks */}
            {lowTracks.length > 0 && (
              <div style={{ marginBottom: '1.5rem' }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '0.75rem',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: '#374151'
                }}>
                  <Folder size={16} />
                  Tracks Below Minimum
                </div>
                <div>
                  <div className="data-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Track</th>
                          <th>Code</th>
                          <th>Current Enrollment</th>
                          <th>Minimum Required</th>
                          <th className="th-shortfall">Shortfall</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lowTracks.map((track) => (
                          <tr key={track.track_id}>
                            <td>
                              <span style={{
                                display: 'inline-block',
                                width: 12,
                                height: 12,
                                borderRadius: '50%',
                                backgroundColor: track.color_hex || 'var(--color-text-muted)',
                                marginRight: 8
                              }} />
                              {track.track_name}
                            </td>
                            <td>{track.track_code}</td>
                            <td>
                              <span style={{ fontWeight: 600 }}>
                                {track.current_enrollment}
                              </span>
                            </td>
                            <td>{track.min_students}</td>
                            <td>
                              <span style={{
                                padding: '0.25rem 0.75rem',
                                background: 'var(--color-danger)',
                                color: 'white',
                                borderRadius: '4px',
                                fontSize: '0.75rem',
                                fontWeight: 600
                              }}>
                                -{track.shortfall}
                              </span>
                            </td>
                            <td>
                              <button
                                onClick={() => handleOpenModal('track', track.track_id, track.track_name)}
                                className="btn-secondary"
                                style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem' }}
                              >
                                <Eye size={14} />
                                See More
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Low Enrollment Modules */}
            {lowModules.length > 0 && (
              <div style={{ marginBottom: '1.5rem' }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '0.75rem',
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: '#374151'
                }}>
                  <BookOpen size={16} />
                  Modules Below Minimum Capacity
                </div>
                <div>
                  <div className="data-table">
                    <table>
                      <thead>
                        <tr>
                          <th>Module</th>
                          <th>Code</th>
                          <th>Type</th>
                          <th>Current Enrollment</th>
                          <th>Minimum Capacity</th>
                          <th className="th-shortfall">Shortfall</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lowModules.map((module) => {
                          const types = module.module_types || [module.module_type || 'OPTIONAL'];
                          const typeColorMap = { CORE: '#3b82f6', OPTIONAL: '#f59e0b' };
                          return (
                          <tr key={module.module_id}>
                            <td>{module.module_name}</td>
                            <td>{module.module_code}</td>
                            <td>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                                {types.map((t) => (
                                  <span key={t} style={{
                                    padding: '0.2rem 0.5rem',
                                    background: typeColorMap[t] || '#f59e0b',
                                    color: 'white',
                                    borderRadius: '4px',
                                    fontSize: '0.7rem',
                                    fontWeight: 600
                                  }}>
                                    {t.replace('_', ' ')}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td>
                              <span style={{ fontWeight: 600 }}>
                                {module.current_enrollment}
                              </span>
                            </td>
                            <td>{module.min_capacity}</td>
                            <td>
                              <span style={{
                                padding: '0.25rem 0.75rem',
                                background: 'var(--color-danger)',
                                color: 'white',
                                borderRadius: '4px',
                                fontSize: '0.75rem',
                                fontWeight: 600
                              }}>
                                -{module.shortfall}
                              </span>
                            </td>
                            <td>
                              <button
                                onClick={() => handleOpenModal('module', module.module_id, module.module_name)}
                                className="btn-secondary"
                                style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem' }}
                              >
                                <Eye size={14} />
                                See More
                              </button>
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {lowTracks.length === 0 && lowModules.length === 0 && (
              <div style={{
                padding: '1rem',
                textAlign: 'center',
                color: 'var(--color-success)',
                background: 'var(--color-success-bg, #f0fdf4)',
                borderRadius: '6px'
              }}>
                <CheckCircle size={20} style={{ marginBottom: '0.5rem' }} />
                <div>All tracks and modules meet minimum enrollment requirements!</div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Student Drill-Down Modal */}
      <StudentDrillDownModal
        isOpen={modalOpen}
        onClose={handleCloseModal}
        type={modalType}
        entityId={modalEntityId}
        entityName={modalEntityName}
        yearId={currentYearId}
      />

      {/* Student Details Modal */}
      {interactionType === 'details' && targetStudent && !isLoadingStudentDetails && (
        <StudentDetailsModal
          student={targetStudent}
          onClose={handleCloseModal}
          currentYearId={currentYearId}
          onResetSubmission={handleResetSubmission}
          onOpenForm={(userId) => {
            if (window.confirm('Open form for this student? They will have access until 7 days from now.')) {
              openFormMutation.mutate(userId);
            }
          }}
          onCloseForm={(userId) => {
            if (window.confirm('Revoke this student\'s per-student form access?')) {
              closeFormMutation.mutate(userId);
            }
          }}
          isFormClosed={isFormClosed}
        />
      )}

      {/* Returning Student Modal (Edit Enrollment) */}
      {interactionType === 'edit' && targetStudent && !isLoadingStudentDetails && (
        <ReturningStudentModal
          student={targetStudent}
          onClose={handleCloseModal}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['analytics'] });
            queryClient.invalidateQueries({ queryKey: ['students'] });
            queryClient.invalidateQueries({ queryKey: ['statistics'] });
            queryClient.invalidateQueries({ queryKey: ['enrollmentStatus'] });
            handleCloseModal();
          }}
          isArchived={false} // Editing active student
        />
      )}

      {/* Email Composer Modal */}
      <EmailComposerModal
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        templates={templates}
        preSelectedStudents={emailRecipients}
        onSend={(data) => sendBulkMutation.mutateAsync(data)}
      />
    </div>
    <QuickNoteButton tabName="Analytics" />
    </>
  );
};

export default AnalyticsTab;

