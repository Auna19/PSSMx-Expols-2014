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

    await expect(page.locator('main#main-content')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Skip to main content' })).toHaveAttribute('href', '#main-content');

    // Contact & Bank info
    await expect(page.getByRole('heading', { name: 'Contact the Set Reps' })).toBeVisible();
    await expect(page.getByText('Phone Numbers', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Contact Numbers' })).toBeVisible();
    await expect(page.getByText('Official Association Account')).toBeVisible();
    await expect(page.getByText('Bank Name', { exact: true })).toBeVisible();
    await expect(page.getByText('Account Name', { exact: true })).toBeVisible();
    await expect(page.getByText('Account Number', { exact: true })).toBeVisible();
  });

  test('Public gallery category filters and fullscreen lightbox work', async ({ page }) => {
    await page.goto('/gallery');
    await expect(page.getByRole('heading', { name: /Memories & Photo Archive/i })).toBeVisible();

    // Filter by School Days
    await page.getByRole('button', { name: 'School Days', exact: true }).click();

    // Reset to All Memories and open first image in lightbox
    await page.getByRole('button', { name: 'All Memories', exact: true }).click();
    const galleryImages = page.locator('main img');
    const count = await galleryImages.count();
    expect(count).toBeGreaterThanOrEqual(2);
    await galleryImages.first().click();

    // Lightbox modal visible with dynamic counter and close button
    await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
    await expect(page.getByText(/^1 \/ \d+$/)).toBeVisible();

    // Next image via keyboard ArrowRight, then close via Escape
    await page.keyboard.press('ArrowRight');
    await expect(page.getByText(/^2 \/ \d+$/)).toBeVisible();

    await page.keyboard.press('Escape');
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
    await expect(page.getByText(/invalid|expired/i)).toBeVisible({ timeout: 15000 });
  });

  test('Financial reports API enforces authentication on the backend', async ({ request }) => {
    const res = await request.get('/api/admin/financial-reports?defaultLatest=true');
    expect(res.status()).toBe(401);
  });

  test('PWA manifest, service worker, and Android Digital Asset Links are served properly', async ({ request }) => {
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.id).toBe('/');
    expect(manifest.short_name).toBe('PSSMx Expols');
    expect(manifest.display).toBe('standalone');

    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);

    const assetLinksRes = await request.get('/.well-known/assetlinks.json');
    expect(assetLinksRes.status()).toBe(200);
    const assetLinks = await assetLinksRes.json();
    expect(Array.isArray(assetLinks)).toBe(true);
    expect(assetLinks[0]?.target?.package_name).toBe('ng.com.expols.app');
    expect(assetLinks[0]?.target?.sha256_cert_fingerprints?.length).toBeGreaterThanOrEqual(1);

    const privacyRes = await request.get('/privacy');
    expect(privacyRes.status()).toBe(200);
    const privacyHtml = await privacyRes.text();
    expect(privacyHtml).toContain('Privacy Policy');
    expect(privacyHtml).toContain('ng.com.expols.app');
  });

  test('Security headers and unauthenticated admin API protections are active', async ({ request }) => {
    const homeRes = await request.get('/');
    expect(homeRes.headers()['x-frame-options']).toBe('DENY');
    expect(homeRes.headers()['x-content-type-options']).toBe('nosniff');
    expect(homeRes.headers()['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(homeRes.headers()['cross-origin-opener-policy']).toBe('same-origin');
    expect(homeRes.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(homeRes.headers()['content-security-policy']).toContain("object-src 'none'");
    expect(homeRes.headers()['content-security-policy']).toMatch(
      /media-src 'self' https:\/\/[a-z0-9*.-]+\.supabase\.co blob: data:/
    );

    const protectedEndpoints = [
      { method: 'get', url: '/api/admin/invitations' },
      { method: 'post', url: '/api/admin/invitations' },
      { method: 'patch', url: '/api/admin/invitations' },
      { method: 'delete', url: '/api/admin/invitations' },
      { method: 'post', url: '/api/admin/opening-balance' },
      { method: 'post', url: '/api/admin/financial-entry' },
      { method: 'post', url: '/api/admin/create-member' },
      { method: 'post', url: '/api/admin/members/action' },
      { method: 'post', url: '/api/admin/members/action', data: { action: 'bulk_delete', profile_ids: ['x'] } },
      { method: 'post', url: '/api/admin/payments/action' },
      { method: 'post', url: '/api/admin/content' },
      { method: 'get', url: '/api/financial-summary' },
      { method: 'post', url: '/api/contributions/submit' },
      { method: 'get', url: '/api/announcements' },
      { method: 'post', url: '/api/announcements' },
      { method: 'delete', url: '/api/announcements?id=test' },
      { method: 'get', url: '/api/documents' },
      { method: 'post', url: '/api/push/subscribe' },
      { method: 'delete', url: '/api/push/subscribe' },
      { method: 'post', url: '/api/push/notify' },
      { method: 'get', url: '/api/directory' },
      { method: 'patch', url: '/api/admin/chat-channels' },
      { method: 'delete', url: '/api/admin/chat-channels?id=test' },
      { method: 'get', url: '/api/chat/channels' },
      { method: 'get', url: '/api/chat/dm' },
      { method: 'post', url: '/api/chat/dm' },
      { method: 'get', url: '/api/chat/message?groupId=test' },
      { method: 'post', url: '/api/chat/message' },
      { method: 'delete', url: '/api/chat/message?id=test' },
      { method: 'post', url: '/api/auth/register-profile' },
    ];
    for (const ep of protectedEndpoints) {
      const r = await request[ep.method](ep.url, { data: ep.data || {} });
      expect([401, 403]).toContain(r.status());
    }
  });

  test('Health endpoint (GET, HEAD, deep) and offline fallback page are served properly', async ({ request }) => {
    const healthRes = await request.get('/api/health');
    expect(healthRes.status()).toBe(200);
    expect(healthRes.headers()['cache-control']).toContain('no-store');
    const healthJson = await healthRes.json();
    expect(healthJson.ok).toBe(true);

    const headRes = await request.head('/api/health');
    expect(headRes.status()).toBe(200);

    const deepRes = await request.get('/api/health?deep=1');
    expect([200, 503]).toContain(deepRes.status());
    const deepJson = await deepRes.json();
    expect(['ok', 'skipped', 'degraded']).toContain(deepJson.db);

    const offlineRes = await request.get('/offline.html');
    expect(offlineRes.status()).toBe(200);
  });

  test('Protected dashboard and admin routes redirect unauthenticated users to /login', async ({ page }) => {
    const protectedRoutes = [
      '/dashboard',
      '/dashboard/chat',
      '/dashboard/contributions',
      '/dashboard/financials',
      '/admin',
      '/admin/members',
      '/admin/payments',
      '/admin/expenses',
    ];
    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test('Registration validates minimum password length, password match, and autocomplete hygiene', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('form')).toHaveAttribute('autocomplete', 'off');
    await expect(page.locator('input[type="password"]')).toHaveAttribute('autocomplete', 'new-password');

    await page.goto('/register');
    await expect(page.locator('form')).toHaveAttribute('autocomplete', 'off');
    await page.locator('input[name="pssmx_reg_first"]').fill('Test');
    await page.locator('input[name="pssmx_reg_last"]').fill('Alumni');
    await page.locator('input[name="pssmx_reg_email"]').fill('qa.validation@example.com');
    await page.locator('input[name="pssmx_reg_phone"]').fill('+2348012345678');
    const selects = page.locator('select[required]');
    await selects.nth(0).selectOption('Niger');
    await page.locator('input[placeholder="e.g. Chanchaga"]').fill('Chanchaga');
    await selects.nth(1).selectOption('FCT Abuja');

    const pwInputs = page.locator('input[type="password"]');
    await pwInputs.nth(0).fill('short');
    await pwInputs.nth(1).fill('short');
    await page.getByRole('button', { name: 'Sign Up' }).click();
    await expect(page.getByText(/at least 8 characters/i)).toBeVisible();

    await pwInputs.nth(0).fill('StrongPass123!');
    await pwInputs.nth(1).fill('DifferentPass123!');
    await page.getByRole('button', { name: 'Sign Up' }).click();
    await expect(page.getByText(/Passwords do not match/i)).toBeVisible();
  });

  test('Invitation validation API rejects missing and invalid tokens cleanly', async ({ request }) => {
    const missingRes = await request.get('/api/auth/validate-invitation');
    expect(missingRes.status()).toBe(400);

    const invalidRes = await request.get('/api/auth/validate-invitation?token=nonexistent-token-xyz');
    expect([400, 404]).toContain(invalidRes.status());
  });

  test('Reset password page loads cleanly and mobile public/auth routes have zero horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    for (const route of ['/', '/gallery', '/privacy', '/login', '/register', '/forgot-password', '/reset-password']) {
      await page.goto(route);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `Expected no horizontal overflow on ${route}`).toBe(false);
    }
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

  test('Multi-screen responsiveness (360px, 390px, 768px, 1440px) and modal z-index stacking above sticky header', async ({
    page,
  }) => {
    const viewports = [
      { name: 'Android 360', width: 360, height: 780 },
      { name: 'iPhone 390', width: 390, height: 844 },
      { name: 'Tablet 768', width: 768, height: 1024 },
      { name: 'Desktop 1440', width: 1440, height: 900 },
    ];

    await page.goto('/gallery', { waitUntil: 'domcontentloaded' });
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `Overflow on /gallery at ${vp.name}`).toBe(false);

      // Open lightbox modal and verify Close button is unobstructed & above sticky header
      await page.locator('main img').first().click();
      const closeBtn = page.getByRole('button', { name: 'Close' });
      await expect(closeBtn).toBeVisible();
      const box = await closeBtn.boundingBox();
      expect(box && box.y >= 0 && box.x + box.width <= vp.width, `Close button clipped at ${vp.name}`).toBe(true);
      await closeBtn.click();
      await expect(closeBtn).not.toBeVisible();
    }
  });
});
