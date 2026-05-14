import { test, expect, APIRequestContext } from '@playwright/test';

/**
 * API Integration Tests (Playwright Request context)
 *
 * These tests hit the live backend API directly, without a browser.
 * They cover:
 * - Health & authentication
 * - Track & module CRUD lifecycle
 * - Form configuration
 * - Statistics & analytics
 * - Students listing & archive
 * - Activity logs
 * - Notes CRUD
 * - Academic years
 */

const API_BASE = 'http://127.0.0.1:8000/api';
const ADMIN_TOKEN = process.env.E2E_ADMIN_TOKEN || 'test-admin-token';
const AUTH_HEADERS = {
    Authorization: `Bearer ${ADMIN_TOKEN}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
};

async function authGet(request: APIRequestContext, path: string) {
    return request.get(`${API_BASE}${path}`, { headers: AUTH_HEADERS });
}

async function authPost(request: APIRequestContext, path: string, data?: any) {
    return request.post(`${API_BASE}${path}`, { headers: AUTH_HEADERS, data });
}

async function authPut(request: APIRequestContext, path: string, data?: any) {
    return request.put(`${API_BASE}${path}`, { headers: AUTH_HEADERS, data });
}

async function authDelete(request: APIRequestContext, path: string) {
    return request.delete(`${API_BASE}${path}`, { headers: AUTH_HEADERS });
}

// ─── Health & Authentication ────────────────────────────────────────────────

test.describe('API: Health & Authentication', () => {
    test('health endpoint returns success', async ({ request }) => {
        // Use a public or lightly-protected endpoint to verify backend is up
        const res = await request.get(`${API_BASE}/auth/google/redirect`, {
            headers: { Accept: 'application/json' },
            maxRedirects: 0,
        });
        // Redirect or 200 means the backend is alive
        expect([200, 302, 401, 422]).toContain(res.status());
    });

    test('unauthenticated request to protected route returns 401/403', async ({ request }) => {
        const res = await request.get(`${API_BASE}/tracks`, {
            headers: { Accept: 'application/json' },
        });
        expect([401, 403]).toContain(res.status());
    });

    test('authenticated admin can access tracks', async ({ request }) => {
        const res = await authGet(request, '/tracks');
        expect(res.ok()).toBeTruthy();
        const body = await res.json();
        expect(body).toBeDefined();
    });
});

// ─── Track CRUD ─────────────────────────────────────────────────────────────

test.describe('API: Track CRUD', () => {
    test('full track lifecycle: create -> read -> update -> delete', async ({ request }) => {
        const trackCode = `API-TR-${Date.now()}`;

        // Create (as draft — publishing requires coreModuleIds per StoreTrackRequest)
        const trackName = `API Test Track ${Date.now().toString().slice(-6)}`;
        const createRes = await authPost(request, '/tracks', {
            track_name: trackName,
            track_code: trackCode,
            description: 'Created by Playwright API test',
            color_hex: '#3b82f6',
            is_active: false,
        });
        expect(createRes.ok()).toBeTruthy();
        const created = await createRes.json();
        const trackId = created.track_id || created.id || created.data?.track_id;
        expect(trackId).toBeDefined();

        // Read
        const readRes = await authGet(request, `/tracks/${trackId}`);
        expect(readRes.ok()).toBeTruthy();
        const readBody = await readRes.json();
        expect(readBody.track_code || readBody.data?.track_code).toBe(trackCode);

        // Update (still draft — publishing requires coreModuleIds per UpdateTrackRequest)
        const updatedName = `Updated API Track ${Date.now().toString().slice(-6)}`;
        const updateRes = await authPut(request, `/tracks/${trackId}`, {
            track_name: updatedName,
            track_code: trackCode,
            description: 'Updated by Playwright',
            color_hex: '#ef4444',
            is_active: false,
        });
        expect(updateRes.ok()).toBeTruthy();

        // Delete
        const deleteRes = await authDelete(request, `/tracks/${trackId}`);
        expect([200, 204].includes(deleteRes.status())).toBeTruthy();
    });
});

// ─── Module CRUD ────────────────────────────────────────────────────────────

test.describe('API: Module CRUD', () => {
    test('full module lifecycle: create -> read -> update -> delete', async ({ request }) => {
        const moduleCode = `AM${Date.now().toString().slice(-8)}`;

        // Create (semester is not accepted by store validation — controller defaults to FLEXIBLE)
        const createRes = await authPost(request, '/modules', {
            module_name: 'API Test Module',
            module_code: moduleCode,
            description: 'Created by Playwright',
            credits: 10,
            is_active: true,
        });
        expect(createRes.ok()).toBeTruthy();
        const created = await createRes.json();
        const moduleId = created.module_id || created.id || created.data?.module_id;
        expect(moduleId).toBeDefined();

        // Read
        const readRes = await authGet(request, `/modules/${moduleId}`);
        expect(readRes.ok()).toBeTruthy();

        // Update
        const updateRes = await authPut(request, `/modules/${moduleId}`, {
            module_name: 'Updated API Module',
            module_code: moduleCode,
            credits: 15,
            is_active: true,
        });
        expect(updateRes.ok()).toBeTruthy();

        // Delete
        const deleteRes = await authDelete(request, `/modules/${moduleId}`);
        expect([200, 204].includes(deleteRes.status())).toBeTruthy();
    });

    test('creating module with duplicate code returns validation error', async ({ request }) => {
        const moduleCode = `DUP-${Date.now()}`;

        // Create first
        const first = await authPost(request, '/modules', {
            module_name: 'First Module',
            module_code: moduleCode,
            credits: 10,
            is_active: false,
        });
        expect(first.ok()).toBeTruthy();
        const firstData = await first.json();
        const firstId = firstData.module_id || firstData.id || firstData.data?.module_id;

        // Create duplicate
        const duplicate = await authPost(request, '/modules', {
            module_name: 'Duplicate Module',
            module_code: moduleCode,
            credits: 10,
            is_active: false,
        });
        expect(duplicate.ok()).toBeFalsy();
        expect([422, 409]).toContain(duplicate.status());

        // Cleanup
        await authDelete(request, `/modules/${firstId}`);
    });
});

// ─── Form Configuration ─────────────────────────────────────────────────────

test.describe('API: Form Configuration', () => {
    test('can read form status', async ({ request }) => {
        const res = await authGet(request, '/admin/form-config/status');
        expect(res.ok()).toBeTruthy();
        const body = await res.json();
        expect(body).toBeDefined();
    });

    test('can read all track configurations', async ({ request }) => {
        const res = await authGet(request, '/admin/form-config/all-tracks');
        expect(res.ok()).toBeTruthy();
        const body = await res.json();
        expect(body).toBeDefined();
    });

    test('can read common modules', async ({ request }) => {
        const res = await authGet(request, '/admin/form-config/common-modules');
        expect(res.ok()).toBeTruthy();
        const body = await res.json();
        expect(body).toBeDefined();
    });
});

// ─── Statistics & Analytics ─────────────────────────────────────────────────

test.describe('API: Statistics & Analytics', () => {
    test('statistics overview returns data', async ({ request }) => {
        const res = await authGet(request, '/statistics/overview');
        expect(res.ok()).toBeTruthy();
        const body = await res.json();
        expect(body).toBeDefined();
    });

    test('enrollment status endpoint works', async ({ request }) => {
        const res = await authGet(request, '/analytics/enrollment-status');
        expect(res.ok()).toBeTruthy();
    });

    test('missing submissions endpoint returns data', async ({ request }) => {
        const res = await authGet(request, '/analytics/missing-submissions');
        expect(res.ok()).toBeTruthy();
    });

    test('low enrollment endpoint returns data', async ({ request }) => {
        const res = await authGet(request, '/analytics/low-enrollment');
        expect(res.ok()).toBeTruthy();
    });
});

// ─── Students ───────────────────────────────────────────────────────────────

test.describe('API: Students', () => {
    test('can list students with filters', async ({ request }) => {
        const res = await authGet(request, '/students?page=1&per_page=10');
        expect(res.ok()).toBeTruthy();
        const body = await res.json();
        expect(body).toHaveProperty('data');
        expect(Array.isArray(body.data)).toBeTruthy();
    });

    test('can view archived students', async ({ request }) => {
        const res = await authGet(request, '/students/archive');
        expect(res.ok()).toBeTruthy();
        const body = await res.json();
        expect(body).toBeDefined();
    });
});

// ─── Activity Logs ──────────────────────────────────────────────────────────

test.describe('API: Activity Logs', () => {
    test('can list activity logs', async ({ request }) => {
        const res = await authGet(request, '/activity-logs');
        expect(res.ok()).toBeTruthy();
    });

    test('can filter activity logs by entity type', async ({ request }) => {
        const res = await authGet(request, '/activity-logs?entity_type=track');
        expect(res.ok()).toBeTruthy();
    });

    test('can get available actions', async ({ request }) => {
        const res = await authGet(request, '/activity-logs/actions');
        expect(res.ok()).toBeTruthy();
    });
});

// ─── Notes CRUD ─────────────────────────────────────────────────────────────

test.describe('API: Notes CRUD', () => {
    test('full note lifecycle: create -> read -> update -> delete', async ({ request }) => {
        // Create (entity_id must be a string per NoteController validation)
        const createRes = await authPost(request, '/notes', {
            entity_type: 'student',
            entity_id: '1',
            content: 'Playwright test note',
            category: 'general',
        });

        if (createRes.ok()) {
            const created = await createRes.json();
            const noteId = created.note_id || created.id || created.data?.note_id || created.data?.id;

            if (noteId) {
                // Read
                const readRes = await authGet(request, `/notes/student/1`);
                expect(readRes.ok()).toBeTruthy();

                // Update
                const updateRes = await authPut(request, `/notes/${noteId}`, {
                    content: 'Updated Playwright note',
                });
                expect(updateRes.ok()).toBeTruthy();

                // Delete
                const deleteRes = await authDelete(request, `/notes/${noteId}`);
                expect([200, 204].includes(deleteRes.status())).toBeTruthy();
            }
        } else {
            // If no student with ID 1 exists, at least verify 422 (validation) not 500
            expect([422, 404]).toContain(createRes.status());
        }
    });
});

// ─── Academic Years ─────────────────────────────────────────────────────────

test.describe('API: Academic Years', () => {
    test('can list academic years', async ({ request }) => {
        const res = await authGet(request, '/admin/academic-years');
        expect(res.ok()).toBeTruthy();
        const body = await res.json();
        expect(Array.isArray(body) || Array.isArray(body.data)).toBeTruthy();
    });
});
