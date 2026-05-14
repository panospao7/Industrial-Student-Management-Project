import { test, expect } from '@playwright/test';

/**
 * Smoke Tests — fast sanity checks that the app boots and the backend is reachable.
 */

const FRONTEND_BASE = '/';
const BACKEND_BASE = 'http://127.0.0.1:8000/api';

test.describe('Smoke Tests', () => {
    test('Simple page load', async ({ page }) => {
        await page.goto(FRONTEND_BASE);
        await expect(page).toHaveTitle(/.+/); // Page has a non-empty title
    });

    test('Login page loads with correct title', async ({ page }) => {
        await page.goto('/login');
        await expect(page).toHaveTitle(/Login|Track|Academic|Dashboard/i);
    });

    test('Login page renders Google sign-in or login form', async ({ page }) => {
        await page.goto('/login');

        const loginControl = page
            .locator(
                'input[type="email"], button:has-text("Google"), button:has-text("Sign in"), button:has-text("Login")',
            )
            .first();
        await expect(loginControl).toBeVisible({ timeout: 15000 });
    });

    test('Backend health check is reachable', async ({ request }) => {
        // Verify backend responds on a known endpoint
        const res = await request.get(`${BACKEND_BASE}/auth/google/redirect`, {
            headers: { Accept: 'application/json' },
            maxRedirects: 0,
        });
        // Any non-500 response proves the backend is alive
        expect(res.status()).toBeLessThan(500);
    });

    test('Unauthenticated API request returns 401', async ({ request }) => {
        const res = await request.get(`${BACKEND_BASE}/tracks`, {
            headers: { Accept: 'application/json' },
        });
        expect([401, 403]).toContain(res.status());
    });
});
