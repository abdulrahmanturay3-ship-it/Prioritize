import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateLaunchReadiness,
  LAUNCH_ASSET_CATALOG,
  type LaunchClientProbe,
  type LaunchServerProbe,
} from './launchAudit';

function buildFullLoadedAssets(): LaunchClientProbe['loadedAssets'] {
  const map: LaunchClientProbe['loadedAssets'] = {};
  for (const spec of LAUNCH_ASSET_CATALOG) {
    map[spec.id] = { ok: true, width: spec.expectedWidth, height: spec.expectedHeight };
  }
  return map;
}

describe('Post-hosting Launch & Brand Monitor domain evaluator', () => {
  it('covers all 8 founder monitoring pillars cleanly', () => {
    const server: LaunchServerProbe = {
      ok: true,
      origin: 'https://prioritize.day',
      isProduction: true,
      databaseReady: true,
      firebaseConfigured: true,
      webPushConfigured: true,
      httpsEnforced: true,
      promoPath: '/promo',
      checkedAt: '2026-12-06T13:15:00.000Z',
    };
    const client: LaunchClientProbe = {
      origin: 'https://prioritize.day',
      isHttps: true,
      firebaseProjectId: 'prioritize-prod',
      firebaseAuthDomain: 'prioritize-prod.firebaseapp.com',
      isSignedIn: true,
      hasServiceWorker: true,
      hasManifestLink: true,
      hasAppleTouchIcon: true,
      isStandalone: false,
      prefersReducedMotion: false,
      measuredFps: 60,
      loadedAssets: buildFullLoadedAssets(),
    };

    const results = evaluateLaunchReadiness(server, client);
    assert.equal(results.length, 8);
    assert.deepEqual(
      results.map((r) => r.id),
      ['firebase', 'mobile', 'website', 'images', 'icons', 'logo', 'screenshots', 'motion']
    );
    assert.ok(results.every((r) => r.status === 'ready'));
  });

  it('flags action_needed when database is down or mobile manifest/iOS icon is missing', () => {
    const server: LaunchServerProbe = {
      ok: false,
      origin: 'https://prioritize.day',
      isProduction: true,
      databaseReady: false,
      firebaseConfigured: true,
      webPushConfigured: false,
      httpsEnforced: true,
      promoPath: '/promo',
      checkedAt: '2026-12-06T13:15:00.000Z',
    };
    const client: LaunchClientProbe = {
      origin: 'https://prioritize.day',
      isHttps: true,
      firebaseProjectId: 'prioritize-prod',
      firebaseAuthDomain: 'prioritize-prod.firebaseapp.com',
      isSignedIn: false,
      hasServiceWorker: false,
      hasManifestLink: false,
      hasAppleTouchIcon: false,
      isStandalone: false,
      prefersReducedMotion: false,
      measuredFps: 30,
      loadedAssets: buildFullLoadedAssets(),
    };

    const results = evaluateLaunchReadiness(server, client);
    const byId = Object.fromEntries(results.map((r) => [r.id, r]));
    assert.equal(byId.firebase.status, 'action_needed');
    assert.equal(byId.mobile.status, 'action_needed');
    assert.equal(byId.motion.status, 'action_needed');
  });

  it('includes all required Android, iOS, screenshot, logo, and promo image assets in catalog', () => {
    const ids = new Set(LAUNCH_ASSET_CATALOG.map((a) => a.id));
    assert.ok(ids.has('logo-svg'));
    assert.ok(ids.has('icon-192'));
    assert.ok(ids.has('icon-512'));
    assert.ok(ids.has('icon-maskable'));
    assert.ok(ids.has('icon-ios'));
    assert.ok(ids.has('img-hero'));
    assert.ok(ids.has('img-focus'));
    assert.ok(ids.has('shot-mobile-timeline'));
    assert.ok(ids.has('shot-mobile-charlie'));
    assert.ok(ids.has('shot-desktop'));
  });
});
