import { test, expect } from '@playwright/test';
import { loginAsAdmin } from './helpers/auth';

test.describe('Admin Layout', () => {
    test('admin dashboard renders main content after login', async ({ page }) => {
        await loginAsAdmin(page);
        // The admin layout renders .main-content with a .menu-bar inside
        await expect(page.locator('.main-content, .menu-bar').first()).toBeVisible();
    });
});
