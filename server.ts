import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { isPdfParseApiError, parseTestPdfWithGemini } from './server/pdfToTestHandler.ts';
import {
  createRazorpayOrder,
  getPaymentConfig,
  isPaymentApiError,
  verifyRazorpayPayment,
} from './server/paymentHandler.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '20mb' }));

// Allow bundled Capacitor Android/iOS WebView origins to reach /api endpoints.
const ALLOWED_NATIVE_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
]);

app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_NATIVE_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
  }
  return next();
});

app.post('/api/parse-test-pdf', async (req, res) => {
  try {
    const result = await parseTestPdfWithGemini(req.body);
    res.json(result);
  } catch (err) {
    const status = isPdfParseApiError(err) ? err.statusCode : 500;
    const message = err instanceof Error ? err.message : 'Failed to parse test PDF.';
    console.error('PDF parse error:', status, message);
    res.status(status).json({ error: message });
  }
});

app.get('/api/payments/config', (_req, res) => {
  res.json(getPaymentConfig());
});

app.post('/api/payments/create-order', async (req, res) => {
  try {
    const result = await createRazorpayOrder(req.body, req.headers.authorization);
    res.json(result);
  } catch (err) {
    const status = isPaymentApiError(err) ? err.statusCode : 500;
    const message = err instanceof Error ? err.message : 'Failed to create payment order.';
    res.status(status).json({ error: message });
  }
});

app.post('/api/payments/verify', async (req, res) => {
  try {
    const result = await verifyRazorpayPayment(req.body, req.headers.authorization);
    res.json(result);
  } catch (err) {
    const status = isPaymentApiError(err) ? err.statusCode : 500;
    const message = err instanceof Error ? err.message : 'Payment verification failed.';
    res.status(status).json({ error: message });
  }
});

// Return JSON (not HTML) for Express body-parser or unexpected /api errors
app.use('/api', (err: { status?: number; statusCode?: number; type?: string; message?: string }, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (!err) return next();
  if (res.headersSent) return next(err);
  if (err.type === 'entity.too.large' || err.status === 413 || err.statusCode === 413) {
    return res.status(413).json({ error: 'PDF payload is too large. Please upload a PDF under 12 MB.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request payload.' });
  }
  const status = typeof err.status === 'number' ? err.status : typeof err.statusCode === 'number' ? err.statusCode : 500;
  return res.status(status).json({ error: err.message || 'API request failed.' });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir));
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`PrepVault server listening on http://0.0.0.0:${PORT}`);
});
