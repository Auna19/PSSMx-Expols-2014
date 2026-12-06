import { test, expect } from '@playwright/test';

test.describe('PSSMx Expols Platform E2E Verification', () => {
  test('Landing page renders official branding, real photos, about us, and highlights', async ({ page }) => {
    await page.goto('/');

    // Official logos and title
    await expect(page).toHaveTitle(/PSSMx Expols/);
    const logo = page.locator('header img[alt="PSSMx Expols Official Crest"]');
    await expect(logo).toBeVisible();
    const logo2 = page.locator('header img[alt="Police Secondary School Minna Crest"]');
    await expect(logo2).toBeVisible();

    // Hero headline & CTAs
    await expect(
      page.getByRole('heading', { name: /One School\. One Set\. A Lifetime of Brotherhood\./i })
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Join the Alumni' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Explore Our Memories' })).toBeVisible();

    // Real school photographs
    await expect(page.locator('img[src="/images/pss-gate.jpg"]').first()).toBeVisible();
    await expect(page.locator('img[src="/images/pss-parade.jpg"]').first()).toBeVisible();
    await expect(page.locator('img[src="/images/pss-class-ss1c.jpg"]').first()).toBeVisible();

    // About Us sections
    await expect(page.getByRole('heading', { name: /Our Story, Mission & Vision/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Our Mission' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Our Vision' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Our Core Values' })).toBeVisible();

    // Real stats labels
    await expect(page.getByText('Registered Members', { exact: true })).toBeVisible();
    await expect(page.getByText('Current Available Balance')).toBeVisible();
    await expect(page.getByText('Years of Friendship')).toBeVisible();

    // Contact & Bank info
    await expect(page.getByRole('heading', { name: 'Contact the Secretariat' })).toBeVisible();
    await expect(page.getByText('Official Association Account')).toBeVisible();
  });

  test('Public gallery category filters and fullscreen lightbox work', async ({ page }) => {
    await page.goto('/gallery');
    await expect(page.getByRole('heading', { name: /Memories & Photo Archive/i })).toBeVisible();

    // Filter by School Days
    await page.getByRole('button', { name: 'School Days' }).click();
    await expect(page.getByText('Police Secondary School, Minna Main Gate')).toBeVisible();

    // Reset to All Memories and open lightbox
    await page.getByRole('button', { name: 'All Memories' }).click();
    await page.getByText('Police Secondary School, Minna Main Gate').click();

    // Lightbox modal visible with counter and close button
    await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
    await expect(page.getByText('1 / 5')).toBeVisible();

    // Next image
    await page.getByRole('button', { name: 'Next image' }).click();
    await expect(page.getByText('2 / 5')).toBeVisible();

    // Close lightbox
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('button', { name: 'Close' })).not.toBeVisible();
  });

  test('Registration page renders all required alumni fields and locks set to 2014', async ({ page }) => {
    await page.goto('/register');
    await expect(page.getByRole('link', { name: 'Back to Home' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Join PSSMx Expols \(2014 Set\)/i })).toBeVisible();

    // Verify Graduation Set is locked to 2014
    const gradSetInput = page.locator('input[value="2014"][readonly]');
    await expect(gradSetInput).toBeVisible();

    // Verify key personal & alumni sections
    await expect(page.getByText('1. Personal Details')).toBeVisible();
    await expect(page.getByText('2. Alumni & Location Details')).toBeVisible();
    await expect(page.getByText('3. Account Security')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign Up' })).toBeVisible();
  });

  test('Login and Forgot Password pages load cleanly', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('link', { name: 'Back to Home' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Welcome Back, Expol/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();

    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: 'Reset Your Password' })).toBeVisible();
  });

  test('Mobile responsiveness check has no horizontal overflow on landing page', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow).toBe(false);
  });

  test('Data Import and Claim Imported Accounts are completely removed', async ({ page }) => {
    const claimRes = await page.goto('/claim-account');
    expect(claimRes?.status()).toBe(404);

    await page.goto('/admin/import');
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/login');
    await expect(page.getByText(/Claim Imported/i)).toHaveCount(0);

    await page.goto('/register');
    await expect(page.getByText(/Claim Imported/i)).toHaveCount(0);
  });

  test('Invalid invitation token shows clear error on registration page', async ({ page }) => {
    await page.goto('/register?invite=invalid-token-123');
    await expect(page.getByText(/invalid|expired/i)).toBeVisible();
  });

  test('Financial reports API enforces authentication on the backend', async ({ request }) => {
    const res = await request.get('/api/admin/financial-reports?defaultLatest=true');
    expect(res.status()).toBe(401);
  });

  test('PWA manifest and service worker are served properly', async ({ request }) => {
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.short_name).toBe('PSSMx Expols');
    expect(manifest.display).toBe('standalone');

    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);
  });

  test('Security headers and unauthenticated admin API protections are active', async ({ request }) => {
    const homeRes = await request.get('/');
    expect(homeRes.headers()['x-frame-options']).toBe('DENY');
    expect(homeRes.headers()['x-content-type-options']).toBe('nosniff');
    expect(homeRes.headers()['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(homeRes.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(homeRes.headers()['content-security-policy']).toContain("media-src 'self' https://*.supabase.co blob: data:");

    const protectedEndpoints = [
      { method: 'get', url: '/api/admin/invitations' },
      { method: 'post', url: '/api/admin/opening-balance' },
      { method: 'post', url: '/api/admin/financial-entry' },
      { method: 'post', url: '/api/admin/create-member' },
      { method: 'post', url: '/api/admin/members/action' },
      { method: 'post', url: '/api/push/subscribe' },
      { method: 'post', url: '/api/push/notify' },
      { method: 'patch', url: '/api/admin/chat-channels' },
      { method: 'delete', url: '/api/admin/chat-channels?id=test' },
      { method: 'get', url: '/api/chat/dm' },
      { method: 'post', url: '/api/chat/dm' },
      { method: 'delete', url: '/api/chat/message?id=test' },
    ];
    for (const ep of protectedEndpoints) {
      const r = await request[ep.method](ep.url, { data: {} });
      expect([401, 403]).toContain(r.status());
    }
  });

  test('Health endpoint and offline fallback page are served properly', async ({ request }) => {
    const healthRes = await request.get('/api/health');
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.ok).toBe(true);

    const offlineRes = await request.get('/offline.html');
    expect(offlineRes.status()).toBe(200);
  });

  test('Network fallback shows red retrying notification offline and green restored notification online on web and Android viewport', async ({
    page,
    context,
  }) => {
    // 1. Desktop web check
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');

    const banner = page.getByTestId('network-status-banner');
    await expect(banner).toHaveCount(0);

    await context.setOffline(true);
    await expect(banner).toBeVisible();
    await expect(banner).toHaveAttribute('data-status', 'offline');
    await expect(banner).toHaveClass(/bg-red-600/);
    await expect(banner).toContainText('No network connection');
    await expect(banner).toContainText('Retrying...');
    const offlineBg = await banner.evaluate((el) => getComputedStyle(el).backgroundColor);

    await context.setOffline(false);
    await expect(banner).toHaveAttribute('data-status', 'restored');
    await expect(banner).toHaveClass(/bg-emerald-600/);
    await expect(banner).toContainText('Network restored');
    const restoredBg = await banner.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(restoredBg).not.toBe(offlineBg);

    // Auto-dismisses after restore
    await expect(banner).toHaveCount(0, { timeout: 6000 });

    // 2. Android / Mobile viewport check
    await page.setViewportSize({ width: 360, height: 780 });
    await context.setOffline(true);
    await expect(banner).toBeVisible();
    await expect(banner).toHaveAttribute('data-status', 'offline');
    await expect(banner).toContainText('No network connection');
    await expect(banner).toContainText('Retrying...');

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(mobileOverflow).toBe(false);

    await context.setOffline(false);
    await expect(banner).toHaveAttribute('data-status', 'restored');
    await expect(banner).toContainText('Network restored');
  });
});
