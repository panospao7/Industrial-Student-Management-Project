import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { Search, X, CheckCircle, AlertTriangle, RefreshCw, Upload, FileText, Download, ChevronUp, ChevronDown, MoreVertical, Eye, Settings, UserCheck, Mail, UserPlus, Plus, Trash2, Unlock, Lock } from 'lucide-react';
import { studentsAPI, emailAPI, tracksAPI, analyticsAPI } from '../../services/api'; // Added tracksAPI
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import QuickNoteButton from './QuickNoteButton';
import { useAcademicYear } from '../../context/AcademicYearContext';
import ReturningStudentModal from './ReturningStudentModal';
import StudentDetailsModal from './StudentDetailsModal';
import { EmailComposerModal } from './EmailTab';
import { StudentsTabSkeleton } from './Skeleton';
import { transformTrack } from '../../utils/transformers';

const StudentsTab = () => {
  // Props removed - component is self-contained and fetches its own data
  const queryClient = useQueryClient();
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(50);

  // Filtering and sorting state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'success', 'warning', 'destructive'
  const [trackFilter, setTrackFilter] = useState('all');
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });

  // Bulk selection
  const [selectedStudents, setSelectedStudents] = useState([]);

  // Column visibility - load from localStorage or use defaults
  const [visibleColumns, setVisibleColumns] = useState(() => {
    const saved = localStorage.getItem('studentsTable_visibleColumns');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // If parsing fails, use defaults
      }
    }
    return {
      checkbox: true,
      id: true,
      name: true,
      modules: true,
      track: true,
      active: true,
      status: true,
      actions: true
    };
  });

  // Save column preferences to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem('studentsTable_visibleColumns', JSON.stringify(visibleColumns));
  }, [visibleColumns]);

  // Quick actions menu
  const [quickActionsMenu, setQuickActionsMenu] = useState(null); // { studentId, x, y }

  // Other state
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [currentView, setCurrentView] = useState('active'); // 'active' | 'inactive' | 'archive'
  const [showReasonModal, setShowReasonModal] = useState(false);
  const [pendingToggleStudent, setPendingToggleStudent] = useState(null);
  const [inactiveReason, setInactiveReason] = useState('');
  const [selectedArchivedStudents, setSelectedArchivedStudents] = useState([]); // For bulk restore
  const [archiveYearFilter, setArchiveYearFilter] = useState('all'); // Academic year filter for archive
  const [returningStudentModal, setReturningStudentModal] = useState(null); // For returning student modal
  const [isEditModalArchived, setIsEditModalArchived] = useState(true); // true = archived student, false = active student
  const [emailModalOpen, setEmailModalOpen] = useState(false); // Email composer modal
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [addStudentMode, setAddStudentMode] = useState('single'); // 'single' | 'multi'
  const [manualStudentRows, setManualStudentRows] = useState([{ registration_number: '', first_name: '', last_name: '', email: '' }]);
  const [manualErrors, setManualErrors] = useState({});
  const [showBulkResetModal, setShowBulkResetModal] = useState(false); // mode picker for bulk reset
  const [showSingleResetModal, setShowSingleResetModal] = useState(null); // userId for single-student reset mode picker
  const [singleResetMode, setSingleResetMode] = useState('draft');
  const [bulkResetMode, setBulkResetMode] = useState('draft');
  const [includeAllArchived, setIncludeAllArchived] = useState(false); // Show all historical records (bypass 2-year retention)
  const fileInputRef = useRef(null);


  // Get academic year context for archive filtering
  const { currentYearId } = useAcademicYear();

  // Archive always fetches without a specific year filter (the backend handles retention)
  const archiveYearId = null;

  // Archived students (from previous academic years)
  // When archiveYearId is set, filter by that specific past year
  const {
    data: archivedResponse,
    isLoading: archivedLoading,
    error: archivedError,
  } = useQuery({
    queryKey: ['students', 'archive', archiveYearId, includeAllArchived],
    queryFn: () => studentsAPI.getArchived(archiveYearId, includeAllArchived),
  });

  // Fetch email templates
  const { data: emailTemplates = [] } = useQuery({
    queryKey: ['email-templates'],
    queryFn: emailAPI.getTemplates,
  });

  // Fetch enrollment status (for Open Form button visibility)
  const { data: enrollmentStatusData } = useQuery({
    queryKey: ['analytics', 'enrollment-status'],
    queryFn: () => analyticsAPI.getEnrollmentStatus(),
  });
  const isFormClosed = !(enrollmentStatusData?.data?.is_open ?? true);

  // Send bulk email mutation
  const sendBulkEmailMutation = useMutation({
    mutationFn: emailAPI.sendBulk,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['email-logs'] });
      setEmailModalOpen(false);
      alert(`${data.message}`);
    },
  });

  const getStatusText = (status) => {
    switch (status) {
      case 'success': return 'Completed';
      case 'warning': return 'Incomplete';
      case 'destructive': return 'Not Started';
      default: return 'Unknown';
    }
  };


  // Reset submission mutation
  const resetSubmissionMutation = useMutation({
    mutationFn: async ({ userId, mode }) => {
      return await studentsAPI.delete(userId, mode);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['student'] });
      setSelectedStudent(null);
      const modeLabel = data?.mode === 'draft' ? 'reverted to draft' : 'cleared completely';
      alert(`Student submission has been ${modeLabel} successfully.`);
    },
    onError: (error) => {
      alert(`Failed to reset submission: ${error.message}`);
    }
  });

  // Toggle active status mutation
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ userId, reason }) => {
      const payload = reason ? { reason } : {};
      return await studentsAPI.toggleActive(userId, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['students', 'archive'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['student'] });
      setShowReasonModal(false);
      setPendingToggleStudent(null);
      setInactiveReason('');
    },
    onError: (error) => {
      alert(`Failed to update status: ${error.message}`);
    }
  });

  // Track which student is being restored (for individual button loading state)
  const [restoringStudentId, setRestoringStudentId] = useState(null);

  // Restore student mutation
  const restoreMutation = useMutation({
    mutationFn: async (userId) => {
      setRestoringStudentId(userId);
      return await studentsAPI.restore(userId);
    },
    onSuccess: (data, userId) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['students', 'archive'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['student'] });
      setRestoringStudentId(null);
      // Also remove from selected list if it was selected
      setSelectedArchivedStudents(prev => prev.filter(id => id !== userId));
      if (data.warnings && data.warnings.length > 0) {
        alert(`Student restored, but with warnings:\n- ${data.warnings.join('\n- ')}`);
      } else {
        alert('Student restored to active status.');
      }
    },
    onError: (error) => {
      setRestoringStudentId(null);
      alert(`Failed to restore student: ${error.message}`);
    }
  });

  // Bulk restore mutation
  const bulkRestoreMutation = useMutation({
    mutationFn: async (userIds) => {
      const results = await Promise.allSettled(
        userIds.map(id => studentsAPI.restore(id))
      );
      const successes = results.filter(r => r.status === 'fulfilled').length;
      const failures = results.filter(r => r.status === 'rejected').length;
      return { successes, failures };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['students', 'archive'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['student'] });
      setSelectedArchivedStudents([]);
      alert(`Bulk restore complete: ${data.successes} succeeded, ${data.failures} failed`);
    },
    onError: (error) => {
      alert(`Bulk restore failed: ${error.message}`);
    }
  });

  // Import students mutation
  const importMutation = useMutation({
    mutationFn: async (file) => {
      return await studentsAPI.import(file);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['student'] });
      alert(`Import successful!\nImported: ${data.imported}\nSkipped: ${data.skipped}\nErrors: ${data.errors.length}`);
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    onError: (error) => {
      alert(`Import failed: ${error.message}`);
    }
  });

  // Manual add students mutation
  const manualImportMutation = useMutation({
    mutationFn: async (students) => {
      return await studentsAPI.manualImport(students);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] });
      queryClient.invalidateQueries({ queryKey: ['enrollmentStatus'] });
      alert(`Students added successfully!\n\nImported: ${data.imported}\nSkipped (already enrolled): ${data.skipped}${data.errors?.length ? `\nErrors: ${data.errors.join(', ')}` : ''}`);
      setShowAddStudentModal(false);
      setManualStudentRows([{ registration_number: '', first_name: '', last_name: '', email: '' }]);
      setManualErrors({});
    },
    onError: (error) => {
      if (error.errors) {
        setManualErrors(error.errors);
      } else {
        alert(`Failed to add students: ${error.message}`);
      }
    }
  });

  const handleUpdateProfile = async (userId, data) => {
    try {
      const result = await studentsAPI.updateProfile(userId, data);
      setSelectedStudent(prev => prev ? {
        ...prev,
        name: result.student.name,
        email: result.student.email,
        registration_number: result.student.registration_number,
      } : null);
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] });
      return result;
    } catch (error) {
      if (error.message?.includes('Student not found') || error.message?.includes('404')) {
        queryClient.invalidateQueries({ queryKey: ['students'] });
        queryClient.removeQueries({ queryKey: ['students'] });
        throw new Error('Student record not found — the data may be stale. The student list has been refreshed. Please close this modal and try again.');
      }
      throw error;
    }
  };

  const validateManualRows = () => {
    const errors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const rows = manualStudentRows.filter(r => r.registration_number || r.first_name || r.last_name || r.email);
    if (rows.length === 0) {
      errors.general = 'At least one student is required';
      return errors;
    }
    rows.forEach((row, i) => {
      if (!row.registration_number.trim()) errors[`students.${i}.registration_number`] = ['Registration number is required'];
      if (!row.first_name.trim()) errors[`students.${i}.first_name`] = ['First name is required'];
      if (!row.last_name.trim()) errors[`students.${i}.last_name`] = ['Last name is required'];
      if (!row.email.trim()) {
        errors[`students.${i}.email`] = ['Email is required'];
      } else if (!emailRegex.test(row.email.trim())) {
        errors[`students.${i}.email`] = ['Invalid email format'];
      }
    });
    return errors;
  };

  const handleManualSubmit = () => {
    const rows = manualStudentRows.filter(r => r.registration_number || r.first_name || r.last_name || r.email);
    const errors = validateManualRows();
    if (Object.keys(errors).length > 0) {
      setManualErrors(errors);
      return;
    }
    setManualErrors({});
    manualImportMutation.mutate(rows);
  };

  const openFormMutation = useMutation({
    mutationFn: (userId) => studentsAPI.openForm(userId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      alert(data?.message || 'Form opened for student.');
    },
    onError: (error) => {
      alert(`Open form failed: ${error.message}`);
    }
  });

  const handleOpenForm = (userId) => {
    if (window.confirm('Open the enrollment form for this student? They will have access to submit until 7 days from now.')) {
      openFormMutation.mutate(userId);
    }
  };

  const closeFormMutation = useMutation({
    mutationFn: (userId) => studentsAPI.closeForm(userId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      alert(data?.message || 'Form closed for student.');
    },
    onError: (error) => {
      alert(`Close form failed: ${error.message}`);
    }
  });

  const handleCloseForm = (userId) => {
    if (window.confirm('Revoke this student\'s per-student form access? They will no longer be able to submit until the form is reopened (globally or for them).')) {
      closeFormMutation.mutate(userId);
    }
  };

  const handleResetSubmission = (userId, mode) => {
    if (mode) {
      // Called with an explicit mode (from StudentDetailsModal or bulk modal)
      resetSubmissionMutation.mutate({ userId, mode });
    } else {
      // No mode given — open the picker modal
      setShowSingleResetModal(userId);
    }
  };

  const handleToggleActive = (e, student) => {
    e.stopPropagation(); // Prevent row click

    if (student.is_active) {
      // Deactivating: ask for reason
      setPendingToggleStudent(student);
      setInactiveReason('');
      setShowReasonModal(true);
    } else {
      // Reactivating: no reason required
      toggleActiveMutation.mutate({ userId: student.id, reason: null });
    }
  };

  const handleConfirmDeactivation = () => {
    if (!pendingToggleStudent) return;
    // Reason is now optional - allow deactivation without reason
    toggleActiveMutation.mutate({
      userId: pendingToggleStudent.id,
      reason: inactiveReason.trim() || null
    });
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (window.confirm(`Import students from ${file.name}?`)) {
        importMutation.mutate(file);
      } else {
        e.target.value = '';
      }
    }
  };

  // Fetch Students (Self-Contained) — request all to enable client-side filtering
  const { data: studentsData, isLoading: studentsLoading } = useQuery({
    queryKey: ['students', 'current'],
    queryFn: async () => {
      const response = await studentsAPI.getAll({ per_page: 200 });
      return response.data || [];
    },
  });

  // Fetch Tracks (Self-Contained)
  const { data: tracksData, isLoading: tracksLoading } = useQuery({
    queryKey: ['tracks'],
    queryFn: async () => {
      const response = await tracksAPI.getAll();
      return (response.data || []).map(transformTrack);
    },
  });

  const students = useMemo(() => studentsData || [], [studentsData]);
  const tracks = useMemo(() => tracksData || [], [tracksData]);
  const isLoading = studentsLoading || tracksLoading;

  // Derived lists for different views (memoized to avoid re-sorts on every render)
  const activeStudents = useMemo(() => students.filter(s => s.is_active), [students]);
  const inactiveStudents = useMemo(() => students.filter(s => !s.is_active), [students]);
  const archivedStudents = useMemo(() => archivedResponse?.data || [], [archivedResponse]);

  // Handle table sorting
  const handleSort = (key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
    // Reset to first page when sorting changes
    setCurrentPage(1);
  };

  // Handle export
  const handleExport = useCallback(async () => {
    try {
      const blob = await studentsAPI.export({
        search,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        track_id: trackFilter !== 'all' ? tracks.find(t => t.name === trackFilter)?.id : undefined
      });

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `students-export-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      alert(`Export failed: ${error.message}`);
    }
  }, [search, statusFilter, trackFilter, tracks]);

  const getPrimaryTrackColor = (trackName, fallbackColor) => {
    if (!trackName) return fallbackColor || null;
    const track = tracks.find((t) => t.name === trackName);
    // Prefer current track color from Tracks API, fall back to student.track_color from backend
    return (track && track.coreColor) || fallbackColor || null;
  };

  // Bulk actions
  const bulkActionMutation = useMutation({
    mutationFn: async ({ action, reason, mode }) => {
      return await studentsAPI.bulkAction(action, selectedStudents, reason, mode);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['student'] });
      setSelectedStudents([]);
      alert(`Bulk action completed: ${data.success_count} succeeded, ${data.error_count} failed`);
    },
    onError: (error) => {
      alert(`Bulk action failed: ${error.message}`);
    }
  });

  const closeFormBulkMutation = useMutation({
    mutationFn: (userIds) => studentsAPI.closeFormBulk(userIds),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['student'] });
      setSelectedStudents([]);
      alert(data?.message || `Form closed for ${data?.closed_count ?? 0} student(s).`);
    },
    onError: (error) => {
      alert(`Close form failed: ${error.message}`);
    }
  });

  const openFormBulkMutation = useMutation({
    mutationFn: (userIds) => studentsAPI.openFormBulk(userIds),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['statistics'] });
      queryClient.invalidateQueries({ queryKey: ['studentActivityLogs'] });
      queryClient.invalidateQueries({ queryKey: ['notes'] });
      queryClient.invalidateQueries({ queryKey: ['student'] });
      setSelectedStudents([]);
      alert(data?.message || `Form opened for ${data?.opened_count ?? 0} student(s).`);
    },
    onError: (error) => {
      alert(`Open form failed: ${error.message}`);
    }
  });

  const handleBulkAction = (action) => {
    if (selectedStudents.length === 0) return;

    if (action === 'reset') {
      setShowBulkResetModal(true);
      return;
    }

    let reason = null;
    if (action === 'deactivate') {
      reason = prompt('Enter reason for deactivation (optional):');
      if (reason === null) return; // User cancelled
    }

    if (window.confirm(`Are you sure you want to ${action} ${selectedStudents.length} student(s)?`)) {
      bulkActionMutation.mutate({ action, reason });
    }
  };

  const handleSelectAll = (checked) => {
    const currentStudents = currentView === 'active' ? activeStudents : inactiveStudents;
    if (checked) {
      setSelectedStudents(currentStudents.map(s => s.id));
    } else {
      setSelectedStudents([]);
    }
  };

  const handleSelectStudent = (studentId, checked) => {
    if (checked) {
      setSelectedStudents([...selectedStudents, studentId]);
    } else {
      setSelectedStudents(selectedStudents.filter(id => id !== studentId));
    }
  };

  // Handle quick action
  const handleQuickAction = (action, student) => {
    setQuickActionsMenu(null);

    switch (action) {
      case 'view':
        setSelectedStudent(student);
        break;
      case 'deactivate':
        if (student.is_active) {
          setPendingToggleStudent(student);
          setInactiveReason('');
          setShowReasonModal(true);
        }
        break;
      case 'activate':
        if (!student.is_active) {
          toggleActiveMutation.mutate({ userId: student.id, reason: null });
        }
        break;
      case 'reset':
        setShowSingleResetModal(student.id);
        break;
      case 'openForm':
        handleOpenForm(student.id);
        break;
      case 'closeForm':
        handleCloseForm(student.id);
        break;
      default:
        break;
    }
  };

  // Toggle column visibility
  const toggleColumn = (columnKey) => {
    setVisibleColumns(prev => ({
      ...prev,
      [columnKey]: !prev[columnKey]
    }));
  };

  // Copy to clipboard helper
  const copyToClipboard = async (text, label = 'Text') => {
    try {
      await navigator.clipboard.writeText(text);
      // Show temporary success message
      const toast = document.createElement('div');
      toast.textContent = `${label} copied to clipboard!`;
      toast.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: var(--color-success);
        color: var(--color-bg-primary);
        padding: 0.75rem 1rem;
        border-radius: 0.5rem;
        box-shadow: var(--shadow-md);
        z-index: 10000;
        font-size: 0.875rem;
        animation: slideIn 0.3s ease-out;
      `;
      document.body.appendChild(toast);
      setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease-out';
        setTimeout(() => toast.remove(), 300);
      }, 2000);
    } catch (err) {
      alert(`Failed to copy ${label.toLowerCase()}`);
    }
  };

  // Client-side sorting
  const sortedStudents = useMemo(() => {
    // Select students based on current view
    let studentsToSort;
    if (currentView === 'active') {
      studentsToSort = activeStudents;
    } else if (currentView === 'inactive') {
      studentsToSort = inactiveStudents;
    } else if (currentView === 'archive') {
      studentsToSort = archivedStudents;
    } else {
      studentsToSort = activeStudents;
    }
    return [...studentsToSort].sort((a, b) => {
      let aVal, bVal;

      switch (sortConfig.key) {
        case 'registration_number':
          aVal = a.registration_number || '';
          bVal = b.registration_number || '';
          break;
        case 'name':
          aVal = a.name || '';
          bVal = b.name || '';
          break;
        case 'track':
          aVal = a.track || 'ZZZ';
          bVal = b.track || 'ZZZ';
          break;
        case 'status':
          const statusOrder = { 'success': 1, 'warning': 2, 'destructive': 3 };
          aVal = statusOrder[a.status] || 4;
          bVal = statusOrder[b.status] || 4;
          break;
        default:
          return 0;
      }

      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [activeStudents, inactiveStudents, archivedStudents, currentView, sortConfig]);

  // Apply filters
  const filteredStudents = useMemo(() => {
    let filtered = sortedStudents;

    // Apply status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter(s => s.status === statusFilter);
    }

    // Apply track filter (case-insensitive + trimmed for robustness)
    if (trackFilter !== 'all') {
      const filterLower = trackFilter.toLowerCase().trim();
      filtered = filtered.filter(s => s.track && s.track.toLowerCase().trim() === filterLower);
    }

    // Apply search filter
    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(s =>
        (s.name && s.name.toLowerCase().includes(searchLower)) ||
        (s.email && s.email.toLowerCase().includes(searchLower)) ||
        (s.registration_number && s.registration_number.toLowerCase().includes(searchLower)) ||
        (s.id && String(s.id).toLowerCase().includes(searchLower))
      );
    }

    return filtered;
  }, [sortedStudents, statusFilter, trackFilter, search]);

  // Pagination
  const totalPages = Math.ceil(filteredStudents.length / perPage);
  const startIndex = (currentPage - 1) * perPage;
  const endIndex = startIndex + perPage;
  const paginatedStudents = filteredStudents.slice(startIndex, endIndex);

  // Get current students list for display
  const displayStudents = paginatedStudents;
  const allSelected = displayStudents.length > 0 && selectedStudents.length === displayStudents.length &&
    displayStudents.every(s => selectedStudents.includes(s.id));
  const someSelected = selectedStudents.length > 0 && !allSelected;

  // Keep selectedStudent in sync with latest data (handles persistent cache refresh after DB reseed)
  useEffect(() => {
    if (!selectedStudent) return;
    const allStudents = [...(students || []), ...(archivedStudents || [])];
    const fresh = allStudents.find(s => s.id === selectedStudent.id);
    if (fresh && fresh !== selectedStudent) {
      setSelectedStudent(fresh);
    }
  }, [students, archivedStudents]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, trackFilter, search, currentView]);

  // Keyboard shortcuts for modal
  useEffect(() => {
    if (!selectedStudent) return;

    const handleKeyDown = (e) => {
      // Close modal on Escape
      if (e.key === 'Escape') {
        setSelectedStudent(null);
      }

      // Navigate between students with arrow keys (only if modal is open)
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const currentIndex = filteredStudents.findIndex(s => s.id === selectedStudent.id);
        if (currentIndex === -1) return;

        let nextIndex;
        if (e.key === 'ArrowDown') {
          nextIndex = currentIndex < filteredStudents.length - 1 ? currentIndex + 1 : 0;
        } else {
          nextIndex = currentIndex > 0 ? currentIndex - 1 : filteredStudents.length - 1;
        }

        if (filteredStudents[nextIndex]) {
          setSelectedStudent(filteredStudents[nextIndex]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedStudent, filteredStudents]);

  // Close quick actions menu when clicking outside
  useEffect(() => {
    if (!quickActionsMenu) return;

    const handleClickOutside = (e) => {
      if (!e.target.closest('.quick-actions-menu') && !e.target.closest('.quick-actions-trigger')) {
        setQuickActionsMenu(null);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [quickActionsMenu]);

  // Global keyboard shortcuts (not modal-specific)
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't trigger shortcuts when typing in inputs or modals are open
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || selectedStudent) {
        return;
      }

      // Ctrl+F or Cmd+F: Focus search input
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault();
        const searchInput = document.querySelector('.search-input');
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }

      // Ctrl+E or Cmd+E: Export
      if ((e.ctrlKey || e.metaKey) && e.key === 'e') {
        e.preventDefault();
        handleExport();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedStudent, handleExport]);

  if (isLoading) return <StudentsTabSkeleton />;

  return (
    <>
      <div className='tab-content'>
        <div className='tab-header students-header'>
          <div>
            <h2>Student Enrollments</h2>
            <div className="students-status-filters">
              <button
                className={`subtab-button ${currentView === 'active' ? 'active' : ''}`}
                onClick={() => { setCurrentView('active'); setStatusFilter('all'); setTrackFilter('all'); setSearch(''); }}
              >
                Active ({activeStudents.length})
              </button>
              <button
                className={`subtab-button ${currentView === 'inactive' ? 'active' : ''}`}
                onClick={() => { setCurrentView('inactive'); setStatusFilter('all'); setTrackFilter('all'); setSearch(''); }}
              >
                Inactive ({inactiveStudents.length})
              </button>
              <button
                className={`subtab-button ${currentView === 'archive' ? 'active' : ''}`}
                onClick={() => { setCurrentView('archive'); setStatusFilter('all'); setTrackFilter('all'); setSearch(''); }}
              >
                Archive ({archivedStudents.length})
              </button>
            </div>
          </div>
          <div className="actions students-actions">
            {/* Column Visibility Toggle */}
            <div style={{ position: 'relative' }}>
              <button
                className="btn btn-secondary"
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  setQuickActionsMenu(quickActionsMenu?.studentId === 'columns' ? null : {
                    studentId: 'columns',
                    x: rect.right,
                    y: rect.bottom
                  });
                }}
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              >
                <Settings size={16} />
                Columns
              </button>
              {quickActionsMenu?.studentId === 'columns' && (
                <div
                  className="quick-actions-menu"
                  role="menu"
                  style={{
                    position: 'fixed',
                    top: `${quickActionsMenu.y + 4}px`,
                    right: `${window.innerWidth - quickActionsMenu.x + 4}px`,
                    background: 'white',
                    border: '1px solid var(--color-border)',
                    borderRadius: '0.5rem',
                    boxShadow: 'var(--shadow-md)',
                    zIndex: 1000,
                    minWidth: '200px',
                    padding: '0.5rem',
                    maxHeight: '400px',
                    overflowY: 'auto'
                  }}
                >
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--color-text-secondary)', padding: '0.5rem', borderBottom: '1px solid var(--color-border)', marginBottom: '0.5rem' }}>
                    Show/Hide Columns
                  </div>
                  {Object.entries({
                    checkbox: 'Checkbox',
                    id: 'Reg. Number',
                    name: 'Name',
                    modules: 'Modules Selected',
                    track: 'Track',
                    active: 'Active',
                    status: 'Status',
                    actions: 'Actions'
                  }).map(([key, label]) => (
                    <label
                      key={key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.5rem',
                        cursor: 'pointer',
                        borderRadius: '4px',
                        fontSize: '0.875rem'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--color-bg-secondary)'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                      <input
                        type="checkbox"
                        checked={visibleColumns[key]}
                        onChange={() => toggleColumn(key)}
                        style={{ cursor: 'pointer' }}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <input
              type="file"
              ref={fileInputRef}
              aria-label="Upload CSV file"
              style={{ display: 'none' }}
              accept=".csv,.txt"
              onChange={handleFileChange}
            />
            <button
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              onClick={() => { setShowAddStudentModal(true); setAddStudentMode('single'); setManualStudentRows([{ registration_number: '', first_name: '', last_name: '', email: '' }]); setManualErrors({}); }}
            >
              <UserPlus size={16} />
              Add Students
            </button>
            <button
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              onClick={() => fileInputRef.current.click()}
              disabled={importMutation.isPending}
            >
              <Upload size={16} />
              {importMutation.isPending ? 'Importing...' : 'Import CSV'}
            </button>
            <button
              className="btn btn-secondary"
              onClick={handleExport}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
              <Download size={16} />
              Export CSV
            </button>
            {currentView === 'archive' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                <div
                  role="switch"
                  aria-checked={includeAllArchived}
                  tabIndex={0}
                  onClick={() => setIncludeAllArchived(v => !v)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIncludeAllArchived(v => !v); } }}
                  style={{
                    width: '36px', height: '20px', borderRadius: '10px', position: 'relative', cursor: 'pointer',
                    backgroundColor: includeAllArchived ? 'var(--color-info)' : 'var(--color-border)',
                    transition: 'background-color 0.2s',
                    flexShrink: 0,
                  }}
                >
                  <div style={{
                    position: 'absolute', top: '2px',
                    left: includeAllArchived ? '18px' : '2px',
                    width: '16px', height: '16px', borderRadius: '50%',
                    backgroundColor: 'white',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                    transition: 'left 0.2s',
                  }} />
                </div>
                All historical records
              </label>
            )}
          </div>
        </div>

        <div className='search-filters'>
          <div className='search-bar'>
            <Search className='search-icon' />
            <input
              placeholder='Search student by name or code'
              aria-label="Search students"
              className='search-input'
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {/* Show different filters based on view */}
          {currentView !== 'archive' ? (
            <>
              <select
                className='filter-select'
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{ minWidth: '150px' }}
              >
                <option value='all'>All Statuses</option>
                <option value='success'>Completed</option>
                <option value='warning'>Incomplete</option>
                <option value='destructive'>Not Started</option>
              </select>
              <select
                className='filter-select'
                aria-label="Filter by track"
                value={trackFilter}
                onChange={(e) => setTrackFilter(e.target.value)}
              >
                <option value='all'>All tracks</option>
                {tracks.map(track => (
                  <option key={track.id} value={track.name}>{track.name}</option>
                ))}
              </select>
            </>
          ) : (
            <select
              className='filter-select'
              value={archiveYearFilter}
              onChange={(e) => setArchiveYearFilter(e.target.value)}
              style={{ minWidth: '180px' }}
            >
              <option value='all'>All Academic Years</option>
              {/* Get unique years from archived students */}
              {[...new Set(archivedStudents.map(s => s.academic_year).filter(Boolean))].sort().reverse().map(year => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          )}
        </div>

        {/* Bulk Actions Bar */}
        {selectedStudents.length > 0 && (
          <div className="bulk-actions-bar" style={{
            background: 'white',
            border: '1px solid var(--color-border)',
            borderRadius: '0.5rem',
            padding: '0.75rem 1rem',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <span style={{ fontWeight: 500, color: 'var(--color-text-dark)' }}>
              {selectedStudents.length} student{selectedStudents.length !== 1 ? 's' : ''} selected
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                className="btn btn-secondary"
                onClick={() => handleBulkAction('activate')}
                disabled={bulkActionMutation.isPending}
                style={{ fontSize: '0.875rem', padding: '0.5rem 1rem' }}
              >
                Activate
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => handleBulkAction('deactivate')}
                disabled={bulkActionMutation.isPending}
                style={{ fontSize: '0.875rem', padding: '0.5rem 1rem' }}
              >
                Deactivate
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => handleBulkAction('reset')}
                disabled={bulkActionMutation.isPending}
                style={{ fontSize: '0.875rem', padding: '0.5rem 1rem' }}
              >
                Reset Submissions
              </button>
              {currentView !== 'archive' && (
                <>
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      const pool = currentView === 'active' ? activeStudents : currentView === 'inactive' ? inactiveStudents : [];
                      const eligible = isFormClosed
                        ? selectedStudents
                        : selectedStudents.filter(id => pool.find(s => s.id === id)?.has_form_closed_override);
                      if (eligible.length === 0) {
                        alert(isFormClosed ? 'No eligible students.' : 'None of the selected students have a close override to revoke.');
                        return;
                      }
                      const msg = isFormClosed
                        ? `Open form for ${eligible.length} selected student(s)? They will have access until 7 days from now.`
                        : `Revoke close override for ${eligible.length} selected student(s)?`;
                      if (window.confirm(msg)) {
                        openFormBulkMutation.mutate(eligible);
                      }
                    }}
                    disabled={openFormBulkMutation.isPending}
                    style={{ fontSize: '0.875rem', padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    <Unlock size={14} />
                    Open Form for Selected
                  </button>
                  {(() => {
                    const pool = currentView === 'active' ? activeStudents : currentView === 'inactive' ? inactiveStudents : [];
                    const eligible = isFormClosed
                      ? selectedStudents.filter(id => pool.find(s => s.id === id)?.has_form_override)
                      : selectedStudents;
                    return eligible.length > 0 && (
                      <button
                        className="btn btn-secondary"
                        onClick={() => {
                          const msg = isFormClosed
                            ? `Revoke per-student form access for ${eligible.length} selected student(s)?`
                            : `Close form for ${eligible.length} selected student(s)? They will lose access until 7 days from now.`;
                          if (window.confirm(msg)) {
                            closeFormBulkMutation.mutate(eligible);
                          }
                        }}
                        disabled={closeFormBulkMutation.isPending}
                        style={{ fontSize: '0.875rem', padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                      >
                        <Lock size={14} />
                        Close Form for Selected ({eligible.length})
                      </button>
                    );
                  })()}
                </>
              )}
              <button
                className="btn"
                onClick={() => setEmailModalOpen(true)}
                style={{
                  fontSize: '0.875rem',
                  padding: '0.5rem 1rem',
                  background: 'var(--color-info)',
                  color: 'var(--color-bg-primary)',
                  border: 'none',
                  borderRadius: '0.375rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  cursor: 'pointer'
                }}
              >
                <Mail size={14} />
                Email Selected
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setSelectedStudents([]);
                }}
                style={{ fontSize: '0.875rem', padding: '0.5rem 1rem' }}
              >
                Clear Selection
              </button>
            </div>
          </div>
        )}

        {/* Loading Skeleton */}
        {students.length === 0 && !studentsLoading && (
          <div className="empty-state" style={{
            background: 'white',
            border: '1px solid var(--color-border)',
            borderRadius: '0.5rem',
            padding: '3rem',
            textAlign: 'center'
          }}>
            <FileText size={48} style={{ color: 'var(--color-text-muted)', marginBottom: '1rem' }} />
            <h3 style={{ fontSize: '1.125rem', fontWeight: 600, color: 'var(--color-text-dark)', marginBottom: '0.5rem' }}>
              No students found
            </h3>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>
              {search || statusFilter !== 'all' || trackFilter !== 'all'
                ? 'Try adjusting your filters or search terms'
                : 'No students have been enrolled yet'}
            </p>
          </div>
        )}

        {/* Loading State */}
        {studentsLoading && (
          <div className="loading-skeleton" style={{
            background: 'white',
            border: '1px solid var(--color-border)',
            borderRadius: '0.5rem',
            padding: '1rem'
          }}>
            {[...Array(5)].map((_, i) => (
              <div key={i} style={{
                height: '48px',
                background: 'var(--color-bg-secondary)',
                borderRadius: '0.375rem',
                marginBottom: '0.5rem',
                animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite'
              }} />
            ))}
          </div>
        )}

        {currentView !== 'archive' && !studentsLoading && displayStudents.length > 0 && (
          <>
            <div className="table-responsive">
            <div className='data-table'>
              <table>
                <thead>
                  <tr>
                    {visibleColumns.checkbox && (
                      <th className="hide-mobile" style={{ width: '40px', padding: '0.75rem 0.5rem' }}>
                        <input
                          type="checkbox"
                          aria-label="Select all students"
                          checked={allSelected}
                          ref={(input) => {
                            if (input) input.indeterminate = someSelected;
                          }}
                          onChange={(e) => handleSelectAll(e.target.checked)}
                          style={{ cursor: 'pointer' }}
                        />
                      </th>
                    )}
                    {visibleColumns.id && (
                      <th
                        className="hide-mobile"
                        style={{ cursor: 'pointer', userSelect: 'none' }}
                        onClick={() => handleSort('registration_number')}
                        role="columnheader"
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('registration_number'); } }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          Reg. Number
                          {sortConfig.key === 'registration_number' && (
                            sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />
                          )}
                        </div>
                      </th>
                    )}
                    {visibleColumns.name && (
                      <th
                        style={{ cursor: 'pointer', userSelect: 'none' }}
                        onClick={() => handleSort('name')}
                        role="columnheader"
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('name'); } }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          Name
                          {sortConfig.key === 'name' && (
                            sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />
                          )}
                        </div>
                      </th>
                    )}
                    {visibleColumns.modules && <th className="hide-mobile">Modules Selected</th>}
                    {visibleColumns.track && (
                      <th
                        style={{ cursor: 'pointer', userSelect: 'none' }}
                        onClick={() => handleSort('track')}
                        role="columnheader"
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('track'); } }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          Track
                          {sortConfig.key === 'track' && (
                            sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />
                          )}
                        </div>
                      </th>
                    )}
                    {visibleColumns.active && <th className="hide-mobile">Active</th>}
                    {visibleColumns.status && (
                      <th
                        style={{ cursor: 'pointer', userSelect: 'none' }}
                        onClick={() => handleSort('status')}
                        role="columnheader"
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSort('status'); } }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          Status
                          {sortConfig.key === 'status' && (
                            sortConfig.direction === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />
                          )}
                        </div>
                      </th>
                    )}
                    {currentView === 'inactive' && <th className="hide-mobile">Inactive Reason</th>}
                    {visibleColumns.actions && <th style={{ width: '50px' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {displayStudents.map((student, index) => {
                    const isSelected = selectedStudents.includes(student.id);
                    return (
                      <tr
                        key={index}
                        onClick={() => setSelectedStudent(student)}
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedStudent(student); } }}
                        style={{
                          cursor: 'pointer',
                          opacity: student.is_active ? 1 : 0.6,
                          backgroundColor: isSelected ? 'var(--color-selected-row)' : 'transparent'
                        }}
                        className={isSelected ? 'selected' : ''}
                      >
                        {visibleColumns.checkbox && (
                          <td className="hide-mobile" onClick={(e) => e.stopPropagation()} style={{ padding: '0.75rem 0.5rem' }}>
                            <input
                              type="checkbox"
                              aria-label={`Select ${student.first_name} ${student.last_name}`}
                              checked={isSelected}
                              onChange={(e) => {
                                e.stopPropagation();
                                handleSelectStudent(student.id, e.target.checked);
                              }}
                              style={{ cursor: 'pointer' }}
                            />
                          </td>
                        )}
                        {visibleColumns.id && <td className="hide-mobile">{student.registration_number || '—'}</td>}
                        {visibleColumns.name && (
                          <td>
                            <div className='student-info'>
                              <div className='student-name'>{student.name}</div>
                              <div className='student-email hide-mobile'>{student.email}</div>
                            </div>
                          </td>
                        )}
                        {visibleColumns.modules && <td className="hide-mobile">{student.modulesSelected}</td>}
                        {visibleColumns.track && (
                          <td>
                            {student.track === 'N/A' ? (
                              <span className='na-text'>N/A</span>
                            ) : (
                              (() => {
                                const primaryColor = getPrimaryTrackColor(student.track, student.track_color);
                                const bg = primaryColor ? `${primaryColor}20` : undefined;
                                const border = primaryColor ? `${primaryColor}40` : undefined;
                                return (
                                  <span
                                    className='track-badge'
                                    style={{
                                      backgroundColor: bg,
                                      color: primaryColor || undefined,
                                      borderColor: border,
                                      fontWeight: 500,
                                      padding: '0.25rem 0.5rem',
                                      borderRadius: '0.25rem',
                                      display: 'inline-block',
                                      textAlign: 'center',
                                    }}
                                  >
                                    {student.track}
                                  </span>
                                );
                              })()
                            )}
                          </td>
                        )}
                        {visibleColumns.active && (
                          <td className="hide-mobile" onClick={(e) => e.stopPropagation()}>
                            <label className="switch" style={{ position: 'relative', display: 'inline-block', width: '34px', height: '20px' }}>
                              <input
                                type="checkbox"
                                checked={student.is_active}
                                onChange={(e) => handleToggleActive(e, student)}
                                style={{ opacity: 0, width: 0, height: 0 }}
                              />
                              <span className="slider round" style={{
                                position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
                                backgroundColor: student.is_active ? 'var(--color-info-dark)' : 'var(--color-text-muted)',
                                transition: '.4s', borderRadius: '34px'
                              }}>
                                <span style={{
                                  position: 'absolute', content: "", height: '14px', width: '14px', left: '3px', bottom: '3px',
                                  backgroundColor: 'white', transition: '.4s', borderRadius: '50%',
                                  transform: student.is_active ? 'translateX(14px)' : 'translateX(0)'
                                }} />
                              </span>
                            </label>
                          </td>
                        )}
                        {visibleColumns.status && (
                          <td>
                            <span className={'status-badge ' + student.status}>
                              {getStatusText(student.status)}
                            </span>
                          </td>
                        )}
                        {currentView === 'inactive' && (
                          <td className="hide-mobile">
                            {student.inactive_reason ? (
                              <div style={{
                                maxWidth: '300px',
                                fontSize: '0.875rem',
                                color: 'var(--color-text-dark)',
                                lineHeight: '1.4'
                              }}>
                                <div style={{
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  gap: '0.5rem'
                                }}>
                                  <AlertTriangle
                                    size={16}
                                    style={{
                                      color: 'var(--color-warning)',
                                      flexShrink: 0,
                                      marginTop: '2px'
                                    }}
                                  />
                                  <span style={{ wordBreak: 'break-word' }}>
                                    {student.inactive_reason}
                                  </span>
                                </div>
                                {student.inactive_at && (
                                  <div style={{
                                    fontSize: '0.75rem',
                                    color: 'var(--color-text-muted)',
                                    marginTop: '0.25rem',
                                    marginLeft: '1.5rem'
                                  }}>
                                    {new Date(student.inactive_at).toLocaleDateString()}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className='na-text' style={{ fontSize: '0.875rem' }}>
                                No reason provided
                              </span>
                            )}
                          </td>
                        )}
                        {visibleColumns.actions && (
                          <td onClick={(e) => e.stopPropagation()} style={{ position: 'relative' }}>
                            <button
                              className="quick-actions-trigger"
                              aria-label="Student actions"
                              onClick={(e) => {
                                e.stopPropagation();
                                const rect = e.currentTarget.getBoundingClientRect();
                                setQuickActionsMenu({
                                  studentId: student.id,
                                  x: rect.right,
                                  y: rect.bottom,
                                  rectTop: rect.top
                                });
                              }}
                              style={{
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                padding: '0.25rem',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: '4px',
                                transition: 'background-color 0.2s'
                              }}
                              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--color-bg-secondary)'}
                              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                            >
                              <MoreVertical size={18} style={{ color: 'var(--color-text-secondary)' }} />
                            </button>
                            {quickActionsMenu?.studentId === student.id && (() => {
                              const menuHeight = 220;
                              const fitsBelow = window.innerHeight - quickActionsMenu.y > menuHeight;
                              return (
                              <div
                                className="quick-actions-menu"
                                role="menu"
                                style={{
                                  position: 'fixed',
                                  ...(fitsBelow
                                    ? { top: `${quickActionsMenu.y + 4}px` }
                                    : { bottom: `${window.innerHeight - (quickActionsMenu.rectTop ?? quickActionsMenu.y - 20) + 4}px` }),
                                  left: `${Math.max(16, Math.min(quickActionsMenu.x - 150, window.innerWidth - 200))}px`,
                                  background: 'white',
                                  border: '1px solid var(--color-border)',
                                  borderRadius: '0.5rem',
                                  boxShadow: 'var(--shadow-md)',
                                  zIndex: 1000,
                                  minWidth: '150px',
                                  padding: '0.25rem'
                                }}
                              >
                                <button
                                  onClick={() => handleQuickAction('view', student)}
                                  style={{
                                    width: '100%',
                                    textAlign: 'left',
                                    padding: '0.5rem 0.75rem',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    fontSize: '0.875rem',
                                    color: 'var(--color-text-dark)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    borderRadius: '4px'
                                  }}
                                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--color-bg-secondary)'}
                                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                >
                                  <Eye size={16} />
                                  View Details
                                </button>
                                <button
                                  onClick={() => {
                                    setQuickActionsMenu(null);
                                    setReturningStudentModal(student);
                                    setIsEditModalArchived(false);
                                  }}
                                  style={{
                                    width: '100%',
                                    textAlign: 'left',
                                    padding: '0.5rem 0.75rem',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    fontSize: '0.875rem',
                                    color: 'var(--color-info)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    borderRadius: '4px'
                                  }}
                                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--color-info-light)'}
                                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                >
                                  <Settings size={16} />
                                  Edit Enrollment
                                </button>
                                {currentView !== 'archive' && (
                                  (isFormClosed && student.has_form_override) || (!isFormClosed && !student.has_form_closed_override) ? (
                                    <button
                                      onClick={() => handleQuickAction('closeForm', student)}
                                      style={{
                                        width: '100%',
                                        textAlign: 'left',
                                        padding: '0.5rem 0.75rem',
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        fontSize: '0.875rem',
                                        color: 'var(--color-warning-text)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.5rem',
                                        borderRadius: '4px'
                                      }}
                                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--color-warning-bg)'}
                                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                    >
                                      <Lock size={16} />
                                      Close Form
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() => handleQuickAction('openForm', student)}
                                      style={{
                                        width: '100%',
                                        textAlign: 'left',
                                        padding: '0.5rem 0.75rem',
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        fontSize: '0.875rem',
                                        color: 'var(--color-info)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.5rem',
                                        borderRadius: '4px'
                                      }}
                                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--color-info-light)'}
                                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                    >
                                      <Unlock size={16} />
                                      Open Form
                                    </button>
                                  )
                                )}
                                {
                                  student.is_active ? (
                                    <button
                                      onClick={() => handleQuickAction('deactivate', student)}
                                      style={{
                                        width: '100%',
                                        textAlign: 'left',
                                        padding: '0.5rem 0.75rem',
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        fontSize: '0.875rem',
                                        color: 'var(--color-danger)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.5rem',
                                        borderRadius: '4px'
                                      }}
                                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--color-danger-light)'}
                                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                    >
                                      <AlertTriangle size={16} />
                                      Deactivate
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() => handleQuickAction('activate', student)}
                                      style={{
                                        width: '100%',
                                        textAlign: 'left',
                                        padding: '0.5rem 0.75rem',
                                        background: 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        fontSize: '0.875rem',
                                        color: 'var(--color-success)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.5rem',
                                        borderRadius: '4px'
                                      }}
                                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--color-success-light)'}
                                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                    >
                                      <CheckCircle size={16} />
                                      Activate
                                    </button>
                                  )
                                }
                                <button
                                  onClick={() => handleQuickAction('reset', student)}
                                  style={{
                                    width: '100%',
                                    textAlign: 'left',
                                    padding: '0.5rem 0.75rem',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    fontSize: '0.875rem',
                                    color: 'var(--color-danger)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    borderRadius: '4px',
                                    borderTop: '1px solid var(--color-border)',
                                    marginTop: '0.25rem',
                                    paddingTop: '0.75rem'
                                  }}
                                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--color-danger-light)'}
                                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                >
                                  <RefreshCw size={16} />
                                  Reset Submission
                                </button>
                              </div>
                            );})()}
                          </td >
                        )}
                      </tr >
                    );
                  })}
                </tbody >
              </table >
            </div >
            </div>

            {/* Pagination */}
            {
              totalPages > 1 && (
                <div className="pagination" style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '1rem',
                  background: 'white',
                  border: '1px solid var(--color-border)',
                  borderTop: 'none',
                  borderBottomLeftRadius: '0.5rem',
                  borderBottomRightRadius: '0.5rem',
                  marginTop: '-1px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                    <span>Showing {startIndex + 1} to {Math.min(endIndex, filteredStudents.length)} of {filteredStudents.length} students</span>
                    <select
                      value={perPage}
                      aria-label="Rows per page"
                      onChange={(e) => {
                        setPerPage(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      style={{
                        padding: '0.25rem 0.5rem',
                        border: '1px solid var(--color-border)',
                        borderRadius: '0.375rem',
                        fontSize: '0.875rem',
                        marginLeft: '0.5rem',
                        background: 'white',
                        cursor: 'pointer'
                      }}
                    >
                      <option value={25}>25 per page</option>
                      <option value={50}>50 per page</option>
                      <option value={100}>100 per page</option>
                      <option value={200}>200 per page</option>
                    </select>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button
                      className="btn btn-secondary"
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      style={{
                        padding: '0.5rem 1rem',
                        fontSize: '0.875rem',
                        opacity: currentPage === 1 ? 0.5 : 1,
                        cursor: currentPage === 1 ? 'not-allowed' : 'pointer'
                      }}
                    >
                      Previous
                    </button>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      fontSize: '0.875rem',
                      color: 'var(--color-text-dark)'
                    }}>
                      {[...Array(Math.min(5, totalPages))].map((_, i) => {
                        let pageNum;
                        if (totalPages <= 5) {
                          pageNum = i + 1;
                        } else if (currentPage <= 3) {
                          pageNum = i + 1;
                        } else if (currentPage >= totalPages - 2) {
                          pageNum = totalPages - 4 + i;
                        } else {
                          pageNum = currentPage - 2 + i;
                        }

                        return (
                          <button
                            key={pageNum}
                            onClick={() => setCurrentPage(pageNum)}
                            className={currentPage === pageNum ? 'btn btn-primary' : 'btn btn-secondary'}
                            style={{
                              minWidth: '2rem',
                              padding: '0.5rem',
                              fontSize: '0.875rem'
                            }}
                          >
                            {pageNum}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      className="btn btn-secondary"
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      style={{
                        padding: '0.5rem 1rem',
                        fontSize: '0.875rem',
                        opacity: currentPage === totalPages ? 0.5 : 1,
                        cursor: currentPage === totalPages ? 'not-allowed' : 'pointer'
                      }}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )
            }
          </>
        )}

        {/* Archive Students Table - Only show when in archive view */}
        {
          currentView === 'archive' && (
            <div className="table-responsive archive-table-fit students-archive">
            <div className='data-table'>
              {archivedLoading && (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>Loading archived students...</div>
              )}
              {archivedError && (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-danger-dark)' }}>
                  Failed to load archived students: {archivedError.message}
                </div>
              )}
              {!archivedLoading && !archivedError && (
                <>
                  {/* Bulk Actions Bar for Archive */}
                  {selectedArchivedStudents.length > 0 && (
                    <div className="bulk-actions-bar" style={{
                      background: 'white',
                      border: '1px solid var(--color-border)',
                      borderRadius: '0.5rem',
                      padding: '0.75rem 1rem',
                      marginBottom: '1rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '1rem'
                    }}>
                      <span style={{ fontWeight: 500, color: 'var(--color-text-dark)' }}>
                        {selectedArchivedStudents.length} student{selectedArchivedStudents.length !== 1 ? 's' : ''} selected
                      </span>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          className="btn btn-primary"
                          onClick={() => {
                            if (window.confirm(`Are you sure you want to restore ${selectedArchivedStudents.length} student(s)?`)) {
                              bulkRestoreMutation.mutate(selectedArchivedStudents);
                            }
                          }}
                          disabled={bulkRestoreMutation.isPending}
                          style={{ fontSize: '0.875rem', padding: '0.5rem 1rem' }}
                        >
                          {bulkRestoreMutation.isPending ? 'Restoring...' : 'Restore Selected'}
                        </button>
                        <button
                          className="btn btn-secondary"
                          onClick={() => setSelectedArchivedStudents([])}
                          style={{ fontSize: '0.875rem', padding: '0.5rem 1rem' }}
                        >
                          Clear Selection
                        </button>
                      </div>
                    </div>
                  )}
                  <table>
                    <thead>
                      <tr>
                        <th style={{ width: '40px', padding: '0.75rem 0.5rem' }}>
                          <input
                            type="checkbox"
                            checked={
                              archivedStudents
                                .filter(s => archiveYearFilter === 'all' || s.academic_year === archiveYearFilter)
                                .length > 0 &&
                              archivedStudents
                                .filter(s => archiveYearFilter === 'all' || s.academic_year === archiveYearFilter)
                                .every(s => selectedArchivedStudents.includes(s.id))
                            }
                            onChange={(e) => {
                              const filtered = archivedStudents.filter(s => archiveYearFilter === 'all' || s.academic_year === archiveYearFilter);
                              if (e.target.checked) {
                                setSelectedArchivedStudents(filtered.map(s => s.id));
                              } else {
                                setSelectedArchivedStudents([]);
                              }
                            }}
                            style={{ cursor: 'pointer' }}
                          />
                        </th>
                        <th className="hide-mobile">Reg. Number</th>
                        <th>Name</th>
                        <th>Academic Year</th>
                        <th className="hide-mobile">Inactive Reason</th>
                        <th className="hide-mobile">Archived / Last Active</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {archivedStudents
                        .filter(s => archiveYearFilter === 'all' || s.academic_year === archiveYearFilter)
                        .map((student, index) => (
                          <tr
                            key={index}
                            className="hover:bg-gray-50"
                            onClick={() => setSelectedStudent(student)}
                            tabIndex={0}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedStudent(student); } }}
                            style={{ cursor: 'pointer' }}
                          >
                            <td style={{ padding: '0.75rem 0.5rem' }} onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={selectedArchivedStudents.includes(student.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedArchivedStudents([...selectedArchivedStudents, student.id]);
                                  } else {
                                    setSelectedArchivedStudents(selectedArchivedStudents.filter(id => id !== student.id));
                                  }
                                }}
                                style={{ cursor: 'pointer' }}
                              />
                            </td>
                            <td className="hide-mobile">{student.registration_number || '—'}</td>
                            <td>
                              <div className='student-info'>
                                <div className='student-name'>{student.name}</div>
                                <div className='student-email hide-mobile'>{student.email}</div>
                              </div>
                            </td>
                            <td>{student.academic_year}</td>
                            <td className="hide-mobile" style={{ maxWidth: '260px' }}>
                              {student.inactive_reason || <span className='na-text'>N/A</span>}
                            </td>
                            <td className="hide-mobile">
                              {student.archived_at
                                ? new Date(student.archived_at).toLocaleDateString()
                                : (student.inactive_at
                                  ? new Date(student.inactive_at).toLocaleDateString()
                                  : 'N/A')}
                            </td>
                            <td onClick={(e) => e.stopPropagation()} style={{ display: 'flex', gap: '0.5rem' }}>
                              <button
                                className="btn btn-secondary"
                                style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                                onClick={() => {
                                  setReturningStudentModal(student);
                                  setIsEditModalArchived(true);
                                }}
                                title="Check compatibility and assign selections"
                              >
                                <UserCheck size={14} />
                                Manage
                              </button>
                              <button
                                className="btn btn-primary"
                                style={{ fontSize: '0.8rem', padding: '0.35rem 0.75rem' }}
                                onClick={() => restoreMutation.mutate(student.id)}
                                disabled={restoringStudentId === student.id}
                              >
                                {restoringStudentId === student.id ? 'Restoring...' : 'Restore'}
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                  {archivedStudents.filter(s => archiveYearFilter === 'all' || s.academic_year === archiveYearFilter).length === 0 && (
                    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                      {archiveYearFilter === 'all'
                        ? 'No archived students found.'
                        : `No archived students for ${archiveYearFilter}.`}
                    </div>
                  )}
                </>
              )}
            </div>
            </div>
          )
        }

        {/* Student Details Modal - use student from current list so Open/Close form updates reflect immediately */}
        {
          selectedStudent && (
            <StudentDetailsModal
              student={students.find(s => s.id === selectedStudent.id) || selectedStudent}
              onClose={() => {
                setSelectedStudent(null);
              }}
              currentYearId={currentYearId}
              onResetSubmission={handleResetSubmission}
              onOpenForm={handleOpenForm}
              onCloseForm={handleCloseForm}
              isFormClosed={isFormClosed}
              onCopy={copyToClipboard}
              onUpdateProfile={handleUpdateProfile}
            />
          )
        }

        {/* Returning Student Modal */}
        {
          returningStudentModal && (
            <ReturningStudentModal
              student={returningStudentModal}
              isArchived={isEditModalArchived}
              onClose={() => setReturningStudentModal(null)}
              onSuccess={() => {
                queryClient.invalidateQueries({ queryKey: ['students'] });
                queryClient.invalidateQueries({ queryKey: ['students', 'archive'] });
              }}
            />
          )
        }

        {/* Deactivation Reason Modal */}
        {
          showReasonModal && pendingToggleStudent && (
            <div className="modal-overlay" onClick={() => {
              setShowReasonModal(false);
              setInactiveReason('');
            }}>
              <div className="modal-content" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()} style={{ maxWidth: '520px' }}>
                <div className="modal-header" style={{ position: 'relative', paddingBottom: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
                    <div style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '50%',
                      background: 'var(--color-danger-light)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <AlertTriangle size={20} style={{ color: 'var(--color-danger)' }} />
                    </div>
                    <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600, color: 'var(--color-text-dark)' }}>
                      Deactivate Student
                    </h3>
                  </div>
                  <button
                    className="close-button"
                    onClick={() => {
                      setShowReasonModal(false);
                      setInactiveReason('');
                    }}
                    style={{
                      position: 'absolute',
                      top: '0.5rem',
                      right: '0.5rem',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '0.5rem',
                      borderRadius: '0.375rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--color-text-secondary)',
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
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="modal-body" style={{ padding: '0 1.5rem 1.5rem' }}>
                  <div style={{
                    background: 'var(--color-danger-light)',
                    border: '1px solid var(--color-danger-border)',
                    borderRadius: '0.5rem',
                    padding: '0.75rem',
                    marginBottom: '1.5rem'
                  }}>
                    <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--color-danger-dark)', lineHeight: '1.5' }}>
                      You are about to deactivate <strong style={{ color: 'var(--color-text-dark)' }}>{pendingToggleStudent.name}</strong>.
                      This action will mark the student as inactive.
                    </p>
                  </div>

                  <div style={{ marginBottom: '1.5rem' }}>
                    <label style={{
                      display: 'block',
                      fontSize: '0.875rem',
                      fontWeight: 500,
                      color: 'var(--color-text-dark)',
                      marginBottom: '0.5rem'
                    }}>
                      Reason for Deactivation <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}>(Optional)</span>
                    </label>
                    <textarea
                      rows={4}
                      placeholder="Enter reason for inactivity (e.g. deferred studies, left programme, admin decision)"
                      value={inactiveReason}
                      onChange={(e) => setInactiveReason(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.75rem',
                        border: '1px solid var(--color-border)',
                        borderRadius: '0.5rem',
                        fontSize: '0.875rem',
                        fontFamily: 'inherit',
                        resize: 'vertical',
                        minHeight: '100px',
                        transition: 'border-color 0.2s',
                        boxSizing: 'border-box'
                      }}
                      onFocus={(e) => {
                        e.target.style.borderColor = 'var(--color-warning)';
                        e.target.style.boxShadow = '0 0 0 3px var(--color-warning-shadow)';
                      }}
                      onBlur={(e) => {
                        e.target.style.borderColor = 'var(--color-border)';
                        e.target.style.boxShadow = 'none';
                      }}
                    />
                    <p style={{
                      margin: '0.5rem 0 0 0',
                      fontSize: '0.75rem',
                      color: 'var(--color-text-secondary)'
                    }}>
                      This information will be stored with the student's record for future reference.
                    </p>
                  </div>
                </div>

                <div className="modal-footer" style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '0.75rem',
                  padding: '1rem 1.5rem',
                  borderTop: '1px solid var(--color-border)',
                  background: 'var(--color-bg-secondary)'
                }}>
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      setShowReasonModal(false);
                      setInactiveReason('');
                    }}
                    disabled={toggleActiveMutation.isPending}
                    style={{
                      padding: '0.625rem 1.25rem',
                      fontSize: '0.875rem'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn btn-destructive"
                    onClick={handleConfirmDeactivation}
                    disabled={toggleActiveMutation.isPending}
                    style={{
                      padding: '0.625rem 1.25rem',
                      fontSize: '0.875rem',
                      background: toggleActiveMutation.isPending ? 'var(--color-text-muted)' : 'var(--color-danger)',
                      opacity: toggleActiveMutation.isPending ? 0.6 : 1
                    }}
                  >
                    {toggleActiveMutation.isPending ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{
                          display: 'inline-block',
                          width: '12px',
                          height: '12px',
                          border: '2px solid white',
                          borderTopColor: 'transparent',
                          borderRadius: '50%',
                          animation: 'spin 0.6s linear infinite'
                        }}></span>
                        Deactivating...
                      </span>
                    ) : (
                      'Confirm Deactivation'
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
      </div>
      <QuickNoteButton tabName="Students" />

      {/* Email Composer Modal */}
      <EmailComposerModal
        isOpen={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        templates={emailTemplates}
        preSelectedStudents={
          // Convert selected IDs to full student objects
          students.filter(s => selectedStudents.includes(s.id)).map(s => ({
            user_id: s.id,
            name: s.name,
            email: s.email
          }))
        }
        onSend={(data) => sendBulkEmailMutation.mutateAsync(data)}
      />

      {/* Single-Student Reset Mode Picker Modal */}
      {showSingleResetModal && (
        <div className="modal-overlay" onClick={() => { setShowSingleResetModal(null); setSingleResetMode('draft'); }}>
          <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '460px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.125rem', margin: 0, fontWeight: 600, color: 'var(--color-text-dark)' }}>
                <RefreshCw size={18} /> Reset Submission
              </h3>
              <button className="modal-close" aria-label="Close" onClick={() => { setShowSingleResetModal(null); setSingleResetMode('draft'); }}><X size={18} /></button>
            </div>

            <div className="modal-section" style={{ borderBottom: 'none' }}>
              <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                Choose how to reset this student&apos;s submission. This action cannot be undone.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                <label style={{
                  display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                  padding: '0.75rem 1rem', borderRadius: '0.5rem', cursor: 'pointer',
                  border: `1.5px solid ${singleResetMode === 'draft' ? 'var(--color-info)' : 'var(--color-border)'}`,
                  background: singleResetMode === 'draft' ? 'var(--color-info-light)' : 'var(--color-bg-primary)',
                  transition: 'border-color 0.15s, background 0.15s',
                }}>
                  <input
                    type="radio"
                    name="singleResetMode"
                    value="draft"
                    checked={singleResetMode === 'draft'}
                    onChange={() => setSingleResetMode('draft')}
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
                <label style={{
                  display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                  padding: '0.75rem 1rem', borderRadius: '0.5rem', cursor: 'pointer',
                  border: `1.5px solid ${singleResetMode === 'delete' ? 'var(--color-danger)' : 'var(--color-border)'}`,
                  background: singleResetMode === 'delete' ? 'var(--color-danger-bg)' : 'var(--color-bg-primary)',
                  transition: 'border-color 0.15s, background 0.15s',
                }}>
                  <input
                    type="radio"
                    name="singleResetMode"
                    value="delete"
                    checked={singleResetMode === 'delete'}
                    onChange={() => setSingleResetMode('delete')}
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
              <button className="btn btn-secondary" onClick={() => { setShowSingleResetModal(null); setSingleResetMode('draft'); }}>Cancel</button>
              <button
                className={`btn ${singleResetMode === 'delete' ? 'btn-danger' : 'btn-primary'}`}
                onClick={() => {
                  const userId = showSingleResetModal;
                  const mode = singleResetMode;
                  setShowSingleResetModal(null);
                  setSingleResetMode('draft');
                  handleResetSubmission(userId, mode);
                }}
              >
                {singleResetMode === 'delete'
                  ? <><Trash2 size={15} /> Clear Completely</>
                  : <><RefreshCw size={15} /> Revert to Draft</>
                }
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Reset Mode Picker Modal */}
      {showBulkResetModal && (
        <div className="modal-overlay" onClick={() => { setShowBulkResetModal(false); setBulkResetMode('draft'); }}>
          <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '460px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.125rem', margin: 0, fontWeight: 600, color: 'var(--color-text-dark)' }}>
                <RefreshCw size={18} /> Reset {selectedStudents.length} Submission{selectedStudents.length !== 1 ? 's' : ''}
              </h3>
              <button className="modal-close" aria-label="Close" onClick={() => { setShowBulkResetModal(false); setBulkResetMode('draft'); }}><X size={18} /></button>
            </div>

            <div className="modal-section" style={{ borderBottom: 'none' }}>
              <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                Choose how to reset the selected {selectedStudents.length} student submission{selectedStudents.length !== 1 ? 's' : ''}. This action cannot be undone.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                <label style={{
                  display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                  padding: '0.75rem 1rem', borderRadius: '0.5rem', cursor: 'pointer',
                  border: `1.5px solid ${bulkResetMode === 'draft' ? 'var(--color-info)' : 'var(--color-border)'}`,
                  background: bulkResetMode === 'draft' ? 'var(--color-info-light)' : 'var(--color-bg-primary)',
                  transition: 'border-color 0.15s, background 0.15s',
                }}>
                  <input
                    type="radio"
                    name="bulkResetMode"
                    value="draft"
                    checked={bulkResetMode === 'draft'}
                    onChange={() => setBulkResetMode('draft')}
                    style={{ marginTop: '3px', cursor: 'pointer', accentColor: 'var(--color-info)' }}
                  />
                  <span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-text-dark)' }}>
                      <RefreshCw size={14} /> Revert to Draft
                    </span>
                    <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '0.2rem' }}>
                      Preserves track &amp; module selections. Students can re-submit from where they left off.
                    </span>
                  </span>
                </label>
                <label style={{
                  display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                  padding: '0.75rem 1rem', borderRadius: '0.5rem', cursor: 'pointer',
                  border: `1.5px solid ${bulkResetMode === 'delete' ? 'var(--color-danger)' : 'var(--color-border)'}`,
                  background: bulkResetMode === 'delete' ? 'var(--color-danger-bg)' : 'var(--color-bg-primary)',
                  transition: 'border-color 0.15s, background 0.15s',
                }}>
                  <input
                    type="radio"
                    name="bulkResetMode"
                    value="delete"
                    checked={bulkResetMode === 'delete'}
                    onChange={() => setBulkResetMode('delete')}
                    style={{ marginTop: '3px', cursor: 'pointer', accentColor: 'var(--color-danger)' }}
                  />
                  <span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-danger)' }}>
                      <Trash2 size={14} /> Clear Completely
                    </span>
                    <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '0.2rem' }}>
                      Deletes all track &amp; module selections. Students start completely from scratch.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => { setShowBulkResetModal(false); setBulkResetMode('draft'); }}>Cancel</button>
              <button
                className={`btn ${bulkResetMode === 'delete' ? 'btn-danger' : 'btn-primary'}`}
                disabled={bulkActionMutation.isPending}
                onClick={() => {
                  const mode = bulkResetMode;
                  setShowBulkResetModal(false);
                  setBulkResetMode('draft');
                  bulkActionMutation.mutate({ action: 'reset', reason: null, mode });
                }}
              >
                {bulkResetMode === 'delete'
                  ? <><Trash2 size={15} /> Clear Completely</>
                  : <><RefreshCw size={15} /> Revert to Draft</>
                }
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Students Modal */}
      {showAddStudentModal && (
        <div className="modal-overlay" onClick={() => setShowAddStudentModal(false)}>
          <div className="modal-content" role="dialog" aria-modal="true" style={{ maxWidth: '640px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3><UserPlus size={20} /> Add Students</h3>
              <button className="close-button" aria-label="Close" onClick={() => setShowAddStudentModal(false)}><X size={20} /></button>
            </div>

            <div style={{ padding: '0 1.5rem', marginBottom: '0.75rem' }}>
              <div style={{ background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: '6px', padding: '0.75rem 1rem', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                <strong style={{ color: 'var(--color-text-primary)' }}>How it works:</strong> Enter the student's university registration number, name, and email. The student will be enrolled in the current academic year and can access the system via Google SSO. Duplicate emails are automatically skipped. For CSV import, use the format: <code style={{ fontSize: '0.75rem' }}>registration_number, first_name, last_name, email</code>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', padding: '0 1.5rem' }}>
              <button
                className={`subtab-button ${addStudentMode === 'single' ? 'active' : ''}`}
                onClick={() => { setAddStudentMode('single'); setManualStudentRows([{ registration_number: '', first_name: '', last_name: '', email: '' }]); setManualErrors({}); }}
              >Single Student</button>
              <button
                className={`subtab-button ${addStudentMode === 'multi' ? 'active' : ''}`}
                onClick={() => { setAddStudentMode('multi'); setManualErrors({}); }}
              >Multiple Students</button>
            </div>

            {manualErrors.general && (
              <div style={{ padding: '0 1.5rem', color: 'var(--color-danger)', fontSize: '0.875rem', marginBottom: '0.5rem' }}>
                {manualErrors.general}
              </div>
            )}

            <div className="modal-section" style={{ maxHeight: '400px', overflowY: 'auto' }}>
              {manualStudentRows.map((row, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <div style={{ flex: '0 0 120px' }}>
                    <input
                      className="form-input"
                      placeholder="Reg. Number *"
                      aria-label="Registration Number"
                      value={row.registration_number}
                      onChange={e => {
                        const updated = [...manualStudentRows];
                        updated[idx] = { ...updated[idx], registration_number: e.target.value };
                        setManualStudentRows(updated);
                      }}
                      style={manualErrors[`students.${idx}.registration_number`] ? { borderColor: 'var(--color-danger)' } : {}}
                    />
                    {manualErrors[`students.${idx}.registration_number`] && (
                      <span style={{ color: 'var(--color-danger)', fontSize: '0.75rem' }}>{manualErrors[`students.${idx}.registration_number`][0]}</span>
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <input
                      className="form-input"
                      placeholder="First name *"
                      aria-label="First Name"
                      value={row.first_name}
                      onChange={e => {
                        const updated = [...manualStudentRows];
                        updated[idx] = { ...updated[idx], first_name: e.target.value };
                        setManualStudentRows(updated);
                      }}
                      style={manualErrors[`students.${idx}.first_name`] ? { borderColor: 'var(--color-danger)' } : {}}
                    />
                    {manualErrors[`students.${idx}.first_name`] && (
                      <span style={{ color: 'var(--color-danger)', fontSize: '0.75rem' }}>{manualErrors[`students.${idx}.first_name`][0]}</span>
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <input
                      className="form-input"
                      placeholder="Last name *"
                      aria-label="Last Name"
                      value={row.last_name}
                      onChange={e => {
                        const updated = [...manualStudentRows];
                        updated[idx] = { ...updated[idx], last_name: e.target.value };
                        setManualStudentRows(updated);
                      }}
                      style={manualErrors[`students.${idx}.last_name`] ? { borderColor: 'var(--color-danger)' } : {}}
                    />
                    {manualErrors[`students.${idx}.last_name`] && (
                      <span style={{ color: 'var(--color-danger)', fontSize: '0.75rem' }}>{manualErrors[`students.${idx}.last_name`][0]}</span>
                    )}
                  </div>
                  <div style={{ flex: 1.5 }}>
                    <input
                      className="form-input"
                      placeholder="Email *"
                      aria-label="Email"
                      type="email"
                      value={row.email}
                      onChange={e => {
                        const updated = [...manualStudentRows];
                        updated[idx] = { ...updated[idx], email: e.target.value };
                        setManualStudentRows(updated);
                      }}
                      style={manualErrors[`students.${idx}.email`] ? { borderColor: 'var(--color-danger)' } : {}}
                    />
                    {manualErrors[`students.${idx}.email`] && (
                      <span style={{ color: 'var(--color-danger)', fontSize: '0.75rem' }}>{manualErrors[`students.${idx}.email`][0]}</span>
                    )}
                  </div>
                  {addStudentMode === 'multi' && manualStudentRows.length > 1 && (
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '0.5rem', minWidth: 'auto' }}
                      onClick={() => setManualStudentRows(prev => prev.filter((_, i) => i !== idx))}
                    ><Trash2 size={14} /></button>
                  )}
                </div>
              ))}

              {addStudentMode === 'multi' && manualStudentRows.length < 10 && (
                <button
                  className="btn btn-secondary"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}
                  onClick={() => setManualStudentRows(prev => [...prev, { registration_number: '', first_name: '', last_name: '', email: '' }])}
                >
                  <Plus size={14} /> Add Row
                </button>
              )}
            </div>

            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowAddStudentModal(false)}>Cancel</button>
              <button
                className="btn btn-primary"
                onClick={handleManualSubmit}
                disabled={manualImportMutation.isPending}
              >
                {manualImportMutation.isPending ? 'Adding...' : `Add ${manualStudentRows.filter(r => r.email).length} Student${manualStudentRows.filter(r => r.email).length !== 1 ? 's' : ''}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default StudentsTab;
