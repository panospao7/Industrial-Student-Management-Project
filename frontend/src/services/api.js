import { API_URLS } from '../utils/constants';

/**
 * API Service for making HTTP requests to the backend
 */

// Get authentication token from localStorage
export const getAuthToken = () => {
  return localStorage.getItem('auth_token') || null;
};

// Create headers with authentication
export const getHeaders = (includeAuth = true) => {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };

  if (includeAuth) {
    const token = getAuthToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  return headers;
};

// Handle API response
export const handleResponse = async (response) => {
  if (!response.ok) {
    if (response.status === 401) {
      // Clear auth data and redirect to login
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user');
      localStorage.removeItem('user_role');
      localStorage.removeItem('TRACKS_QUERY_CACHE'); // Legacy persistent cache cleanup
      // Only redirect if we're in a browser environment
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login?error=session_expired';
      }
      throw new Error('Session expired. Please log in again.');
    }

    const error = await response.json().catch(() => ({ message: 'An error occurred' }));

    // Extract validation errors if present
    if (error.errors && typeof error.errors === 'object') {
      // Format validation errors into a readable string
      const errorMessages = [];
      for (const [field, messages] of Object.entries(error.errors)) {
        if (Array.isArray(messages)) {
          errorMessages.push(`${field}: ${messages.join(', ')}`);
        } else {
          errorMessages.push(`${field}: ${messages}`);
        }
      }
      const validationError = new Error(errorMessages.join('\n'));
      validationError.errors = error.errors; // Attach original errors object
      validationError.message = error.message || 'Validation failed';
      validationError.status = response.status;
      throw validationError;
    }

    const err = new Error(error.message || `HTTP error! status: ${response.status}`);
    err.status = response.status;
    throw err;
  }

  // Handle 204 No Content or empty responses (common for DELETE operations)
  if (response.status === 204 || response.headers.get('content-length') === '0') {
    return {};
  }
  return response.json();
};

/**
 * Tracks API
 */
