'use strict';
require('dotenv').config();
const path = require('path');
const express = require('express');
const multer = require('multer');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { runChecks, overallStatus, CONFIG } = require('./src/match');
const { extractT4, isDemo } = require('./src/extract');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

// Check the file's real type from its first bytes, not the name the browser reports.
function sniff(b) {
  if (b.subarray(0, 4).toString() === '%PDF') return { mime: 'application/pdf', isPdf: true };
  if (b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return { mime: 'image/png', isPdf: false };
  if (b.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return { mime: 'image/jpeg', isPdf: false };
  return null;
}
const reject = (res, code, error, message) => res.status(code).json({ error, message });

app.get('/health', (_req, res) => res.json({ ok: true, demo: isDemo() }));

app.post('/api/verify', limiter, upload.single('t4'), async (req, res) => {
  const { name, employer, income } = req.body || {};
  if (!name?.trim() || !employer?.trim() || !income?.trim() || !req.file)
    return reject(res, 400, 'missing_fields', 'Fill in every field and upload your T4.');
  const kind = sniff(req.file.buffer);
  if (!kind) return reject(res, 422, 'bad_file', 'Upload a PDF, JPG or PNG file.');
  try {
    const t4 = await extractT4(req.file.buffer, kind);
    if (t4.document_type !== 'T4') return reject(res, 422, 'not_t4', 'This doesn’t look like a T4. Upload your T4 slip.');
    if (!t4.tax_year || t4.tax_year < CONFIG.expectedTaxYearAtLeast)
      return reject(res, 422, 'old_year', 'We couldn’t confirm this is a recent T4. Upload your most recent T4.');
    const checks = runChecks({ name: name.trim(), employer: employer.trim(), income: income.trim() }, t4);
    res.json({ checks, overall: overallStatus(checks), demo: isDemo() });
  } catch (err) {
    console.error('extract_failed', err.status || err.code || 'error');   // never log document contents
    reject(res, 502, 'extract_failed', 'We couldn’t read this file. Upload a clearer copy, or contact your advisor.');
  }
});

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) return reject(res, 413, 'too_large', 'The file is larger than 10 MB. Upload a smaller file.');
  console.error('server_error');
  reject(res, 500, 'server_error', 'Something went wrong. Try again.');
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`T4 verifier on http://localhost:${port}${isDemo() ? ' (demo mode)' : ''}`));
}
module.exports = app;
