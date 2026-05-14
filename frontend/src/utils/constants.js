export const API_URLS = {
  BASE: `${process.env.REACT_APP_API_BASE_URL}/api`,
  TRACKS: {
    LIST: '/tracks',
    CREATE: '/tracks',
    UPDATE: (id) => `/tracks/${id}`,
    DELETE: (id) => `/tracks/${id}`,
    SHOW: (id) => `/tracks/${id}`,
  },
  MODULES: {
    LIST: '/modules',
    CREATE: '/modules',
    UPDATE: (id) => `/modules/${id}`,
    DELETE: (id) => `/modules/${id}`,
    TRACK_MODULES: (trackId) => `/tracks/${trackId}/modules`,
  },
  STUDENT_PREFERENCES: {
    GET: '/student/preferences',
    SAVE: '/student/preferences',
    DELETE: '/student/preferences',
  },
  STATISTICS: {
    OVERVIEW: '/statistics/overview',
    YOY_COMPARISON: '/statistics/yoy-comparison',
  },
  STUDENTS: {
    PROFILE: '/student/me',
  },
  ANALYTICS: {
    ENROLLMENT_STATUS: '/analytics/enrollment-status',
    MISSING_SUBMISSIONS: '/analytics/missing-submissions',
    LOW_ENROLLMENT: '/analytics/low-enrollment',
    TRACK_STUDENTS: (trackId) => `/analytics/tracks/${trackId}/students`,
    MODULE_STUDENTS: (moduleId) => `/analytics/modules/${moduleId}/students`,
  },
  ACADEMIC_YEARS: {
    LIST: '/admin/academic-years',
    CREATE: '/admin/academic-years',
    UPDATE: (id) => `/admin/academic-years/${id}`,
    DELETE: (id) => `/admin/academic-years/${id}`,
    MAKE_CURRENT: (id) => `/admin/academic-years/${id}/make-current`,
  },
  CURRICULUM: {
    PLAN: '/admin/curriculum/plan',
    VALIDATE: '/admin/curriculum/validate',
  },
  FORM_CONFIG: {
    ALL_TRACKS: '/admin/form-config/all-tracks',
    COMMON_MODULES: '/admin/form-config/common-modules',
    TRACK_DRAFT: (trackId) => `/admin/form-config/tracks/${trackId}/draft`,
    TRACK_PUBLISH: (trackId) => `/admin/form-config/tracks/${trackId}/publish`,
    UPDATE_SELECTION_RULE: (trackId) => `/admin/form-config/tracks/${trackId}/selection-rule`,
    VALIDATE_FOR_OPEN: '/admin/form-config/validate-for-open',
    COMMON_MODULE_UPDATE: (id) => `/admin/form-config/common-modules/${id}`,
    DISCARD_DRAFT: (trackId) => `/admin/form-config/tracks/${trackId}/draft`
  }
};
