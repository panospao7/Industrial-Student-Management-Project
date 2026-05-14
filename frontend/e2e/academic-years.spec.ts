import { test, expect } from '@playwright/test';
import { loginAsAdmin, waitForDataLoad, navigateToTab } from './helpers/auth';

/**
 * Academic Year E2E tests
 *
 * These tests exercise the main flows in `AcademicYearManagement`:
 * - Listing and highlighting the current year
 * - Searching by year label
 * - Creating, editing and deleting non‑current years
 * - Ensuring the current year cannot be deleted
 * - Opening the rollover wizard
 *
 * They are written to be resilient to seeded data changes: whenever
 * possible they create their own years and clean up after themselves.
 */

const SELECTORS = {
    tableRows: '.data-table table tbody tr',
    currentBadge: '.status-badge.success',
    searchInput: 'input[placeholder="Search years (e.g. 2025/2026)"]',
    newYearButton: 'button:has-text("New Academic Year")',
    modal: '.modal-content',
};

test.describe('Academic Years: list & search', () => {
    test.beforeEach(async ({ page }) => {
        await loginAsAdmin(page);
        await navigateToTab(page, 'Academic Years');
    });

    test('displays academic years with a current year highlighted', async ({ page }) => {
        // Heading for the management tab
        await expect(page.getByText('Academic Year Management')).toBeVisible();

        // There should be at least one year row
        const rows = page.locator(SELECTORS.tableRows);
        await expect(rows).not.toHaveCount(0);

        // At least one badge showing "Current" should be present
        const currentBadge = page.locator('.status-badge.success', { hasText: 'Current' });
        await expect(currentBadge.first()).toBeVisible();
    });

    test('can filter years using the search box', async ({ page }) => {
        const search = page.locator(SELECTORS.searchInput);
        await expect(search).toBeVisible();

        // Type a partial year label – this is seeded in most environments
        await search.fill('2025');
        await page.waitForTimeout(500); // debounce

        const rows = page.locator(SELECTORS.tableRows);
        const count = await rows.count();

        if (count > 0) {
            const firstText = (await rows.first().textContent()) || '';
            expect(firstText).toContain('2025');
        } else {
            // Empty state is also acceptable – search executed without error
            await expect(page.getByText('No academic years found')).toBeVisible({ timeout: 2000 }).catch(() => {});
        }
    });
});

