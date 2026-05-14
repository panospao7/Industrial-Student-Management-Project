import { test, expect } from '@playwright/test';
import { loginAsAdmin, waitForDataLoad, navigateToTab } from './helpers/auth';

test.describe('Module Management', () => {
    test.beforeEach(async ({ page }) => {
        await loginAsAdmin(page);
        await navigateToTab(page, 'Modules');
    });

    test('should create a published module, verify it appears, then delete it', async ({ page }) => {
        const moduleCode = `TEST-${Date.now()}`;
        const moduleName = 'Test Module Published';

        // 1. Open Add Module modal
        await page.getByRole('button', { name: 'Add Module' }).click();

        // 2. Fill in details
        await page.fill('input[placeholder="e.g. CC55200400"]', moduleCode);
        await page.fill('input[placeholder="e.g. Data Science"]', moduleName);
        await page.fill('textarea', 'This is a test module created by Playwright');

        // 3. Click Publish
        await page.getByRole('button', { name: 'Publish' }).click();

        // 4. Verify it appears in the table
        await expect(page.locator('tbody').getByText(moduleCode)).toBeVisible({ timeout: 15000 });
        // Use more specific selector for the name to avoid matching "Published" in the text
        await expect(page.locator('tbody tr .module-name').getByText(moduleName).first()).toBeVisible({ timeout: 5000 });

        const row = page.locator('tbody tr').filter({ hasText: moduleCode }).first();
        await expect(row).toBeVisible({ timeout: 5000 });
        await expect(row.locator('.status-badge:has-text("Published")')).toBeVisible({ timeout: 5000 });

        // 5. Delete it (button has title="Delete module")
        await row.locator('button[title="Delete module"]').click();

        // 6. Confirm deletion in modal
        await page.locator('.modal-content button:has-text("Delete Module")').click();

        // 7. Verify it is gone
        await expect(page.getByText(moduleCode)).not.toBeVisible({ timeout: 15000 });
    });

    test('should create a draft module, then publish it', async ({ page }) => {
        const moduleCode = `DRAFT-${Date.now()}`;
        const moduleName = 'Test Draft Module';

        // 1. Create as draft
        await page.getByRole('button', { name: 'Add Module' }).click();
        await page.fill('input[placeholder="e.g. CC55200400"]', moduleCode);
        await page.fill('input[placeholder="e.g. Data Science"]', moduleName);
        await page.getByRole('button', { name: 'Save Draft' }).click();

        // 2. Verify Draft badge
        const row = page.locator('tbody tr').filter({ hasText: moduleCode }).first();
        await expect(row).toBeVisible({ timeout: 15000 });
        await expect(row.locator('.status-badge:has-text("Draft")')).toBeVisible({ timeout: 5000 });

        // 3. Click row to edit
        await row.click();
        await page.waitForTimeout(500);

        // 4. Verify form is pre-filled (using attribute selector for better compatibility)
        await expect(page.locator(`input[value="${moduleCode}"]`)).toBeVisible({ timeout: 10000 });

        // 5. Publish
        await page.getByRole('button', { name: /Publish/i }).click();

        // 6. Verify status changed (re-query row after possible re-render)
        const rowAfter = page.locator('tbody tr').filter({ hasText: moduleCode }).first();
        await expect(rowAfter.locator('.status-badge:has-text("Published")')).toBeVisible({ timeout: 15000 });

        // 7. Cleanup
        await rowAfter.locator('button[title="Delete module"]').click();
        await page.locator('.modal-content button:has-text("Delete Module")').click();
    });

    test('should show validation error when creating module without required fields', async ({ page }) => {
        await page.getByRole('button', { name: 'Add Module' }).click();
        await page.waitForTimeout(500);

        // Register dialog handler BEFORE clicking — alert() blocks JS until accepted
        let dialogMessage = '';
        page.once('dialog', async (dialog) => {
            dialogMessage = dialog.message();
            await dialog.accept();
        });

        // Try to publish without filling anything
        await page.getByRole('button', { name: 'Publish' }).click();

        // Verify the alert contained the expected validation message
        expect(dialogMessage).toContain('Please fill in all required fields');
    });

    test('should filter modules by search', async ({ page }) => {
        // We assume there are some modules already (seeded or created in previous tests if they didn't cleanup)
        // Let's create one specifically to search for it
        const uniqueId = `SEARCH-${Date.now()}`;
        await page.getByRole('button', { name: 'Add Module' }).click();
        await page.fill('input[placeholder="e.g. CC55200400"]', uniqueId);
        await page.fill('input[placeholder="e.g. Data Science"]', 'Searchable Module');
        await page.getByRole('button', { name: 'Save Draft' }).click();

        // Now search for it
        await page.fill('input[placeholder="Search modules by name or code"]', uniqueId);

        // Verify only our module (or at least our module) is visible
        await expect(page.locator('tbody tr').filter({ hasText: uniqueId })).toBeVisible();

        // Cleanup search and module
        await page.fill('input[placeholder="Search modules by name or code"]', '');
        const row = page.locator('tbody tr').filter({ hasText: uniqueId }).first();
        await row.locator('button[title="Delete module"]').click();
        await page.locator('.modal-content button:has-text("Delete Module")').click();
    });
});
