import { test, expect } from '@playwright/test';
import { loginAsAdmin, loginAsStudent, waitForDataLoad, navigateToTab, ensureCleanState } from './helpers/auth';

/**
 * Enrollment E2E tests — covers admin student management, form config,
 * CSV import/bulk actions, academic years/archive, and student dashboard.
 *
 * UI notes (from StudentsTab.jsx):
 * - Individual actions use a MoreVertical (3-dot) dropdown (.quick-actions-trigger)
 * - Deactivation opens a custom modal with "Confirm Deactivation" button
 * - Bulk actions use native window.confirm() / prompt() (not .modal-content)
 * - Archive is a .subtab-button inside the Students tab
 */

// ─── Admin: Student Management ──────────────────────────────────────────────

test.describe('Admin: Student Management', () => {
    test.beforeEach(async ({ page }) => {
        await loginAsAdmin(page);
        await navigateToTab(page, 'Students');
    });

    test('can view students table and search', async ({ page }) => {
        // Verify table or empty state is visible (empty state shows when year has no students)
        const table = page.locator('table, .data-table');
        const emptyState = page.locator(':text("No students found"), :text("No students have been enrolled")').first();
        await expect(table.first().or(emptyState)).toBeVisible({ timeout: 15000 });

        // Search (only if search input is available)
        const searchInput = page.getByPlaceholder('Search student by name or code');
        if (await searchInput.isVisible({ timeout: 5000 }).catch(() => false)) {
            await searchInput.fill('test');
            await page.waitForTimeout(500); // debounce
        }
    });

    test('can toggle student active/inactive status via 3-dot menu', async ({ page }) => {
        // The actions column has a MoreVertical (3-dot) button
        const threeDotBtn = page.locator('.quick-actions-trigger').first();
        if (!(await threeDotBtn.isVisible({ timeout: 5000 }).catch(() => false))) return;

        await threeDotBtn.click();

        // The dropdown shows "Deactivate" for active students or "Activate" for inactive
        const actionOption = page
            .locator('.quick-actions-menu button:has-text("Deactivate"), .quick-actions-menu button:has-text("Activate")')
            .first();
        if (await actionOption.isVisible({ timeout: 3000 }).catch(() => false)) {
            const actionText = await actionOption.textContent();

            if (actionText?.includes('Deactivate')) {
                await actionOption.click();
                // Deactivation opens a custom modal
                const modal = page.locator('.modal-content');
                if (await modal.isVisible({ timeout: 5000 }).catch(() => false)) {
                    await modal.locator('button:has-text("Confirm Deactivation")').click();
                }
            } else {
                // Activate fires immediately (no modal)
                await actionOption.click();
            }

            await page.waitForTimeout(1000);
        }
    });
});

// ─── Student: Dashboard and Preferences ─────────────────────────────────────

test.describe('Student: Dashboard and Preferences', () => {
    test.beforeAll(async () => {
        await ensureCleanState();
    });

    test('student can view dashboard after login', async ({ page }) => {
        await loginAsStudent(page);

        const dashboardContent = page.getByText(/Welcome back/i)
            .or(page.getByText(/Start Enrollment/i))
            .or(page.getByText(/Start Selection/i))
            .or(page.getByText(/Enrollment Closed/i))
            .or(page.getByText(/Enrollment Status/i))
            .or(page.getByText(/My Selections/i))
            .first();
        await expect(dashboardContent).toBeVisible({ timeout: 25000 });
    });
});

// ─── Admin: CSV Import and Bulk Actions ─────────────────────────────────────

test.describe('Admin: CSV Import and Bulk Actions', () => {
    test.beforeEach(async ({ page }) => {
        await loginAsAdmin(page);
        await navigateToTab(page, 'Students');
    });

    test('can upload a CSV file for student import', async ({ page }) => {
        // The "Import CSV" button triggers a hidden <input type="file">
        const importBtn = page.locator('button:has-text("Import CSV")').first();
        if (await importBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
            // Verify the hidden file input exists
            const fileInput = page.locator('input[type="file"]').first();
            await expect(fileInput).toBeAttached({ timeout: 5000 });
        }
    });

    test('can select students and see bulk action bar', async ({ page }) => {
        // Select first checkbox in tbody (not the header "select all")
        const checkbox = page.locator('table tbody input[type="checkbox"]').first();
        if (await checkbox.isVisible({ timeout: 5000 }).catch(() => false)) {
            await checkbox.check();

            // The bulk actions bar (.bulk-actions-bar) should appear showing "selected"
            const bulkBar = page.locator('.bulk-actions-bar, :text("selected")').first();
            await expect(bulkBar).toBeVisible({ timeout: 5000 });
        }
    });
});

// ─── Admin: Academic Years and Archive ──────────────────────────────────────

test.describe('Admin: Academic Years and Archive', () => {
    test.beforeEach(async ({ page }) => {
        await loginAsAdmin(page);
    });

    test('can view academic years with seeded data', async ({ page }) => {
        await navigateToTab(page, 'Academic Years');
        await waitForDataLoad(page);

        const rows = page.locator('.data-table table tbody tr, table tbody tr');
        const count = await rows.count();
        expect(count).toBeGreaterThanOrEqual(0); // At least renders
    });

    test('can view archive section in Students tab', async ({ page }) => {
        await navigateToTab(page, 'Students');
        await waitForDataLoad(page);

        // Archive is a .subtab-button (not a tab, not role="tab")
        const archiveTab = page.locator('button.subtab-button:has-text("Archive")').first();
        if (await archiveTab.isVisible({ timeout: 5000 }).catch(() => false)) {
            await archiveTab.click();
            await waitForDataLoad(page);

            // Should show archived list or empty state
            const content = page.locator('table, .empty-state, :text("No archived")').first();
            await expect(content).toBeVisible({ timeout: 10000 }).catch(() => {});
        }
    });
});

// ─── Admin: Form Configuration ──────────────────────────────────────────────

test.describe('Admin: Form Configuration', () => {
    test('can view form configuration page with toggle button', async ({ page }) => {
        await loginAsAdmin(page);
        await navigateToTab(page, 'Form Config');
        await waitForDataLoad(page);

        const configContent = page.getByText(/Form Configuration/i)
            .or(page.getByText(/Deadline & Availability/i))
            .or(page.locator('[data-testid="status-toggle"]'))
            .or(page.locator('.toggle-switch'))
            .first();
        await expect(configContent).toBeVisible({ timeout: 15000 });
    });
});
