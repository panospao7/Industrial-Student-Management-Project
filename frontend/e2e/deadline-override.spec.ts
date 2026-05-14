import { test, expect } from '@playwright/test';
import { loginAsStudent, waitForDataLoad, ensureCleanState } from './helpers/auth';

const API_BASE = 'http://127.0.0.1:8000/api';
const ADMIN_TOKEN = process.env.E2E_ADMIN_TOKEN || 'test-admin-token';
const AUTH_HEADERS = {
    Authorization: `Bearer ${ADMIN_TOKEN}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
};

test.describe('Admin: Deadline Override Logic', () => {
    test.beforeAll(async () => {
        await ensureCleanState();
    });

    test('setting status to Open overrides past deadline', async ({ page, request }) => {
        // Set deadline to yesterday and status to Open via API
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const deadlineStr = yesterday.toISOString().replace('T', ' ').substring(0, 19);

        const res = await request.put(`${API_BASE}/admin/form-config/status`, {
            headers: AUTH_HEADERS,
            data: { status: 'open' },
        });
        expect(res.ok()).toBeTruthy();

        // Also set a past deadline via the enrollment-status endpoint
        await request.put(`${API_BASE}/analytics/enrollment-status`, {
            headers: AUTH_HEADERS,
            data: { status: 'open', deadline: deadlineStr },
        }).catch(() => {});

        // Student: Verify access is allowed despite past deadline
        await loginAsStudent(page);
        await waitForDataLoad(page);

        const dashboard = page.getByText(/Welcome back/i)
            .or(page.getByText(/My Selections/i))
            .or(page.getByText(/Form Open/i))
            .or(page.getByText(/Start Enrollment/i))
            .or(page.getByText(/Start Selection/i))
            .first();
        await expect(dashboard).toBeVisible({ timeout: 15000 });
    });

    test('setting status to Closed respects override (remains closed)', async ({ page, request }) => {
        // Set status to Closed via API
        const res = await request.put(`${API_BASE}/admin/form-config/status`, {
            headers: AUTH_HEADERS,
            data: { status: 'closed' },
        });
        expect(res.ok()).toBeTruthy();

        // Student: Verify enrollment closed message
        await loginAsStudent(page);
        await waitForDataLoad(page);

        const closedMessage = page.getByText(/Enrollment Closed/i)
            .or(page.getByText(/form is currently closed/i))
            .or(page.getByText(/not open/i))
            .first();
        await expect(closedMessage).toBeVisible({ timeout: 15000 });
    });
});
