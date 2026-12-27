import { test, expect } from '@playwright/test';

test.describe('TIM TECH HUB V3.2.1 Smoke E2E', () => {
  test('API health, adapters status, and testing matrix respond honestly', async ({ request }) => {
    const health = await request.get('/api/health');
    expect(health.status()).toBe(200);
    const hJson = await health.json();
    expect(hJson.ok).toBe(true);
    expect(hJson.schemaVersion).toBe('3.2.1');

    const live = await request.get('/api/health/live');
    expect(live.status()).toBe(200);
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
    expect(aJson.adapters.length).toBe(15);
    expect(aJson.adapters.some((a: { id: string; state: string }) => a.id === 'google_ai_studio' && a.state === 'MANUAL_HANDOFF')).toBe(true);

    const matrix = await request.get('/api/testing/matrix');
    expect(matrix.status()).toBe(200);
    const mJson = await matrix.json();
    expect(Array.isArray(mJson.checks)).toBe(true);
  });

  test('Shell loads with compact 8-group navigation and One Command CTA', async ({ page, isMobile }) => {
    await page.goto('/');
    await expect(page.getByText('TIM TECH HUB').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /One Command/i }).first()).toBeVisible();
    await expect(page.getByText('Tổng quan').first()).toBeVisible();
    if (!isMobile) {
      await expect(page.getByText('Trung tâm AI').first()).toBeVisible();
    }
    await expect(page.getByText('Dự án').first()).toBeVisible();
    await expect(page.getByText('Phê duyệt').first()).toBeVisible();
  });

  test('Command Palette opens with Ctrl+K / button click', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog')).toBeVisible();
  });
});
