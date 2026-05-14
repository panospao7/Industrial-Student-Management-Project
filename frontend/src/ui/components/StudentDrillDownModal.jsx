import React, { useState, useMemo } from 'react';
import { X, Search, ArrowUpDown, User, Mail, Calendar, BookOpen, Folder } from 'lucide-react';
import { analyticsAPI } from '../../services/api';
import { useQuery } from '@tanstack/react-query';
import { useAcademicYear } from '../../context/AcademicYearContext';

const StudentDrillDownModal = ({ isOpen, onClose, type, entityId, entityName, yearId: propYearId, onStudentRowClick }) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');
  const { currentYearId } = useAcademicYear();
  const yearId = propYearId || currentYearId;

  // Fetch students based on type
  const { data, isLoading, error } = useQuery({
    queryKey: ['analytics', type, entityId, 'students', yearId],
    queryFn: () => {
      if (type === 'track') {
        return analyticsAPI.getStudentsForTrack(entityId, yearId);
      } else {
        return analyticsAPI.getStudentsForModule(entityId, yearId);
      }
    },
    enabled: isOpen && !!entityId,
  });

  // Memoize students to avoid dependency changes on every render
  const students = useMemo(() => data?.data || [], [data]);

  // Filter and sort students
  const filteredAndSortedStudents = useMemo(() => {
    let filtered = students;

    // Apply search filter
    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(student =>
        student.name.toLowerCase().includes(searchLower) ||
        student.email.toLowerCase().includes(searchLower)
      );
    }

    // Apply sorting
    filtered = [...filtered].sort((a, b) => {
      let aVal, bVal;

      switch (sortBy) {
        case 'name':
          aVal = a.name.toLowerCase();
          bVal = b.name.toLowerCase();
          break;
        case 'email':
          aVal = a.email.toLowerCase();
          bVal = b.email.toLowerCase();
          break;
        case 'preference_rank':
          aVal = a.preference_rank || 0;
          bVal = b.preference_rank || 0;
          break;
        case 'submitted_at':
          aVal = a.submitted_at ? new Date(a.submitted_at).getTime() : 0;
          bVal = b.submitted_at ? new Date(b.submitted_at).getTime() : 0;
          break;
        case 'track':
          aVal = (a.track_name || '').toLowerCase();
          bVal = (b.track_name || '').toLowerCase();
          break;
        case 'type':
          aVal = (a.enrollment_type || '').toLowerCase();
          bVal = (b.enrollment_type || '').toLowerCase();
          break;
        default:
          return 0;
      }

      if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return filtered;
  }, [students, search, sortBy, sortOrder]);

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'var(--color-overlay, rgba(0, 0, 0, 0.5))',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      padding: '1rem'
    }} onClick={onClose}>
      <div
        className="student-drilldown-modal"
        role="dialog"
        aria-modal="true"
        style={{
          background: 'var(--color-bg-primary)',
          borderRadius: '8px',
          width: '100%',
          maxWidth: '900px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: 'var(--shadow-md)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '1.5rem',
          borderBottom: '1px solid var(--color-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600, color: 'var(--color-text-dark)' }}>
              {type === 'track' ? <Folder size={20} style={{ display: 'inline', marginRight: '0.5rem', verticalAlign: 'middle' }} /> : <BookOpen size={20} style={{ display: 'inline', marginRight: '0.5rem', verticalAlign: 'middle' }} />}
              {entityName}
            </h2>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
              {type === 'track' ? 'Students who selected this track' : 'Students who selected this module'}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              padding: '0.5rem',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              color: 'var(--color-text-secondary)'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {/* Search and Stats */}
          <div style={{
            padding: '1rem 1.5rem',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            gap: '1rem',
            alignItems: 'center'
          }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={18} style={{
                position: 'absolute',
                left: '0.75rem',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--color-text-muted)'
              }} />
              <input
                type="text"
                placeholder="Search by name or email..."
                aria-label="Search students"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem 0.5rem 2.5rem',
                  border: '1px solid var(--color-border)',
                  borderRadius: '6px',
                  fontSize: '0.875rem'
                }}
              />
            </div>
            <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
              {filteredAndSortedStudents.length} of {students.length} student{students.length !== 1 ? 's' : ''}
            </div>
          </div>

          {/* Table - single scroll container, minWidth 0 allows flex shrink */}
          <div style={{ flex: 1, minWidth: 0, overflow: 'auto' }} className="student-drilldown-table-scroll">
            {isLoading ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                Loading students...
              </div>
            ) : error ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--color-danger)' }}>
                Error loading students: {error.message || 'Unknown error'}
              </div>
            ) : filteredAndSortedStudents.length === 0 ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                {search ? 'No students found matching your search.' : 'No students found.'}
              </div>
            ) : (
              <div className="table-responsive student-drilldown-table">
                <div className="data-table" style={{ margin: 0 }}>
                  <table>
                    <thead>
                      <tr>
                        <th style={{ cursor: 'pointer' }} onClick={() => handleSort('name')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('name'); } }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <User size={14} />
                            Name
                            {sortBy === 'name' && <ArrowUpDown size={12} />}
                          </div>
                        </th>
                        <th style={{ cursor: 'pointer' }} onClick={() => handleSort('email')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('email'); } }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <Mail size={14} />
                            Email
                            {sortBy === 'email' && <ArrowUpDown size={12} />}
                          </div>
                        </th>
                        {type === 'module' && (
                          <>
                            <th style={{ cursor: 'pointer' }} onClick={() => handleSort('track')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('track'); } }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <Folder size={14} />
                                Track
                                {sortBy === 'track' && <ArrowUpDown size={12} />}
                              </div>
                            </th>
                            <th style={{ cursor: 'pointer' }} onClick={() => handleSort('type')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('type'); } }}>
                              Type
                              {sortBy === 'type' && <ArrowUpDown size={12} />}
                            </th>
                          </>
                        )}
                        <th style={{ cursor: 'pointer' }} onClick={() => handleSort('preference_rank')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('preference_rank'); } }}>
                          Preference Rank
                          {sortBy === 'preference_rank' && <ArrowUpDown size={12} />}
                        </th>
                        <th className="hide-mobile" style={{ cursor: 'pointer' }} onClick={() => handleSort('submitted_at')} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('submitted_at'); } }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <Calendar size={14} />
                            Submitted
                            {sortBy === 'submitted_at' && <ArrowUpDown size={12} />}
                          </div>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAndSortedStudents.map((student) => (
                        <tr
                          key={student.id}
                          onClick={() => onStudentRowClick && onStudentRowClick(student)}
                          style={{ cursor: onStudentRowClick ? 'pointer' : 'default' }}
                        >
                          <td>{student.name || 'N/A'}</td>
                          <td>{student.email}</td>
                          {type === 'module' && (
                            <>
                              <td>
                                <div style={{ fontSize: '0.875rem' }}>
                                  {student.track_name || student.track_code || 'N/A'}
                                </div>
                              </td>
                              <td>
                                <span style={{
                                  padding: '0.25rem 0.75rem',
                                  background: student.enrollment_type === 'core' ? 'var(--color-info-light)' : 'var(--color-success-light)',
                                  color: student.enrollment_type === 'core' ? 'var(--color-info-dark)' : 'var(--color-success-dark)',
                                  borderRadius: '4px',
                                  fontSize: '0.75rem',
                                  fontWeight: 500,
                                  textTransform: 'uppercase'
                                }}>
                                  {student.enrollment_type || 'N/A'}
                                </span>
                              </td>
                            </>
                          )}
                          <td>
                            <span style={{
                              padding: '0.25rem 0.5rem',
                              background: 'var(--color-bg-secondary)',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 500
                            }}>
                              #{student.preference_rank || 'N/A'}
                            </span>
                          </td>
                          <td className="hide-mobile">
                            <div style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                              {student.submitted_at
                                ? new Date(student.submitted_at).toLocaleDateString()
                                : 'N/A'}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default StudentDrillDownModal;

