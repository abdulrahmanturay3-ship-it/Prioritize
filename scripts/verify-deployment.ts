import { verifyStandaloneDeployment } from '../src/server/deploymentVerifier.ts';

const targetUrl = process.argv[2]?.trim() || process.env.APP_URL?.trim();
const skipDbCheck = process.argv.includes('--allow-db-unavailable');

if (!targetUrl) {
  console.error(
    'Usage: npm run deploy:verify -- https://<YOUR_CUSTOM_DOMAIN> [--allow-db-unavailable]'
  );
  process.exit(1);
}

const report = await verifyStandaloneDeployment({
  baseUrl: targetUrl,
  requireDatabaseReady: !skipDbCheck,
});

for (const check of report.checks) {
  const icon = check.ok ? 'PASS' : check.required ? 'FAIL' : 'WARN';
  console.log(`[${icon}] ${check.name} -> ${check.detail}`);
}

console.log(
  `\nSummary for ${report.baseUrl}: ${report.checks.filter((c) => c.ok).length}/${report.checks.length} checks passed.`
);

if (!report.passed) {
  process.exit(1);
}
