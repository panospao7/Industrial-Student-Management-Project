/**
 * Tests for API_URLS constants.
 *
 * Note: API_URLS.BASE is computed at module-load time from
 * process.env.REACT_APP_API_BASE_URL.  We use jest.resetModules()
 * + dynamic require so that each test controls the env it evaluates against.
 */

describe('API_URLS', () => {
  const originalEnv = process.env;

  afterEach(() => {
    jest.resetModules();
    process.env = originalEnv;
  });

  function loadConstants() {
    // Force a fresh evaluation of constants.js
    return require('./constants');
  }

  test('BASE uses REACT_APP_API_BASE_URL with /api suffix', () => {
    process.env = { ...originalEnv, REACT_APP_API_BASE_URL: 'http://localhost:8000' };
    const { API_URLS } = loadConstants();
    expect(API_URLS.BASE).toBe('http://localhost:8000/api');
  });

  test('TRACKS helpers build correct paths', () => {
    const { API_URLS } = loadConstants();
    expect(API_URLS.TRACKS.LIST).toBe('/tracks');
    expect(API_URLS.TRACKS.CREATE).toBe('/tracks');
    expect(API_URLS.TRACKS.UPDATE(5)).toBe('/tracks/5');
    expect(API_URLS.TRACKS.DELETE(5)).toBe('/tracks/5');
    expect(API_URLS.TRACKS.SHOW(5)).toBe('/tracks/5');
  });

  test('MODULES helpers build correct paths', () => {
    const { API_URLS } = loadConstants();
    expect(API_URLS.MODULES.LIST).toBe('/modules');
    expect(API_URLS.MODULES.CREATE).toBe('/modules');
    expect(API_URLS.MODULES.UPDATE(3)).toBe('/modules/3');
    expect(API_URLS.MODULES.DELETE(3)).toBe('/modules/3');
    expect(API_URLS.MODULES.TRACK_MODULES(2)).toBe('/tracks/2/modules');
  });

  test('ACADEMIC_YEARS helpers build correct admin paths', () => {
    const { API_URLS } = loadConstants();
    expect(API_URLS.ACADEMIC_YEARS.LIST).toBe('/admin/academic-years');
    expect(API_URLS.ACADEMIC_YEARS.CREATE).toBe('/admin/academic-years');
    expect(API_URLS.ACADEMIC_YEARS.UPDATE(3)).toBe('/admin/academic-years/3');
    expect(API_URLS.ACADEMIC_YEARS.DELETE(3)).toBe('/admin/academic-years/3');
    expect(API_URLS.ACADEMIC_YEARS.MAKE_CURRENT(3)).toBe('/admin/academic-years/3/make-current');
  });

  test('STUDENT_PREFERENCES helpers build correct paths', () => {
    const { API_URLS } = loadConstants();
    expect(API_URLS.STUDENT_PREFERENCES.GET).toBe('/student/preferences');
    expect(API_URLS.STUDENT_PREFERENCES.SAVE).toBe('/student/preferences');
    expect(API_URLS.STUDENT_PREFERENCES.DELETE).toBe('/student/preferences');
  });

  test('ANALYTICS helpers build correct paths', () => {
    const { API_URLS } = loadConstants();
    expect(API_URLS.ANALYTICS.ENROLLMENT_STATUS).toBe('/analytics/enrollment-status');
    expect(API_URLS.ANALYTICS.MISSING_SUBMISSIONS).toBe('/analytics/missing-submissions');
    expect(API_URLS.ANALYTICS.LOW_ENROLLMENT).toBe('/analytics/low-enrollment');
    expect(API_URLS.ANALYTICS.TRACK_STUDENTS(7)).toBe('/analytics/tracks/7/students');
    expect(API_URLS.ANALYTICS.MODULE_STUDENTS(4)).toBe('/analytics/modules/4/students');
  });
});
