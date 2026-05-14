import { academicYearsAPI } from './academicYearsAPI';
import { API_URLS } from '../utils/constants';

// Reusable mock Response helper (same pattern as api.test.js)
const createResponse = ({ ok = true, status = 200, jsonData = {}, headers = {} } = {}) => ({
  ok,
  status,
  headers: {
    get: (name) => headers[name.toLowerCase()] ?? null,
  },
  json: jest.fn().mockResolvedValue(jsonData),
});

describe('academicYearsAPI', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    localStorage.clear();
    global.fetch = jest.fn();
  });

  test('getAll sends GET to the correct URL', async () => {
    global.fetch.mockResolvedValue(createResponse({ jsonData: [] }));

    await academicYearsAPI.getAll();

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];

    expect(url).toBe(`${API_URLS.BASE}${API_URLS.ACADEMIC_YEARS.LIST}`);
    expect(options.method).toBe('GET');
    expect(options.headers['Content-Type']).toBe('application/json');
  });

  test('create sends POST with JSON body', async () => {
    const yearData = { year_label: '2025-2026', start_date: '2025-09-01', end_date: '2026-06-30' };
    global.fetch.mockResolvedValue(createResponse({ jsonData: { year_id: 1 } }));

    await academicYearsAPI.create(yearData);

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe(`${API_URLS.BASE}${API_URLS.ACADEMIC_YEARS.CREATE}`);
    expect(options.method).toBe('POST');
    expect(options.body).toBe(JSON.stringify(yearData));
  });

  test('update sends PUT with JSON body to the correct URL', async () => {
    const updateData = { year_label: '2025-2026 Updated' };
    global.fetch.mockResolvedValue(createResponse({ jsonData: { year_id: 5 } }));

    await academicYearsAPI.update(5, updateData);

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe(`${API_URLS.BASE}${API_URLS.ACADEMIC_YEARS.UPDATE(5)}`);
    expect(options.method).toBe('PUT');
    expect(options.body).toBe(JSON.stringify(updateData));
  });

  test('delete sends DELETE to the correct URL', async () => {
    global.fetch.mockResolvedValue(createResponse({ jsonData: {} }));

    await academicYearsAPI.delete(7);

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe(`${API_URLS.BASE}${API_URLS.ACADEMIC_YEARS.DELETE(7)}`);
    expect(options.method).toBe('DELETE');
  });

  test('makeCurrent sends PATCH with options body', async () => {
    const options = { archive_students: true, reset_form_config: false };
    global.fetch.mockResolvedValue(createResponse({ jsonData: { archived_students: 12 } }));

    await academicYearsAPI.makeCurrent(3, options);

    const [url, fetchOptions] = global.fetch.mock.calls[0];
    expect(url).toBe(`${API_URLS.BASE}${API_URLS.ACADEMIC_YEARS.MAKE_CURRENT(3)}`);
    expect(fetchOptions.method).toBe('PATCH');
    expect(fetchOptions.body).toBe(JSON.stringify(options));
  });

  test('makeCurrent sends empty body when no options provided', async () => {
    global.fetch.mockResolvedValue(createResponse({ jsonData: {} }));

    await academicYearsAPI.makeCurrent(3);

    const [, fetchOptions] = global.fetch.mock.calls[0];
    expect(fetchOptions.body).toBe(JSON.stringify({}));
  });
});
