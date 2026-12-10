import type express from 'express';
import { resolveCanonicalOrigin } from './webStandards.ts';

function renderDocument(
  title: string,
  heading: string,
  subtitle: string,
  bodyHtml: string,
  canonicalUrl?: string
): string {
  const canonicalTag = canonicalUrl
    ? `\n    <link rel="canonical" href="${canonicalUrl.replace(/"/g, '&quot;')}" />`
    : '';
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="description" content="Prioritize — Turn mental noise into one calm, visual timeline." />
    <title>${title} | Prioritize</title>${canonicalTag}
    <style>
      :root { color-scheme: light; }
      body {
        margin: 0;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background: #f7f6ff;
        color: #1a1b2e;
        line-height: 1.65;
      }
      .wrap {
        max-width: 720px;
        margin: 0 auto;
        padding: 36px 20px 64px;
      }
      .card {
        background: #ffffff;
        border: 1px solid #e8e6f5;
        border-radius: 24px;
        padding: 28px 24px;
        box-shadow: 0 8px 24px -16px rgba(67, 50, 200, 0.25);
      }
      .brand {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        text-decoration: none;
        color: #4332c8;
        font-weight: 800;
        font-size: 16px;
        margin-bottom: 18px;
      }
      .badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        border-radius: 10px;
        background: #5b4be7;
        color: #ffffff;
        font-weight: 800;
      }
      h1 {
        margin: 0 0 6px;
        font-size: 28px;
        line-height: 1.2;
        letter-spacing: -0.02em;
      }
      .subtitle {
        margin: 0 0 24px;
        color: #52546e;
        font-size: 14px;
      }
      h2 {
        margin: 24px 0 8px;
        font-size: 16px;
        color: #1a1b2e;
      }
      p, li {
        font-size: 14px;
        color: #3f425a;
      }
      ul {
        padding-left: 20px;
      }
      .nav {
        margin-top: 28px;
        padding-top: 18px;
        border-top: 1px solid #efedf9;
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        font-size: 13px;
        font-weight: 700;
      }
      .nav a {
        color: #5b4be7;
        text-decoration: none;
      }
      .nav a:hover {
        text-decoration: underline;
      }
    </style>
  </head>
  <body>
    <main class="wrap">
      <a class="brand" href="/">
        <span class="badge">P</span>
        <span>Back to Prioritize</span>
      </a>
      <article class="card">
        <h1>${heading}</h1>
        <p class="subtitle">${subtitle}</p>
        ${bodyHtml}
        <nav class="nav" aria-label="Legal navigation">
          <a href="/">Open App</a>
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
          <a href="/delete-account">Account Deletion</a>
          <a href="mailto:useprioritize@gmail.com">useprioritize@gmail.com</a>
        </nav>
      </article>
    </main>
  </body>
</html>`;
}

export function registerStoreLegalPages(
  app: express.Express,
  options?: { appUrl?: string | null }
): void {
  const appUrl = options?.appUrl ?? null;

  app.get('/privacy', (req, res) => {
    const origin = resolveCanonicalOrigin(appUrl, req);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      renderDocument(
        'Privacy Policy',
        'Privacy Policy',
        'Plain-English privacy details for Prioritize on Android, iOS, and Web.',
        `
        <h2>1. Data We Collect</h2>
        <p>When you create an account or use Prioritize, we store only the information you choose to save:</p>
        <ul>
          <li>Account identity: your display name and email address from Google Sign-In (Firebase Authentication).</li>
          <li>Workspace records: tasks, goal folders, repeating daily routines, habits, focus check-ins, and personal Charlie Blue planning preferences.</li>
          <li>Optional notification tokens: browser or device push subscription details if you explicitly turn on reminders.</li>
        </ul>

        <h2>2. How We Use Your Data</h2>
        <p>Your information is used strictly to build your daily schedule, run your timers and reminders, sync across your devices, and personalize Charlie Blue suggestions. We never sell your personal data or serve third-party advertising.</p>

        <h2>3. Payments and Billing</h2>
        <p>Optional Prioritize Pro subscriptions are processed securely by Stripe. Prioritize never sees, handles, or stores your payment card number.</p>

        <h2>4. Data Export, Deletion &amp; Contact</h2>
        <p>You can export a full JSON copy of your workspace or permanently delete your account and all cloud records anytime inside the app under the <strong>Dashboard</strong> tab, or follow the steps on our <a href="/delete-account">Account Deletion page</a>. For privacy questions or support, email <a href="mailto:useprioritize@gmail.com">useprioritize@gmail.com</a>.</p>
        `,
        `${origin}/privacy`
      )
    );
  });

  app.get('/terms', (req, res) => {
    const origin = resolveCanonicalOrigin(appUrl, req);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      renderDocument(
        'Terms of Service',
        'Terms of Service',
        'Simple terms governing your use of Prioritize and optional Pro memberships.',
        `
        <h2>1. Using Prioritize</h2>
        <p>Prioritize is a personal task manager and daily execution planner. You keep full ownership of every task, list, routine, habit, and note you enter into your workspace.</p>

        <h2>2. Free and Pro Subscriptions</h2>
        <p>Core daily task planning, calendar scheduling, and focus timers are free to use. Prioritize Pro (unlocked for life for our Founding 50 Beta testers) includes Charlie Blue AI planning, Live Voice, daily habits, repeating routines, and 30-day insights. Paid subscriptions renew automatically at the end of each billing cycle unless canceled beforehand through your Stripe Billing Portal in the <strong>Dashboard</strong> tab.</p>

        <h2>3. Notifications and Reliability</h2>
        <p>Alarm pings and reminders rely on your device sound, battery, and browser notification permissions. Prioritize is designed for everyday productivity and must not be used as the sole alert system for medical, safety, or emergency obligations.</p>

        <h2>4. Account Closure &amp; Support</h2>
        <p>You may stop using Prioritize and permanently delete your account at any time from the <strong>Dashboard</strong> tab inside the app, or reach our team at <a href="mailto:useprioritize@gmail.com">useprioritize@gmail.com</a>.</p>
        `,
        `${origin}/terms`
      )
    );
  });

  app.get('/delete-account', (req, res) => {
    const origin = resolveCanonicalOrigin(appUrl, req);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      renderDocument(
        'Account Deletion',
        'Delete Your Account & Data',
        'How to permanently delete your Prioritize account and every associated cloud record.',
        `
        <h2>Instant In-App Account Deletion</h2>
        <p>You can delete your Prioritize account and all synced cloud data immediately with zero wait time:</p>
        <ol>
          <li>Open <a href="/">Prioritize</a> and sign in to your account.</li>
          <li>Tap the <strong>Dashboard</strong> tab in the navigation bar.</li>
          <li>Scroll to <strong>Account &amp; Support</strong> and tap <strong>Delete Account &amp; Data</strong>.</li>
          <li>Confirm deletion to permanently erase your user profile, tasks, lists, routines, habits, focus logs, push tokens, and personal rules from our PostgreSQL database.</li>
        </ol>

        <h2>Active Pro Subscriptions &amp; Manual Help</h2>
        <p>If you have an active Stripe Pro subscription, please tap <strong>Manage Subscription</strong> inside the Upgrade sheet first to cancel recurring billing before deleting your account. Need help deleting your data? Email <a href="mailto:useprioritize@gmail.com">useprioritize@gmail.com</a> from your registered email address.</p>
        `,
        `${origin}/delete-account`
      )
    );
  });
}
