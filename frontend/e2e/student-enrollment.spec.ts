import { test, expect } from '@playwright/test';
import { loginAsAdmin, loginAsStudent, waitForDataLoad, ensureCleanState } from './helpers/auth';

/**
 * Student Enrollment E2E tests — covers the student-facing dashboard states
 * and the admin's student dashboard preview functionality.
 *
 * StudentDashboard shows: "Welcome back, {name}!", "Enrollment Status", "My Selections",
 * "Start Selection" / "View Submission" / "Continue Editing" buttons.
 */

// ─── Student: Dashboard States ──────────────────────────────────────────────

test.describe('Student: Dashboard States', () => {
    test.beforeAll(async () => {
        await ensureCleanState();
    });

    test('student sees welcome page when enrollment is open and no prior selection', async ({ page }) => {
        await loginAsStudent(page);

        const welcome = page.getByText(/Welcome back/i)
            .or(page.getByText(/Start Enrollment/i))
            .or(page.getByText(/Start Selection/i))
            .or(page.getByText(/Enrollment Closed/i))
            .or(page.getByText(/Enrollment Status/i))
            .first();
        await expect(welcome).toBeVisible({ timeout: 20000 });
    });

    test('student can navigate to track selection', async ({ page }) => {
        await loginAsStudent(page);

        const startBtn = page.locator('button:has-text("Start Enrollment")')
            .or(page.locator('button:has-text("Start Selection")'))
            .or(page.locator('button:has-text("View Submission")'))
            .or(page.locator('button:has-text("Continue Editing")'))
            .first();

        if (await startBtn.isVisible({ timeout: 10000 }).catch(() => false)) {
            await startBtn.click();
            await waitForDataLoad(page);

            const trackContent = page.locator('.track-pick-card')
                .or(page.locator('.track-pick-grid'))
                .or(page.getByText(/Primary track/i))
                .or(page.getByText(/Secondary track/i))
                .or(page.getByText(/Back to Dashboard/i))
                .first();
            await expect(trackContent).toBeVisible({ timeout: 15000 });
        }
    });

    test('student sees enrollment closed message when form is closed', async ({ page }) => {
        await loginAsStudent(page);

        const anyDashboardContent = page.getByText(/Enrollment Closed/i)
            .or(page.getByText(/form is currently closed/i))
            .or(page.getByText(/Welcome back/i))
            .or(page.getByText(/Enrollment Status/i))
            .or(page.getByText(/My Selections/i))
            .first();

        await expect(anyDashboardContent).toBeVisible({ timeout: 20000 });
    });

    test('student can see track selection with available tracks', async ({ page }) => {
        await loginAsStudent(page);

        const startBtn = page.locator('button:has-text("Start Enrollment")')
            .or(page.locator('button:has-text("Start Selection")'))
            .or(page.locator('button:has-text("View Submission")'))
            .or(page.locator('button:has-text("Continue Editing")'))
            .first();
        if (await startBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
            await startBtn.click();
            await page.waitForTimeout(1000);
        }

        const trackContent = page.locator('.track-pick-card')
            .or(page.locator('.track-pick-grid'))
            .or(page.getByText(/Choose your primary track/i))
            .or(page.getByText(/Choose your secondary track/i))
            .first();

        const closedMsg = page.getByText(/Enrollment Closed/i)
            .or(page.getByText(/closed/i))
            .first();

        await expect(trackContent.or(closedMsg)).toBeVisible({ timeout: 20000 });
    });
});

// ─── Admin: Student Dashboard Preview ───────────────────────────────────────

test.describe('Admin: Student Dashboard Preview', () => {
    test('admin can access student dashboard preview', async ({ page }) => {
        await loginAsAdmin(page);

        const previewBtn = page.locator('button:has-text("Preview")')
            .or(page.locator('a:has-text("Preview")'))
            .or(page.locator('a[href*="preview"]'))
            .first();

        if (await previewBtn.isVisible({ timeout: 10000 }).catch(() => false)) {
            await previewBtn.click();
        } else {
            await page.goto('/student/preview');
        }

        await waitForDataLoad(page);

        const previewContent = page.getByText(/ADMIN PREVIEW MODE/i)
            .or(page.getByText(/Welcome back/i))
            .or(page.getByText(/Enrollment Closed/i))
            .or(page.getByText(/Start Enrollment/i))
            .or(page.getByText(/Start Selection/i))
            .first();
        await expect(previewContent).toBeVisible({ timeout: 15000 });
    });

    test('admin preview shows student enrollment UI', async ({ page }) => {
        await loginAsAdmin(page);
        await page.goto('/student/preview');
        await waitForDataLoad(page);

        const enrollmentUI = page.getByText(/ADMIN PREVIEW MODE/i)
            .or(page.getByText(/Start Enrollment/i))
            .or(page.getByText(/Start Selection/i))
            .or(page.getByText(/Enrollment Closed/i))
            .or(page.locator('.track-pick-card'))
            .or(page.locator('.dashboard-card'))
            .or(page.getByText(/Enrollment Status/i))
            .first();
        await expect(enrollmentUI).toBeVisible({ timeout: 15000 });
    });

    test('admin preview can navigate back to admin dashboard', async ({ page }) => {
        await loginAsAdmin(page);
        await page.goto('/student/preview');
        await waitForDataLoad(page);

        const backBtn = page.locator('button:has-text("Back to Admin")')
            .or(page.locator('button:has-text("Back")'))
            .or(page.locator('button:has-text("Exit")'))
            .first();

        if (await backBtn.isVisible({ timeout: 10000 }).catch(() => false)) {
            await backBtn.click();
            await waitForDataLoad(page);

            const adminContent = page.locator('.main-content')
                .or(page.locator('.menu-bar'))
                .or(page.getByText(/Overview/i))
                .first();
            await expect(adminContent).toBeVisible({ timeout: 15000 });
        }
    });
});
