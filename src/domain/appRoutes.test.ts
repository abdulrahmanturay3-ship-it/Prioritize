import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isFounderEmail,
  normalizePathname,
  parseFounderEmailsEnv,
  resolveAppSurface,
} from './appRoutes.ts';

describe('App Surface Router & Founder Access Control', () => {
  it('routes root / and legacy /promo & /website to the public promotional website for browser visitors', () => {
    assert.equal(resolveAppSurface({ pathname: '/' }), 'website');
    assert.equal(resolveAppSurface({ pathname: '/promo' }), 'website');
    assert.equal(resolveAppSurface({ pathname: '/website/' }), 'website');
  });

  it('routes /app, app deep-link query params, and standalone installed PWA launches directly to the app', () => {
    assert.equal(resolveAppSurface({ pathname: '/app' }), 'app');
    assert.equal(resolveAppSurface({ pathname: '/app/' }), 'app');
    assert.equal(resolveAppSurface({ pathname: '/', search: '?autostart=1' }), 'app');
    assert.equal(resolveAppSurface({ pathname: '/', search: '?action=add' }), 'app');
    assert.equal(resolveAppSurface({ pathname: '/', search: '?tab=calendar' }), 'app');
    assert.equal(resolveAppSurface({ pathname: '/', search: '?billing=success' }), 'app');
    assert.equal(resolveAppSurface({ pathname: '/', isStandalonePwa: true }), 'app');
  });

  it('routes /founder, /admin/launch, and ?launch=1 to the founder monitor', () => {
    assert.equal(resolveAppSurface({ pathname: '/founder' }), 'founder_monitor');
    assert.equal(resolveAppSurface({ pathname: '/admin/launch' }), 'founder_monitor');
    assert.equal(resolveAppSurface({ pathname: '/app', search: '?launch=1' }), 'founder_monitor');
  });

  it('normalizes paths and validates founder emails case-insensitively', () => {
    assert.equal(normalizePathname('///'), '/');
    assert.equal(normalizePathname('/App/'), '/app');
    assert.equal(isFounderEmail('AbdulrahmanTuray3@gmail.com'), true);
    assert.equal(isFounderEmail('UsePrioritize@gmail.com'), true);
    assert.equal(isFounderEmail('someone@example.com'), false);
    assert.equal(isFounderEmail('co@prioritize.day', ['co@prioritize.day']), true);
    assert.deepEqual(parseFounderEmailsEnv('a@b.com, C@D.COM '), ['a@b.com', 'c@d.com']);
  });
});
