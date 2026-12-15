import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

interface VercelConfig {
  headers: { source: string; headers: { key: string; value: string }[] }[];
}

// Serve the same security headers in `vite preview` as Vercel does in production.
const vercelConfig = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as VercelConfig;
const previewHeaders = Object.fromEntries(
  (vercelConfig.headers.find((h) => h.source === '/(.*)')?.headers ?? []).map((h) => [h.key, h.value])
);

function packageVersion(path: string): string {
  return (JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as { version: string }).version;
}

const webrtcSdkBundle = fileURLToPath(
  new URL('./node_modules/genesys-cloud-webrtc-sdk/dist/es/index.bundle.js', import.meta.url)
);

/** Serves the Vercel function `api/mail.ts` during `vite dev`. */
function mailApi(): Plugin {
  return {
    name: 'mail-api',
    configureServer(server) {
      server.middlewares.use('/api/mail', (req, res) => {
        let raw = '';
        req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
        req.on('end', async () => {
          const { handleMail } = (await server.ssrLoadModule('/server/mail.ts')) as typeof import('./server/mail');
          let body: unknown = null;
          try {
            body = JSON.parse(raw);
          } catch {
            /* handled by handleMail */
          }
          const result = req.method === 'POST' ? await handleMail(body) : { status: 405, body: { error: 'POST erwartet' } };
          res.statusCode = result.status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(result.body));
        });
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), mailApi()],
  resolve: {
    alias: [
      // The WebRTC SDK ships a pre-bundled ES build that already contains the Node polyfills
      // it needs (see "Special Build Considerations" in the SDK documentation).
      { find: /^genesys-cloud-webrtc-sdk$/, replacement: webrtcSdkBundle },
      { find: /^(winston|configparser)$/, replacement: fileURLToPath(new URL('./src/shims/nodeOnly.ts', import.meta.url)) }
    ]
  },
  define: {
    __APP_VERSION__: JSON.stringify(packageVersion('./package.json')),
    __PLATFORM_SDK_VERSION__: JSON.stringify(packageVersion('./node_modules/purecloud-platform-client-v2/package.json'))
  },
  server: {
    port: 5173,
    strictPort: true
  },
  preview: {
    port: 4173,
    strictPort: true,
    headers: previewHeaders
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 4000
  }
});
