import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import { isStaticAssetRequestPath } from '../src/server/lifecycle.ts';
import { injectCanonicalHtmlMetadata, resolveCanonicalOrigin } from '../src/server/webStandards.ts';

function resolveProductionDistPath(baseDir: string): string {
  const candidates = [
    path.resolve(baseDir, '../dist'),
    path.resolve(baseDir, 'dist'),
    path.resolve(process.cwd(), 'dist'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return path.resolve(process.cwd(), 'dist');
}

export async function mountSpaServing(
  app: express.Express,
  options: { isProduction: boolean; appUrl: string | null; baseDir: string }
): Promise<void> {
  if (!options.isProduction) {
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.get('/manifest.webmanifest', (_req, res) => {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.json({
        id: '/',
        name: 'Prioritize',
        short_name: 'Prioritize',
        description:
          'Turn messy, overwhelming days into one calm, visual timeline. Built to balance work, school, business, and life.',
        theme_color: '#5B4BE7',
        background_color: '#151628',
        display: 'standalone',
        start_url: '/app',
        scope: '/',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      });
    });

    type ViteDevServerInstance = Awaited<ReturnType<(typeof import('vite'))['createServer']>>;
    let viteServer: ViteDevServerInstance | null = null;
    let viteInitError: unknown = null;

    const viteReadyPromise: Promise<ViteDevServerInstance> = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          configLoader: 'native',
          cacheDir: path.join(os.tmpdir(), `prioritize-vite-cache-${process.getuid?.() ?? 'dev'}`),
          server: { middlewareMode: true, hmr: false, ws: false },
          appType: 'spa',
        })
      )
      .then((server) => {
        viteServer = server;
        return server;
      })
      .catch((err) => {
        viteInitError = err;
        console.error('Failed to initialize Vite dev middleware:', err);
        throw err;
      });

    app.use((req, res, next) => {
      if (viteServer) {
        return viteServer.middlewares(req, res, next);
      }
      if (viteInitError) {
        return next(viteInitError);
      }
      viteReadyPromise
        .then((server) => server.middlewares(req, res, next))
        .catch(next);
    });
    return;
  }

  const distPath = resolveProductionDistPath(options.baseDir);
  const indexHtmlPath = path.join(distPath, 'index.html');
  const cachedIndexHtml = fs.existsSync(indexHtmlPath)
    ? fs.readFileSync(indexHtmlPath, 'utf-8')
    : null;

  app.use(
    express.static(distPath, {
      index: false,
      setHeaders: (res, filePath) => {
        const normalized = filePath.replace(/\\/g, '/');
        if (normalized.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (
          normalized.endsWith('/index.html') ||
          normalized.endsWith('/sw.js') ||
          normalized.endsWith('/registerSW.js') ||
          normalized.endsWith('/manifest.webmanifest')
        ) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
      },
    })
  );

  app.get('*', (req, res) => {
    if (isStaticAssetRequestPath(req.path)) {
      return res.status(404).json({ error: 'Asset not found' });
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    if (cachedIndexHtml) {
      const origin = resolveCanonicalOrigin(options.appUrl, req);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(injectCanonicalHtmlMetadata(cachedIndexHtml, origin, req.path));
    }
    return res.sendFile(indexHtmlPath);
  });
}
