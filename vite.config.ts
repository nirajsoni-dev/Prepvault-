import 'dotenv/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import { isPdfParseApiError, parseTestPdfWithGemini } from './server/pdfToTestHandler';

function sendJson(res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b: string) => void; headersSent?: boolean; writableEnded?: boolean }, statusCode: number, payload: unknown) {
  if (res.writableEnded || res.headersSent) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function pdfToTestApiPlugin(): Plugin {
  return {
    name: 'prepvault-pdf-to-test-api',
    configureServer(server) {
      server.middlewares.use('/api/parse-test-pdf', (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Method not allowed' });
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        const maxBytes = 20 * 1024 * 1024;
        let aborted = false;

        req.on('error', () => {
          aborted = true;
          sendJson(res, 400, { error: 'Upload connection was interrupted. Please try again.' });
        });

        req.on('data', (chunk: Buffer) => {
          if (aborted) return;
          total += chunk.length;
          if (total > maxBytes) {
            aborted = true;
            sendJson(res, 413, { error: 'Payload too large (max 12 MB PDF).' });
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });

        req.on('end', async () => {
          if (aborted || res.writableEnded) return;
          let body: Record<string, unknown>;
          try {
            const raw = Buffer.concat(chunks).toString('utf8');
            body = JSON.parse(raw || '{}');
          } catch {
            sendJson(res, 400, { error: 'Invalid JSON request payload.' });
            return;
          }
          try {
            const result = await parseTestPdfWithGemini(body as unknown as Parameters<typeof parseTestPdfWithGemini>[0]);
            sendJson(res, 200, result);
          } catch (err) {
            const status = isPdfParseApiError(err) ? err.statusCode : 500;
            const message = err instanceof Error ? err.message : 'Failed to parse test PDF.';
            console.error('PDF parse dev error:', status, message);
            sendJson(res, status, { error: message });
          }
        });
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), pdfToTestApiPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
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
