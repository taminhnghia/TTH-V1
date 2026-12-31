import { test, expect } from '@playwright/test';

test.describe('TIM TECH HUB V3.9.0 Smoke E2E', () => {
  test('API health, adapters status, and testing matrix respond honestly', async ({ request }) => {
    const health = await request.get('/api/health');
    expect(health.status()).toBe(200);
    const hJson = await health.json();
    expect(hJson.ok).toBe(true);
    expect(hJson.schemaVersion).toBe('3.9.0');

    const live = await request.get('/api/health/live');
    expect(live.status()).toBe(200);
    const lJson = await live.json();
    expect(lJson.ok).toBe(true);
    expect(lJson.version).toBe('3.9.0');

    const ready = await request.get('/api/health/ready');
    expect(ready.status()).toBe(200);
    const rJson = await ready.json();
    expect(rJson.ok).toBe(true);
    expect(rJson.status).toBe('ready');
    expect(rJson.dbReady).toBe(true);
    expect(rJson.snapshotLoaded).toBe(true);

    const adapters = await request.get('/api/adapters/status');
    expect(adapters.status()).toBe(200);
    const aJson = await adapters.json();
    expect(Array.isArray(aJson.adapters)).toBe(true);
    expect(aJson.adapters.length).toBe(16);
    expect(
      aJson.adapters.some(
        (a: { id: string; state: string }) => a.id === 'google_ai_studio' && a.state === 'MANUAL_HANDOFF'
      )
    ).toBe(true);

    const matrix = await request.get('/api/testing/matrix');
    expect(matrix.status()).toBe(200);
    const mJson = await matrix.json();
    expect(Array.isArray(mJson.checks)).toBe(true);
  });

  test('Navigation and One Command CTA work on real Desktop and Mobile surfaces', async ({ page, isMobile }) => {
    await page.goto('/');
    await expect(page.locator('[data-app-ready="true"][data-store-ready="true"]')).toBeVisible();

    if (isMobile) {
      // Confirm hidden desktop sidebar is NOT used on mobile
      await expect(page.getByTestId('desktop-sidebar')).toBeHidden();

      const bottomNav = page.getByTestId('mobile-bottom-nav');
      await expect(bottomNav).toBeVisible();
      await expect(bottomNav.getByRole('button', { name: 'Tổng quan' })).toBeVisible();
      await expect(bottomNav.getByRole('button', { name: 'Dự án' })).toBeVisible();
      await expect(bottomNav.getByRole('button', { name: /Phê duyệt/ })).toBeVisible();

      // Open real mobile navigation drawer via "Thêm" button
      await bottomNav.getByRole('button', { name: 'Thêm' }).click();
      const drawer = page.getByTestId('mobile-nav-drawer');
      await expect(drawer).toBeVisible();
      await expect(drawer.getByText('TIM TECH HUB')).toBeVisible();
      await expect(drawer.getByRole('button', { name: 'Trung tâm AI' })).toBeVisible();

      // Close drawer cleanly via close button
      await drawer.getByRole('button', { name: /Đóng menu|Close menu/i }).click();
      await expect(drawer).toBeHidden();

      // Verify One Command CTA inside mobile bottom nav navigates to Factory
      await bottomNav.getByRole('button', { name: 'One Command' }).click();
      await expect(page).toHaveURL(/#\/factory$/);
    } else {
      const sidebar = page.getByTestId('desktop-sidebar');
      await expect(sidebar).toBeVisible();
      await expect(sidebar.getByText('TIM TECH HUB')).toBeVisible();
      await expect(sidebar.getByRole('button', { name: 'Tổng quan' })).toBeVisible();
      await expect(sidebar.getByRole('button', { name: 'Trung tâm AI' })).toBeVisible();
      await expect(sidebar.getByRole('button', { name: /Trung tâm dự án/i })).toBeVisible();
      await expect(sidebar.getByRole('button', { name: /Yêu cầu phê duyệt/i })).toBeVisible();

      // Verify One Command CTA navigates to Factory
      await sidebar.getByRole('button', { name: 'One Command' }).click();
      await expect(page).toHaveURL(/#\/factory$/);
    }
  });

  test('Command Palette supports Ctrl+K, Cmd+K, click trigger, Escape, close button, and focus restore', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('[data-shortcuts-ready="true"][data-store-ready="true"]')).toBeVisible();

    const dialog = page.getByTestId('command-palette');
    const input = page.getByTestId('command-palette-input');
    const trigger = page.getByTestId('command-palette-trigger');

    // 1. Open with Ctrl+K and verify autofocus
    await page.keyboard.press('Control+k');
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();

    // 2. Close with Escape
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // 3. Open with Cmd+K (Meta+k) and verify autofocus
    await page.keyboard.press('Meta+k');
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();

    // 4. Close via explicit close button
    await dialog.getByRole('button', { name: /Đóng bảng lệnh nhanh|Close Command Palette/i }).click();
    await expect(dialog).toBeHidden();

    // 5. Open via header button click (Desktop & Mobile), close with Escape, and verify focus restore
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
