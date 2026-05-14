import { test, expect } from '@playwright/test';
import { loginAsAdmin, waitForDataLoad, navigateToTab, ensureCleanState } from './helpers/auth';

const API_BASE = process.env.E2E_API_BASE || 'http://127.0.0.1:8000/api';
const ADMIN_TOKEN = process.env.E2E_ADMIN_TOKEN || 'test-admin-token';

test.describe('Track Management', () => {
    test.beforeAll(async () => {
        await ensureCleanState();
    });

    test.beforeEach(async ({ page, request }) => {
        // Ensure form is closed so module/track deletes are not blocked by requires_confirmation
        await request.put(`${API_BASE}/admin/form-config/status`, {
            headers: {
                Authorization: `Bearer ${ADMIN_TOKEN}`,
                'Content-Type': 'application/json',
                Accept: 'application/json',
            },
            data: { status: 'closed' },
        }).catch(() => {});
        await loginAsAdmin(page);
        await navigateToTab(page, 'Tracks');
    });

    test('should create a published track with a core module, then delete both', async ({ page }) => {
        const trackCode = `TR-${Date.now()}`;
        const trackName = `PW Test Track ${Date.now().toString().slice(-6)}`;

        // -- Step 1: Create a module first to use as core --
        await navigateToTab(page, 'Modules');

        const moduleCode = `MOD-${Date.now()}`;
        await page.getByRole('button', { name: 'Add Module' }).click();
        await page.fill('input[placeholder="e.g. CC55200400"]', moduleCode);
        await page.fill('input[placeholder="e.g. Data Science"]', 'Required Core Module');
        await page.getByRole('button', { name: 'Publish' }).click();

        // Wait for module to appear in table (confirms mutation completed)
        await expect(page.locator('tbody').getByText(moduleCode)).toBeVisible({ timeout: 15000 });

        // -- Step 2: Create the track --
        await navigateToTab(page, 'Tracks');
        await page.getByRole('button', { name: 'Add Track' }).click();

        await page.fill('input[placeholder="e.g. CCS2300400"]', trackCode);
        await page.fill('input[placeholder="e.g. Data Science"]', trackName);

        // Select core module — type to search, then click the dropdown option
        const coreInput = page.locator('input[placeholder="Search and add core module..."]');
        await coreInput.fill(moduleCode);
        await page.waitForTimeout(500); // Wait for search results to load
        const dropdownOption = page.locator('.dropdown-item, .form-select-option, .select-option, [class*="option"]')
            .filter({ hasText: moduleCode }).first();
        // If a styled dropdown isn't found, try a more generic approach
        const option = dropdownOption.or(page.locator(`div:has-text("${moduleCode}")`).filter({ hasNotText: 'Search' }).last());
        await option.click({ timeout: 5000 }).catch(async () => {
            // Fallback: press Enter to select first search result
            await coreInput.press('Enter');
        });

        await page.getByRole('button', { name: 'Publish' }).click();

        // -- Step 3: Verify track appears --
        await expect(page.locator('tbody').getByText(trackCode)).toBeVisible({ timeout: 15000 });

        const trackRow = page.locator('tbody tr').filter({ hasText: trackCode }).first();
        await expect(trackRow).toBeVisible({ timeout: 5000 });

        // -- Step 4: Delete track --
        await trackRow.locator('button[title="Delete track"]').click();
        await page.locator('.modal-content button:has-text("Delete Track")').click();
        await expect(page.locator('.modal-content')).not.toBeVisible({ timeout: 10000 });
        await expect(page.locator('tbody').getByText(trackCode)).not.toBeVisible({ timeout: 15000 });

        // -- Step 5: Cleanup module --
        await navigateToTab(page, 'Modules');
        const modRow = page.locator('tbody tr').filter({ hasText: moduleCode }).first();
        await modRow.locator('button[title="Delete module"]').click();
        await page.locator('.modal-content button:has-text("Delete Module")').click();
        await expect(page.locator('.modal-content')).not.toBeVisible({ timeout: 10000 });
        // Wait for refetch to complete after delete
        await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
        await expect(page.locator('tbody').getByText(moduleCode)).not.toBeVisible({ timeout: 20000 });
    });

    test('should create a draft track, add a module, then publish', async ({ page }) => {
        const trackCode = `DT-${Date.now()}`;
        const trackName = `Draft Track ${Date.now().toString().slice(-6)}`;

        // -- Step 1: Create a module first --
        await navigateToTab(page, 'Modules');

        const moduleCode = `DM-${Date.now()}`;
        await page.getByRole('button', { name: 'Add Module' }).click();
        await page.fill('input[placeholder="e.g. CC55200400"]', moduleCode);
        await page.fill('input[placeholder="e.g. Data Science"]', 'Optional Test Module');
        await page.getByRole('button', { name: 'Publish' }).click();

        // Wait for module to appear in table
        await expect(page.locator('tbody').getByText(moduleCode)).toBeVisible({ timeout: 15000 });

        // -- Step 2: Create draft track --
        await navigateToTab(page, 'Tracks');
        await page.getByRole('button', { name: 'Add Track' }).click();

        await page.fill('input[placeholder="e.g. CCS2300400"]', trackCode);
        await page.fill('input[placeholder="e.g. Data Science"]', trackName);
        await page.getByRole('button', { name: 'Save Draft' }).click();

        // Verify Draft badge
        const trackRow = page.locator('tbody tr').filter({ hasText: trackCode }).first();
        await expect(trackRow).toBeVisible({ timeout: 15000 });
        await expect(trackRow.locator('.status-badge:has-text("Draft")')).toBeVisible({ timeout: 5000 });

        // -- Step 3: Edit draft - add module and publish --
        await trackRow.click();
        await page.waitForTimeout(500);

        // Add core module
        const coreInput = page.locator('input[placeholder="Search and add core module..."]');
        await coreInput.fill(moduleCode);
        await page.waitForTimeout(500);
        const dropdownOption = page.locator('.dropdown-item, .form-select-option, .select-option, [class*="option"]')
            .filter({ hasText: moduleCode }).first();
        const option = dropdownOption.or(page.locator(`div:has-text("${moduleCode}")`).filter({ hasNotText: 'Search' }).last());
        await option.click({ timeout: 5000 }).catch(async () => {
            await coreInput.press('Enter');
        });

        await page.getByRole('button', { name: /Publish/i }).click();

        const trackRowAfter = page.locator('tbody tr').filter({ hasText: trackCode }).first();
        await expect(trackRowAfter.locator('.status-badge:has-text("Published")')).toBeVisible({ timeout: 15000 });

        // -- Step 4: Cleanup --
        await trackRowAfter.locator('button[title="Delete track"]').click();
        await page.locator('.modal-content button:has-text("Delete Track")').click();
        await expect(page.locator('.modal-content')).not.toBeVisible({ timeout: 10000 });
        await expect(page.locator('tbody').getByText(trackCode)).not.toBeVisible({ timeout: 15000 });

        await navigateToTab(page, 'Modules');
        const modRow = page.locator('tbody tr').filter({ hasText: moduleCode }).first();
        await modRow.locator('button[title="Delete module"]').click();
        await page.locator('.modal-content button:has-text("Delete Module")').click();
        await expect(page.locator('.modal-content')).not.toBeVisible({ timeout: 10000 });
        await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
        await expect(page.locator('tbody').getByText(moduleCode)).not.toBeVisible({ timeout: 20000 });
    });

    test('should display seeded tracks from the database', async ({ page }) => {
        // Wait for at least one row to appear (data loads asynchronously)
        const rows = page.locator('tbody tr');
        await expect(rows.first()).toBeVisible({ timeout: 15000 });

        const count = await rows.count();
        expect(count).toBeGreaterThan(0);

        await expect(page.getByText('Track ID')).toBeVisible();
        await expect(page.getByText('Track name')).toBeVisible();
    });
});
