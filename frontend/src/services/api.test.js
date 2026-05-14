import { tracksAPI, modulesAPI, getHeaders, handleResponse } from './api';
import { API_URLS } from '../utils/constants';

// Simple helper to build a mock fetch Response-like object
const createResponse = ({ ok = true, status = 200, jsonData = {}, headers = {} } = {}) => ({
  ok,
  status,
  headers: {
    get: (name) => headers[name.toLowerCase()] ?? null,
  },
  json: jest.fn().mockResolvedValue(jsonData),
});

describe('API service layer', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    localStorage.clear();
    // eslint-disable-next-line no-undef
    global.fetch = jest.fn();
  });

  describe('getHeaders', () => {
    test('includes Authorization header when auth token is present', () => {
      localStorage.setItem('auth_token', 'admin-token');
      const headers = getHeaders();

      expect(headers['Authorization']).toBe('Bearer admin-token');
      expect(headers['Content-Type']).toBe('application/json');
      expect(headers['Accept']).toBe('application/json');
    });

    test('omits Authorization header when includeAuth is false', () => {
      localStorage.setItem('auth_token', 'admin-token');
      const headers = getHeaders(false);

      expect(headers['Authorization']).toBeUndefined();
    });
  });

  describe('handleResponse', () => {
    test('returns parsed JSON when response is ok', async () => {
      const response = createResponse({ ok: true, status: 200, jsonData: { data: [1, 2, 3] } });

      const result = await handleResponse(response);
      expect(result).toEqual({ data: [1, 2, 3] });
    });

    test('returns empty object for 204 No Content', async () => {
      const response = createResponse({ ok: true, status: 204 });

      const result = await handleResponse(response);
      expect(result).toEqual({});
    });

    test('returns empty object when content-length is 0', async () => {
      const response = createResponse({
        ok: true,
        status: 200,
        headers: { 'content-length': '0' },
      });

      const result = await handleResponse(response);
      expect(result).toEqual({});
    });

    test('throws formatted validation error when errors object is present', async () => {
      const errorBody = {
        message: 'The given data was invalid.',
        errors: {
          email: ['The email field is required.'],
          name: ['The name field is required.'],
        },
      };

      const response = createResponse({ ok: false, status: 422, jsonData: errorBody });

      await expect(handleResponse(response)).rejects.toMatchObject({
        message: 'The given data was invalid.',
        errors: errorBody.errors,
      });
    });

    test('throws generic error when response is not ok and no errors object', async () => {
      const response = createResponse({
        ok: false,
        status: 500,
        jsonData: { message: 'Server error' },
      });

      await expect(handleResponse(response)).rejects.toThrow('Server error');
    });
  });

  describe('tracksAPI', () => {
    test('getAll builds correct URL and uses GET', async () => {
      // eslint-disable-next-line no-undef
      global.fetch.mockResolvedValue(createResponse({ jsonData: { data: [] } }));

      await tracksAPI.getAll({ status: 'active' });

      expect(global.fetch).toHaveBeenCalledTimes(1);
      const [url, options] = global.fetch.mock.calls[0];

      expect(url).toBe(
        `${API_URLS.BASE}${API_URLS.TRACKS.LIST}?status=active`,
      );
      expect(options.method).toBe('GET');
      expect(options.headers['Content-Type']).toBe('application/json');
    });

    test('delete appends confirm=true when confirm flag is set', async () => {
      // eslint-disable-next-line no-undef
      global.fetch.mockResolvedValue(createResponse({ jsonData: {} }));

      await tracksAPI.delete(123, true);

      const [url] = global.fetch.mock.calls[0];
      expect(url).toBe(
        `${API_URLS.BASE}${API_URLS.TRACKS.DELETE(123)}?confirm=true`,
      );
    });
  });

  describe('modulesAPI', () => {
    test('create sends POST with JSON body', async () => {
      const moduleData = { module_code: 'TEST001', credits: 10 };
      // eslint-disable-next-line no-undef
      global.fetch.mockResolvedValue(createResponse({ jsonData: { id: 1 } }));

      await modulesAPI.create(moduleData);

      const [url, options] = global.fetch.mock.calls[0];
      expect(url).toBe(`${API_URLS.BASE}${API_URLS.MODULES.CREATE}`);
      expect(options.method).toBe('POST');
      expect(options.body).toBe(JSON.stringify(moduleData));
    });
  });
});

