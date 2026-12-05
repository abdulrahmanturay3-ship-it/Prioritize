import 'dotenv/config';
import * as webpushModule from 'web-push';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import { validateRuntimeEnvironment } from '../src/server/envConfig.ts';
import { initializeVapidConfig } from '../src/server/pushScheduler.ts';

const webpush =
  (webpushModule as unknown as { default?: typeof webpushModule }).default ?? webpushModule;

const targetEnv: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: process.env.NODE_ENV || 'production',
};

try {
  const runtime = validateRuntimeEnvironment(targetEnv, {
    fallbackFirebaseProjectId: firebaseConfig.projectId,
  });
  const vapid = initializeVapidConfig(targetEnv, webpush);

  console.log(
    JSON.stringify(
      {
        ok: true,
        summary: runtime.summary,
        vapid: {
          configured: vapid.configured,
          isEphemeralDevKey: vapid.isEphemeralDevKey,
        },
      },
      null,
      2
    )
  );
} catch (err) {
  console.error(
    JSON.stringify(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Environment validation failed.',
      },
      null,
      2
    )
  );
  process.exit(1);
}
