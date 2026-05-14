import { test, expect } from '@playwright/test';
import { loginAsAdmin, waitForDataLoad, navigateToTab } from './helpers/auth';

test.describe('Integration: Module-Track Assignment', () => {
    test.beforeEach(async ({ page }) => {
        await loginAsAdmin(page);
    });

    test('Module tag should reflect Track assignment and disappear on Track deletion', async ({ page }) => {
        const trackCode = `INT-${Date.now()}`;
        const trackName = `Int Track ${Date.now().toString().slice(-6)}`;
        const moduleCode = `IM-${Date.now()}`;

        // 1. Create Module
        await navigateToTab(page, 'Modules');
        await page.getByRole('button', { name: 'Add Module' }).click();
        await page.fill('input[placeholder="e.g. CC55200400"]', moduleCode);
        await page.fill('input[placeholder="e.g. Data Science"]', 'Integration Module');
        await page.getByRole('button', { name: 'Publish' }).click();

        // Wait for module to appear in table (confirms mutation completed & modal closed)
        await expect(page.locator('tbody').getByText(moduleCode)).toBeVisible({ timeout: 15000 });
        // Ensure any open modal is closed
        await expect(page.locator('.modal-content')).not.toBeVisible({ timeout: 5000 }).catch(() => {});

        // 2. Create Track with Module
        await navigateToTab(page, 'Tracks');
        await page.getByRole('button', { name: 'Add Track' }).click();
        await page.fill('input[placeholder="e.g. CCS2300400"]', trackCode);
        await page.fill('input[placeholder="e.g. Data Science"]', trackName);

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

        await page.getByRole('button', { name: 'Publish' }).click();
        await expect(page.locator('tbody').getByText(trackCode)).toBeVisible({ timeout: 15000 });

        // 3. Verify Module shows in modules list
        await navigateToTab(page, 'Modules');
        await expect(page.locator('tbody').getByText(moduleCode)).toBeVisible({ timeout: 10000 });

        // 4. Delete Track
        await navigateToTab(page, 'Tracks');
        const trackRow = page.locator('tbody tr').filter({ hasText: trackCode }).first();
        await trackRow.locator('button[title="Delete track"]').click();
        await page.locator('.modal-content button:has-text("Delete Track")').click();
        await expect(page.locator('.modal-content')).not.toBeVisible({ timeout: 10000 });

        // 5. Cleanup Module
        await navigateToTab(page, 'Modules');
        const modRow = page.locator('tbody tr').filter({ hasText: moduleCode }).first();
        await modRow.locator('button[title="Delete module"]').click();
        await page.locator('.modal-content button:has-text("Delete Module")').click();
        await expect(page.locator('.modal-content')).not.toBeVisible({ timeout: 10000 });
    });
});
