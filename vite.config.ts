import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

interface ReleaseMeta {
  version: string;
  buildHash: string;
  builtAt: string;
}

function computeIstReleaseMeta(): ReleaseMeta {
  const nowMs = Date.now();
  const istDate = new Date(nowMs + (5 * 60 + 30) * 60 * 1000);
  const mm = String(istDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(istDate.getUTCDate()).padStart(2, '0');
  const hh = String(istDate.getUTCHours()).padStart(2, '0');
  const min = String(istDate.getUTCMinutes()).padStart(2, '0');
  const version = `v2.7.${mm}${dd}.${hh}${min}`;
  const commitSha = (process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || '')
    .trim()
    .slice(0, 8);
  const stamp = nowMs.toString(36);
  const buildHash = commitSha ? `${version}-${commitSha}-${stamp}` : `${version}-${stamp}`;
  return {
    version,
    buildHash,
    builtAt: new Date(nowMs).toISOString(),
  };
}

function asiaflixAutoVersionPlugin(meta: ReleaseMeta): Plugin {
  const payloadStr = JSON.stringify(
    {
      version: meta.version,
      buildHash: meta.buildHash,
      builtAt: meta.builtAt,
    },
    null,
    2
  );

  return {
    name: 'asiaflix-auto-version',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanPath = (req.url || '').split('?')[0];
        if (cleanPath === '/version.json') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          res.end(payloadStr);
          return;
        }
        next();
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payloadStr,
      });
    },
    closeBundle() {
      try {
        const distDir = path.resolve(__dirname, 'dist');
        if (fs.existsSync(distDir)) {
          const outFile = path.join(distDir, 'version.json');
          if (!fs.existsSync(outFile)) {
            fs.writeFileSync(outFile, payloadStr, 'utf-8');
          }
        }
      } catch {
        // ignore write fallback error
      }
    },
  };
}

export default defineConfig(() => {
  const releaseMeta = computeIstReleaseMeta();

  return {
    plugins: [react(), tailwindcss(), asiaflixAutoVersionPlugin(releaseMeta)],
    define: {
      __ASIAFLIX_APP_VERSION__: JSON.stringify(releaseMeta.version),
      __ASIAFLIX_BUILD_HASH__: JSON.stringify(releaseMeta.buildHash),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            const normalized = id.replace(/\\/g, '/');
            if (
              normalized.includes('/node_modules/react/') ||
              normalized.includes('/node_modules/react-dom/') ||
              normalized.includes('/node_modules/scheduler/')
            ) {
              return 'react-vendor';
            }
            if (normalized.includes('/node_modules/@supabase/')) {
              return 'supabase-vendor';
            }
            if (normalized.includes('/node_modules/lucide-react/')) {
              return 'icons-vendor';
            }
            if (normalized.includes('/node_modules/three/')) {
              return 'three-vendor';
            }
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