export const tracksAPI = {
  // Get all tracks
  getAll: async (params = {}) => {
    const queryString = new URLSearchParams(params).toString();
    const url = `${API_URLS.BASE}${API_URLS.TRACKS.LIST}${queryString ? `?${queryString}` : ''}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Get single track
  getOne: async (trackId) => {
    const url = `${API_URLS.BASE}${API_URLS.TRACKS.SHOW(trackId)}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Create track
  create: async (trackData) => {
    const url = `${API_URLS.BASE}${API_URLS.TRACKS.CREATE}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(trackData),
    });

    return handleResponse(response);
  },

  // Update track
  update: async (trackId, trackData, confirm = false) => {
    let url = `${API_URLS.BASE}${API_URLS.TRACKS.UPDATE(trackId)}`;
    if (confirm) {
      url += '?confirm=true';
    }

    const response = await fetch(url, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(trackData),
    });

    return handleResponse(response);
  },

  // Delete track
  // If confirm is true, bypasses the warning for deleting active tracks while form is open
  delete: async (trackId, confirm = false) => {
    let url = `${API_URLS.BASE}${API_URLS.TRACKS.DELETE(trackId)}`;
    if (confirm) {
      url += '?confirm=true';
    }

    const response = await fetch(url, {
      method: 'DELETE',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Get activity logs for a track
  getActivityLogs: async (trackId) => {
    const url = `${API_URLS.BASE}/tracks/${trackId}/activity-logs`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Get archived (soft-deleted) tracks
  getArchived: async () => {
    const url = `${API_URLS.BASE}/tracks/archived`;
    const response = await fetch(url, { method: 'GET', headers: getHeaders() });
    return handleResponse(response);
  },

  // Restore an archived track
  restore: async (trackId) => {
    const url = `${API_URLS.BASE}/tracks/${trackId}/restore`;
    const response = await fetch(url, { method: 'POST', headers: getHeaders() });
    return handleResponse(response);
  },
};

/**
 * Modules API
 */
export const modulesAPI = {
  // Get all modules
  getAll: async (params = {}) => {
    const queryString = new URLSearchParams(params).toString();
    const url = `${API_URLS.BASE}${API_URLS.MODULES.LIST}${queryString ? `?${queryString}` : ''}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Get modules for a specific track
  getTrackModules: async (trackId) => {
    const url = `${API_URLS.BASE}${API_URLS.MODULES.TRACK_MODULES(trackId)}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Create module
  create: async (moduleData) => {
    const url = `${API_URLS.BASE}${API_URLS.MODULES.CREATE}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(moduleData),
    });

    return handleResponse(response);
  },

  // Update module
  update: async (moduleId, moduleData) => {
    const url = `${API_URLS.BASE}${API_URLS.MODULES.UPDATE(moduleId)}`;

    const response = await fetch(url, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(moduleData),
    });

    return handleResponse(response);
  },

  // Delete module
  // If confirm is true, bypasses the warning for deleting modules while form is open
  delete: async (moduleId, confirm = false) => {
    let url = `${API_URLS.BASE}${API_URLS.MODULES.DELETE(moduleId)}`;
    if (confirm) {
      url += '?confirm=true';
    }

    const response = await fetch(url, {
      method: 'DELETE',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Get activity logs for a module
  getActivityLogs: async (moduleId) => {
    const url = `${API_URLS.BASE}/modules/${moduleId}/activity-logs`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Get archived (soft-deleted) modules
  getArchived: async () => {
    const url = `${API_URLS.BASE}/modules/archived`;
    const response = await fetch(url, { method: 'GET', headers: getHeaders() });
    return handleResponse(response);
  },

  // Restore an archived module
  restore: async (moduleId) => {
    const url = `${API_URLS.BASE}/modules/${moduleId}/restore`;
    const response = await fetch(url, { method: 'POST', headers: getHeaders() });
    return handleResponse(response);
  },
};

/**
 * Student Preferences API
 */
export const studentPreferencesAPI = {
  // Get student preferences
  get: async (params = {}) => {
    const queryString = new URLSearchParams(params).toString();
    const url = `${API_URLS.BASE}${API_URLS.STUDENT_PREFERENCES.GET}${queryString ? `?${queryString}` : ''}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Save student preferences
  save: async (preferencesData) => {
    const url = `${API_URLS.BASE}${API_URLS.STUDENT_PREFERENCES.SAVE}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(preferencesData),
    });

    return handleResponse(response);
  },

  // Withdraw (delete) student preferences for current year
  withdraw: async () => {
    const url = `${API_URLS.BASE}${API_URLS.STUDENT_PREFERENCES.DELETE}`;

    const response = await fetch(url, {
      method: 'DELETE',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },
};

/**
 * Students API (Admin)
 */
export const studentsAPI = {
  // Get all students with pagination, filtering, and sorting
  getAll: async (params = {}) => {
    // Build query parameters
    const queryParams = new URLSearchParams();

    if (params.year_id) queryParams.append('year_id', params.year_id);
    if (params.page) queryParams.append('page', params.page);
    if (params.per_page) queryParams.append('per_page', params.per_page);
    if (params.search) queryParams.append('search', params.search);
    if (params.status) queryParams.append('status', params.status);
    if (params.track_id) queryParams.append('track_id', params.track_id);
    if (params.is_active !== undefined) queryParams.append('is_active', params.is_active);
    if (params.sort_by) queryParams.append('sort_by', params.sort_by);
    if (params.sort_order) queryParams.append('sort_order', params.sort_order);

    const queryString = queryParams.toString();
    const url = `${API_URLS.BASE}/students${queryString ? `?${queryString}` : ''}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Export students to CSV
  export: async (params = {}) => {
    const queryParams = new URLSearchParams();
    if (params.search) queryParams.append('search', params.search);
    if (params.status) queryParams.append('status', params.status);
    if (params.track_id) queryParams.append('track_id', params.track_id);

    const queryString = queryParams.toString();
    const url = `${API_URLS.BASE}/students/export${queryString ? `?${queryString}` : ''}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    if (!response.ok) {
      throw new Error('Export failed');
    }

    const blob = await response.blob();
    return blob;
  },

  // Bulk actions on students
  // For action='reset', pass mode: 'delete' | 'draft'
  bulkAction: async (action, userIds, reason = null, mode = null) => {
    const url = `${API_URLS.BASE}/students/bulk-action`;

    const body = {
      action,
      user_ids: userIds,
      reason
    };
    if (action === 'reset' && mode) {
      body.mode = mode;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(body),
    });

    return handleResponse(response);
  },

  // Delete/reset a student's submission
  // mode: 'delete' (hard delete, default) | 'draft' (revert to draft, preserve preferences)
  delete: async (userId, mode = 'delete', notifyStudent = false) => {
    const url = `${API_URLS.BASE}/students/${userId}`;

    const response = await fetch(url, {
      method: 'DELETE',
      headers: getHeaders(),
      body: JSON.stringify({ mode, notify_student: notifyStudent }),
    });

    return handleResponse(response);
  },

  // Toggle student active status (optionally with reason when deactivating)
  toggleActive: async (userId, payload = {}) => {
    const url = `${API_URLS.BASE}/students/${userId}/toggle-active`;

    const response = await fetch(url, {
      method: 'PATCH',
      headers: getHeaders(),
      body: Object.keys(payload).length > 0 ? JSON.stringify(payload) : JSON.stringify({}),
    });

    return handleResponse(response);
  },

  // Get archived students for a specific past year
  getArchived: async (yearId, includeAll = false) => {
    let url = `${API_URLS.BASE}/students/archive`;
    const params = [];
    if (yearId) params.push(`year_id=${yearId}`);
    if (includeAll) params.push('include_all=true');
    if (params.length > 0) url += `?${params.join('&')}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Restore a student from archive
  restore: async (userId) => {
    const url = `${API_URLS.BASE}/students/${userId}/restore`;

    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Update a student's profile (registration number, name, email)
  updateProfile: async (userId, data) => {
    const url = `${API_URLS.BASE}/students/${userId}/profile`;

    const response = await fetch(url, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });

    return handleResponse(response);
  },

  // Manually add students (JSON payload, max 10)
  manualImport: async (students) => {
    const url = `${API_URLS.BASE}/students/manual`;

    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ students }),
    });

    return handleResponse(response);
  },

  // Import students from CSV
  import: async (file) => {
    const formData = new FormData();
    formData.append('file', file);

    const url = `${API_URLS.BASE}/students/import`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
        // Don't set Content-Type - browser will set it with boundary for FormData
      },
      body: formData,
    });

    return handleResponse(response);
  },

  // Get activity logs for a student
  getActivityLogs: async (userId) => {
    const url = `${API_URLS.BASE}/students/${userId}/activity-logs`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Reset submissions (bulk reset — defaults to draft mode)
  // mode: 'draft' (revert to draft, preserve prefs) | 'delete' (hard delete all prefs)
  resetSubmissions: async (scope, trackId = null, notifyStudents = false, mode = 'draft') => {
    const url = `${API_URLS.BASE}/students/reset-submissions`;

    const body = { scope, notify_students: notifyStudents, mode };
    if (trackId) {
      body.track_id = trackId;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(body),
    });

    return handleResponse(response);
  },

  // Open form for a single student (per-student override)
  openForm: async (userId, until = null) => {
    const url = `${API_URLS.BASE}/students/${userId}/open-form`;
    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(until ? { until } : {}),
    });
    return handleResponse(response);
  },

  // Open form for multiple students (bulk)
  openFormBulk: async (userIds) => {
    const url = `${API_URLS.BASE}/students/open-form-bulk`;
    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ user_ids: userIds }),
    });
    return handleResponse(response);
  },

  // Close form for a single student (revoke per-student override)
  closeForm: async (userId) => {
    const url = `${API_URLS.BASE}/students/${userId}/close-form`;
    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({}),
    });
    return handleResponse(response);
  },

  // Close form for multiple students (bulk - revoke per-student overrides)
  closeFormBulk: async (userIds) => {
    const url = `${API_URLS.BASE}/students/close-form-bulk`;
    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ user_ids: userIds }),
    });
    return handleResponse(response);
  },

  // Check compatibility of archived student's selections with current year
  checkCompatibility: async (userId) => {
    const url = `${API_URLS.BASE}/students/${userId}/compatibility`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Admin override: directly assign track/module selections for a student
  adminOverridePreferences: async (userId, data) => {
    const url = `${API_URLS.BASE}/students/${userId}/preferences`;

    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });

    return handleResponse(response);
  },
};

/**
 * Student Notes API
 */
// Universal Notes API
export const notesAPI = {
  // Get all notes with filtering
  getAll: async (params = {}) => {
    const queryParams = new URLSearchParams();
    Object.keys(params).forEach(key => {
      if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
        queryParams.append(key, params[key]);
      }
    });
    const url = `${API_URLS.BASE}/notes${queryParams.toString() ? '?' + queryParams.toString() : ''}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Get notes for a specific entity
  getEntityNotes: async (entityType, entityId) => {
    const url = `${API_URLS.BASE}/notes/${entityType}/${entityId}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Create a new note
  create: async (noteData) => {
    const url = `${API_URLS.BASE}/notes`;

    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(noteData),
    });

    return handleResponse(response);
  },

  // Update a note
  update: async (noteId, noteData) => {
    const url = `${API_URLS.BASE}/notes/${noteId}`;

    const response = await fetch(url, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(noteData),
    });

    return handleResponse(response);
  },

  // Delete a note
  delete: async (noteId) => {
    const url = `${API_URLS.BASE}/notes/${noteId}`;

    const response = await fetch(url, {
      method: 'DELETE',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Get available categories
  getCategories: async () => {
    const url = `${API_URLS.BASE}/notes/categories`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Get available tags
  getTags: async () => {
    const url = `${API_URLS.BASE}/notes/tags`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },
};


/**
 * Student Profile API
 */
export const studentAPI = {
  getProfile: async () => {
    const url = `${API_URLS.BASE}${API_URLS.STUDENTS.PROFILE}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  getCommonModules: async () => {
    const url = `${API_URLS.BASE}/student/common-modules`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },
};

/**
 * Activity Logs API
 */
export const activityLogsAPI = {
  // Get all activity logs with filtering
  getAll: async (params = {}) => {
    const queryParams = new URLSearchParams();

    if (params.entity_type) queryParams.append('entity_type', params.entity_type);
    if (params.entity_id) queryParams.append('entity_id', params.entity_id);
    if (params.action) queryParams.append('action', params.action);
    if (params.performed_by) queryParams.append('performed_by', params.performed_by);
    if (params.search) queryParams.append('search', params.search);
    if (params.date_from) queryParams.append('date_from', params.date_from);
    if (params.date_to) queryParams.append('date_to', params.date_to);
    if (params.year_id) queryParams.append('year_id', params.year_id);
    if (params.sort_by) queryParams.append('sort_by', params.sort_by);
    if (params.sort_order) queryParams.append('sort_order', params.sort_order);
    if (params.page) queryParams.append('page', params.page);
    if (params.per_page) queryParams.append('per_page', params.per_page);

    const queryString = queryParams.toString();
    const url = `${API_URLS.BASE}/activity-logs${queryString ? `?${queryString}` : ''}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Get available actions for filtering
  getActions: async () => {
    const url = `${API_URLS.BASE}/activity-logs/actions`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },
};

/**
 * Statistics API
 */
export const statisticsAPI = {
  getOverview: async (yearId) => {
    let url = `${API_URLS.BASE}${API_URLS.STATISTICS.OVERVIEW}`;
    if (yearId) {
      url += `?year_id=${yearId}`;
    }

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },
  getYoyComparison: async (baseYearId) => {
    let url = `${API_URLS.BASE}${API_URLS.STATISTICS.YOY_COMPARISON}`;
    if (baseYearId) {
      url += `?base_year_id=${baseYearId}`;
    }

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },
};

/**
 * Analytics API
 */
export const analyticsAPI = {
  getEnrollmentStatus: async (debug = false) => {
    const url = `${API_URLS.BASE}${API_URLS.ANALYTICS.ENROLLMENT_STATUS}${debug ? '?debug=1' : ''}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  sendDeadlineReminders: async () => {
    const url = `${API_URLS.BASE}/analytics/send-deadline-reminders`;

    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  updateEnrollmentStatus: async (status, deadline = null, startDate = null, notifyStudents = false) => {
    const url = `${API_URLS.BASE}${API_URLS.ANALYTICS.ENROLLMENT_STATUS}`;

    const response = await fetch(url, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({
        status,
        deadline,
        start_date: startDate,
        notify_students: notifyStudents
      }),
    });

    return handleResponse(response);
  },

  getMissingSubmissions: async (yearId) => {
    let url = `${API_URLS.BASE}${API_URLS.ANALYTICS.MISSING_SUBMISSIONS}`;
    if (yearId) {
      url += `?year_id=${yearId}`;
    }

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  getLowEnrollment: async (yearId) => {
    let url = `${API_URLS.BASE}${API_URLS.ANALYTICS.LOW_ENROLLMENT}`;
    if (yearId) {
      url += `?year_id=${yearId}`;
    }

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  getStudentsForTrack: async (trackId, yearId) => {
    let url = `${API_URLS.BASE}${API_URLS.ANALYTICS.TRACK_STUDENTS(trackId)}`;
    if (yearId) {
      url += `?year_id=${yearId}`;
    }

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  getStudentsForModule: async (moduleId, yearId) => {
    let url = `${API_URLS.BASE}${API_URLS.ANALYTICS.MODULE_STUDENTS(moduleId)}`;
    if (yearId) {
      url += `?year_id=${yearId}`;
    }

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },
};

/**
 * Admin Management API
 */
export const adminManagementAPI = {
  // Get all admins
  getAll: async () => {
    const url = `${API_URLS.BASE}/admin/system-admins`;
    const response = await fetch(url, { method: 'GET', headers: getHeaders() });
    return handleResponse(response);
  },

  // Add/Promote an admin
  create: async (adminData) => {
    const url = `${API_URLS.BASE}/admin/system-admins`;
    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(adminData),
    });
    return handleResponse(response);
  },

  // Remove/Demote an admin
  delete: async (adminId) => {
    const url = `${API_URLS.BASE}/admin/system-admins/${adminId}`;
    const response = await fetch(url, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    return handleResponse(response);
  },
};

/**
 * Form Configuration API
 */
export const formConfigurationAPI = {
  // Get all track configs (Admin)
  getAllTracks: async () => {
    const url = `${API_URLS.BASE}${API_URLS.FORM_CONFIG.ALL_TRACKS}`;
    const response = await fetch(url, { method: 'GET', headers: getHeaders() });
    return handleResponse(response);
  },

  // Get common modules
  getCommonModules: async () => {
    const url = `${API_URLS.BASE}${API_URLS.FORM_CONFIG.COMMON_MODULES}`;
    const response = await fetch(url, { method: 'GET', headers: getHeaders() });
    return handleResponse(response);
  },

  // Update common module
  updateCommonModule: async (moduleId, data) => {
    const url = `${API_URLS.BASE}${API_URLS.FORM_CONFIG.COMMON_MODULE_UPDATE(moduleId)}`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(response);
  },

  // Save Draft Config
  updateTrackDraft: async (trackId, modules, minRequired = null) => {
    const url = `${API_URLS.BASE}${API_URLS.FORM_CONFIG.TRACK_DRAFT(trackId)}`;

    const body = { modules };
    if (minRequired !== null) {
      body.min_required = minRequired;
    }

    const response = await fetch(url, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(body),
    });

    return handleResponse(response);
  },

  // Publish Track Config
  publishTrack: async (trackId) => {
    const url = `${API_URLS.BASE}${API_URLS.FORM_CONFIG.TRACK_PUBLISH(trackId)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Discard draft (revert to published)
  discardDraft: async (trackId) => {
    const url = `${API_URLS.BASE}${API_URLS.FORM_CONFIG.DISCARD_DRAFT(trackId)}`;
    const response = await fetch(url, {
      method: 'DELETE',
      headers: getHeaders(),
    });

    return handleResponse(response);
  },

  // Update selection rule (min_required)
  updateSelectionRule: async (trackId, minRequired, selectionGroup = 1) => {
    const url = `${API_URLS.BASE}${API_URLS.FORM_CONFIG.UPDATE_SELECTION_RULE(trackId)}`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({
        min_required: minRequired,
        selection_group: selectionGroup
      }),
    });

    return handleResponse(response);
  },

  // Validate form can be opened
  validateForOpen: async () => {
    const url = `${API_URLS.BASE}${API_URLS.FORM_CONFIG.VALIDATE_FOR_OPEN}`;
    const response = await fetch(url, { method: 'GET', headers: getHeaders() });
    return handleResponse(response);
  },
};

/**
 * Email API
 */
export const emailAPI = {
  // Get all email templates
  getTemplates: async () => {
    const url = `${API_URLS.BASE}/admin/emails/templates`;
    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });
    return handleResponse(response);
  },

  // Update email template
  updateTemplate: async (templateId, templateData) => {
    const url = `${API_URLS.BASE}/admin/emails/templates/${templateId}`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(templateData),
    });
    return handleResponse(response);
  },

  // Get email logs
  getLogs: async (params = {}) => {
    const queryParams = new URLSearchParams();
    Object.keys(params).forEach(key => {
      if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
        queryParams.append(key, params[key]);
      }
    });
    const url = `${API_URLS.BASE}/admin/emails/logs${queryParams.toString() ? '?' + queryParams.toString() : ''}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });
    return handleResponse(response);
  },

  // Send bulk emails
  sendBulk: async (data) => {
    const url = `${API_URLS.BASE}/admin/emails/send-bulk`;
    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(response);
  },

  // Preview email template
  preview: async (data) => {
    const url = `${API_URLS.BASE}/admin/emails/preview`;
    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(response);
  },

  // Send test email
  sendTest: async (data) => {
    const url = `${API_URLS.BASE}/admin/emails/send-test`;
    const response = await fetch(url, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(response);
  },

  // Get students for email selection
  getStudentsForEmail: async (params = {}) => {
    const queryParams = new URLSearchParams();
    Object.keys(params).forEach(key => {
      if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
        queryParams.append(key, params[key]);
      }
    });
    const url = `${API_URLS.BASE}/admin/emails/students${queryParams.toString() ? '?' + queryParams.toString() : ''}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });
    return handleResponse(response);
  },
};

/**
 * Academic Year API
 */
export const academicYearAPI = {
  getAll: async () => {
    const url = `${API_URLS.BASE}${API_URLS.ACADEMIC_YEARS.LIST}`;
    const response = await fetch(url, { method: 'GET', headers: getHeaders() });
    return handleResponse(response);
  },
};

/**
 * Curriculum API
 */
export const curriculumAPI = {
  getPlan: async (yearId = null) => {
    let url = `${API_URLS.BASE}${API_URLS.CURRICULUM.PLAN}`;
    if (yearId) {
      url += `?year_id=${yearId}`;
    }
    const response = await fetch(url, { method: 'GET', headers: getHeaders() });
    return handleResponse(response);
  },

  updatePlan: async (data) => {
    const url = `${API_URLS.BASE}${API_URLS.CURRICULUM.PLAN}`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(response);
  },

  validatePlan: async () => {
    const url = `${API_URLS.BASE}${API_URLS.CURRICULUM.VALIDATE}`;
    const response = await fetch(url, { method: 'POST', headers: getHeaders() });
    return handleResponse(response);
  }
};
