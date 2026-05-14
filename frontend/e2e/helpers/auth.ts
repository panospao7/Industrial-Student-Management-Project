import { expect, Page } from '@playwright/test';

/**
 * Authentication helper for E2E tests.
 *
 * The real app uses Google OAuth — there's no email/password form.
 * For E2E tests we bypass OAuth by injecting auth tokens directly
 * into localStorage, which is how the frontend checks authentication.
 */

const ADMIN_TOKEN = process.env.E2E_ADMIN_TOKEN || 'test-admin-token';
const STUDENT_TOKEN = process.env.E2E_STUDENT_TOKEN || 'test-student-token';

/**
 * Re-seed the database to guarantee clean state.
 * API tests (deactivate, archive, rollover) can leave the DB in an
 * unrecoverable state for browser tests; re-seeding is the only safe reset.
 */
let _seeded = false;
export async function ensureCleanState() {
    if (_seeded) return;
    _seeded = true;
    const { execSync } = require('child_process');
    execSync('php artisan db:seed --class=ComprehensiveSeeder --force', {
        cwd: require('path').resolve(__dirname, '../../../backend'),
        timeout: 30000,
        stdio: 'pipe',
    });
}

export async function loginAs(page: Page, role: 'admin' | 'student', email?: string) {
    const token = role === 'admin' ? ADMIN_TOKEN : STUDENT_TOKEN;
    const loginEmail = email || (role === 'admin' ? 'admin@example.com' : 'student@example.com');
    const userRole = role === 'admin' ? 'ADMIN' : 'STUDENT';

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        // Navigate to the app first (needed to set localStorage on the correct origin)
        await page.goto('/login');
        await page.waitForLoadState('domcontentloaded');

        // Inject auth state into localStorage (matches what AuthCallback sets)
        await page.evaluate(
            ({ token, email, role }) => {
                localStorage.setItem('auth_token', token);
                localStorage.setItem('user_role', role);
                localStorage.setItem('last_activity', Date.now().toString());
                localStorage.setItem(
                    'user',
                    JSON.stringify({
                        email,
                        role,
                        first_name: role === 'ADMIN' ? 'Test' : 'Test',
                        last_name: role === 'ADMIN' ? 'Admin' : 'Student',
                    }),
                );
            },
            { token, email: loginEmail, role: userRole },
        );

        // Navigate to the appropriate dashboard
        if (role === 'admin') {
            await page.goto('/');
        } else {
            await page.goto('/student');
        }

        await page.waitForLoadState('domcontentloaded');

        // Wait for the main content area to appear
        const mainContent = page
            .locator('.main-content, .menu-bar, .student-layout, .student-container')
            .first();

        const isVisible = await mainContent
            .waitFor({ state: 'visible', timeout: 15000 })
            .then(() => true)
            .catch(() => false);

        if (isVisible) {
            if (role === 'admin') {
                const headerNav = page.locator('.menu-bar, .header').first();
                await headerNav.waitFor({ state: 'attached', timeout: 20000 }).catch(() => { });
                await waitForDataLoad(page);
            } else {
                // Student: ensure profile loaded (not "Failed to load student profile")
                const profileError = page.locator('text=/Failed to load student profile/i');
                if (await profileError.isVisible({ timeout: 5000 }).catch(() => false)) {
                    throw new Error(
                        `loginAs(student) failed — API returned "Failed to load student profile". ` +
                        `Ensure backend is running and database is seeded: php artisan db:seed --class=ComprehensiveSeeder`
                    );
                }
                await waitForDataLoad(page);
            }
            return; // Success
        }

        // SessionManager may have redirected to /login — retry
        if (attempt < maxAttempts) {
            await page.waitForTimeout(1000);
        }
    }

    // Final attempt failed — throw descriptive error
    throw new Error(`loginAs(${role}) failed after ${maxAttempts} attempts — page never showed the dashboard`);
}

export async function loginAsAdmin(page: Page) {
    return loginAs(page, 'admin');
}

export async function loginAsStudent(page: Page) {
    return loginAs(page, 'student');
}

/**
 * Helper to wait for data tables and loaders to finish
 */
export async function waitForDataLoad(page: Page) {
    // Wait for any skeleton/loading indicators to disappear
    const skeleton = page.locator('.skeleton-container, .loading-skeleton, .animate-pulse, .loader-container');
    if (await skeleton.isVisible({ timeout: 500 }).catch(() => false)) {
        await expect(skeleton.first()).not.toBeVisible({ timeout: 30000 });
    }

    // Wait for network requests to settle
    try {
        await page.waitForLoadState('networkidle', { timeout: 15000 });
    } catch {
        // networkidle might timeout if there's a persistent connection — that's fine
    }
}

/**
 * Helper to navigate to a specific tab in the admin dashboard.
 *
 * Uses the new menu-bar structure: grouped menus with dropdowns.
 * - Overview: single-item under "Dashboard"
 * - Students, Modules, Tracks: under "Academic"
 * - Planner, Academic Years, Form Config: under "Planning"
 * - Statistics, Analytics, Activity: under "Insights"
 * - Email, Notes, Settings: under "Tools"
 */
const GROUP_MAP: Record<string, string> = {
    Overview: 'Dashboard',
    Students: 'Academic',
    Modules: 'Academic',
    Tracks: 'Academic',
    Planner: 'Planning',
    'Academic Years': 'Planning',
    'Form Config': 'Planning',
    Statistics: 'Insights',
    Analytics: 'Insights',
    Activity: 'Insights',
    Email: 'Tools',
    Notes: 'Tools',
    Settings: 'Tools',
};

export async function navigateToTab(page: Page, tabName: string) {
    const groupLabel = GROUP_MAP[tabName];
    if (!groupLabel) {
        throw new Error(`navigateToTab: unknown tab "${tabName}"`);
    }

    // AdminLayout reads activeTab from URL search params: ?tab=TabName
    // Direct URL navigation is more reliable than dropdown interactions
    await page.goto(`/?tab=${encodeURIComponent(tabName)}`);
    await page.waitForLoadState('domcontentloaded');

    // Wait for main to have ANY content (including skeleton loaders)
    await page.waitForFunction(
        () => {
            const main = document.querySelector('main');
            if (!main || main.children.length === 0) return false;
            const hasRealContent = main.querySelector(
                'table, form, .tab-content, h2, .data-table, .management-section, ' +
                '.skeleton-container, .skeleton-tab-content, .loader-container, .loading-skeleton'
            );
            return !!hasRealContent;
        },
        { timeout: 30000 },
    );

    await waitForDataLoad(page);
}