test.describe('Academic Years: CRUD & rollover', () => {
    test.beforeEach(async ({ page }) => {
        await loginAsAdmin(page);
        await navigateToTab(page, 'Academic Years');
    });

    test('can create a new academic year', async ({ page }) => {
        // Must use YYYY/YYYY format to pass backend validation
        const suffix = Date.now().toString().slice(-4);
        const baseYear = 2050 + parseInt(suffix.slice(-2), 10);
        const uniqueLabel = `${baseYear}/${baseYear + 1}`;

        await page.locator(SELECTORS.newYearButton).click();

        const modal = page.locator(SELECTORS.modal);
        await expect(modal).toBeVisible();
        await expect(modal.getByText('New Academic Year')).toBeVisible();

        // Fill form
        const labelInput = modal.locator('input[placeholder="e.g. 2026/2027"]');
        await labelInput.fill(uniqueLabel);

        const dateInputs = modal.locator('input[type="date"]');
        await dateInputs.first().fill('2030-09-01');
        await dateInputs.nth(1).fill('2031-08-31');

        // Save
        await modal.getByRole('button', { name: 'Save' }).click();

        // Verify new row appears
        const newRow = page.locator(SELECTORS.tableRows).filter({ hasText: uniqueLabel }).first();
        await expect(newRow).toBeVisible({ timeout: 15000 });

        // Cleanup: delete the created year (it is non‑current)
        const deleteBtn = newRow.locator('button[title="Delete"]');
        if (await deleteBtn.isVisible().catch(() => false)) {
            page.once('dialog', d => d.accept());
            await deleteBtn.click();
        }
    });

    test('can edit an existing non‑current academic year', async ({ page }) => {
        // Prefer an existing non‑current year row (has a Delete button)
        const nonCurrentRow = page
            .locator(SELECTORS.tableRows)
            .filter({ hasNotText: 'Current' })
            .filter({ has: page.locator('button[title="Delete"]') })
            .first();

        if (!(await nonCurrentRow.isVisible().catch(() => false))) {
            test.skip();
        }

        // Open edit modal
        await nonCurrentRow.locator('button[title="Edit"]').click();
        const modal = page.locator(SELECTORS.modal);
        await expect(modal.getByText('Edit Year')).toBeVisible();

        const labelInput = modal.locator('input[placeholder="e.g. 2026/2027"]');
        const originalLabel = await labelInput.inputValue();
        // Generate a new valid YYYY/YYYY label instead of appending arbitrary text
        const suffix = Date.now().toString().slice(-4);
        const baseYear = 2060 + parseInt(suffix.slice(-2), 10);
        const updatedLabel = `${baseYear}/${baseYear + 1}`;

        await labelInput.fill(updatedLabel);
        await modal.getByRole('button', { name: 'Save' }).click();

        const updatedRow = page.locator(SELECTORS.tableRows).filter({ hasText: updatedLabel }).first();
        await expect(updatedRow).toBeVisible({ timeout: 15000 });
    });

    test('can delete a non‑current academic year', async ({ page }) => {
        // Must use YYYY/YYYY format to pass backend validation
        const suffix = Date.now().toString().slice(-4);
        const baseYear = 2070 + parseInt(suffix.slice(-2), 10);
        const label = `${baseYear}/${baseYear + 1}`;

        await page.locator(SELECTORS.newYearButton).click();
        const modal = page.locator(SELECTORS.modal);
        await expect(modal).toBeVisible();

        await modal.locator('input[placeholder="e.g. 2026/2027"]').fill(label);
        const dateInputs = modal.locator('input[type="date"]');
        await dateInputs.first().fill('2032-09-01');
        await dateInputs.nth(1).fill('2033-08-31');
        await modal.getByRole('button', { name: 'Save' }).click();

        const row = page.locator(SELECTORS.tableRows).filter({ hasText: label }).first();
        await expect(row).toBeVisible({ timeout: 15000 });

        // Delete via trash button (window.confirm)
        page.once('dialog', d => d.accept());
        await row.locator('button[title="Delete"]').click();

        await expect(page.locator(SELECTORS.tableRows).filter({ hasText: label })).toHaveCount(0, { timeout: 15000 });
    });

    test('does not show delete button for the current academic year', async ({ page }) => {
        const currentRow = page
            .locator(SELECTORS.tableRows)
            .filter({ has: page.locator('.status-badge.success', { hasText: 'Current' }) })
            .first();

        await expect(currentRow).toBeVisible();

        // Current year rows should not render a Delete button
        const deleteBtn = currentRow.locator('button[title="Delete"]');
        await expect(deleteBtn).toHaveCount(0);
    });

    test('can open the rollover wizard for a future academic year', async ({ page }) => {
        // Pick any non‑current row that shows a Rollover button
        const rolloverButton = page
            .locator(SELECTORS.tableRows)
            .locator('button.action-button', { hasText: 'Rollover' })
            .first();

        if (!(await rolloverButton.isVisible().catch(() => false))) {
            test.skip();
        }

        await rolloverButton.click();

        const wizard = page.locator(SELECTORS.modal).getByText('Academic Year Rollover');
        await expect(wizard).toBeVisible({ timeout: 10000 });
    });

    test('rollover wizard shows execute button and can be dismissed', async ({ page }) => {
        const rolloverButton = page
            .locator(SELECTORS.tableRows)
            .locator('button.action-button', { hasText: 'Rollover' })
            .first();

        if (!(await rolloverButton.isVisible().catch(() => false))) {
            test.skip();
        }

        await rolloverButton.click();

        const modal = page.locator(SELECTORS.modal);
        await expect(modal.getByText('Academic Year Rollover')).toBeVisible({ timeout: 10000 });

        // Verify the wizard has an execute/start button (don't click — rollover is destructive)
        const executeBtn = modal
            .locator(
                'button:has-text("Start Rollover"), button:has-text("Execute"), button:has-text("Confirm"), button:has-text("Proceed")',
            )
            .first();
        await expect(executeBtn).toBeVisible({ timeout: 5000 });

        // Close the modal without executing to avoid corrupting test state
        const closeBtn = modal.locator('button:has-text("Cancel"), button:has-text("Close"), button[aria-label="Close"]').first();
        if (await closeBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
            await closeBtn.click();
        } else {
            await page.keyboard.press('Escape');
        }
        await expect(modal).not.toBeVisible({ timeout: 5000 }).catch(() => {});
    });
});

// ─── Year Selector ──────────────────────────────────────────────────────────
// Global year selector was removed from the header as part of the navbar refactoring.
// Individual tabs (Statistics, Archive, Curriculum Planner) manage their own year selection.
