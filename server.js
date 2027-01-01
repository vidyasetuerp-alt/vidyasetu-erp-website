const { createServer } = require('node:http');
const { createHash, timingSafeEqual } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { mkdirSync } = require('node:fs');
const { join, extname } = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const password = process.env.ENQUIRY_ADMIN_PASSWORD;
if (!password || password.length < 16) {
  console.error('Set ENQUIRY_ADMIN_PASSWORD to a password of at least 16 characters before starting the site.');
  process.exit(1);
}

const dataDir = process.env.ENQUIRY_DATA_DIR || join(__dirname, 'private');
mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(join(dataDir, 'enquiries.sqlite'));
db.exec(`
  CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    name TEXT NOT NULL, school TEXT NOT NULL, email TEXT NOT NULL,
    product TEXT NOT NULL, message TEXT NOT NULL
  )
`);
const insert = db.prepare('INSERT INTO enquiries (name, school, email, product, message) VALUES (?, ?, ?, ?, ?)');
const list = db.prepare('SELECT * FROM enquiries WHERE id < ? ORDER BY id DESC LIMIT 51');
const fields = { name: 100, school: 120, email: 160, product: 40, message: 1000 };
const products = new Set(['Help me choose', 'VidyaSetu ERP 2.0', 'VidyaSetu ERP Sr.']);
const digest = value => createHash('sha256').update(value).digest();
const adminDigest = digest('admin:' + password);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.pdf': 'application/pdf'
};
const publicFiles = new Set([
  '/index.html', '/products.html', '/features.html', '/whats-new.html', '/resources.html', '/pricing.html', '/downloads.html', '/contact.html',
  '/site.css', '/site.js', '/assets/vs-tech.png',
  '/assets/erp-dashboard.png', '/assets/erp-admission.png', '/assets/erp-reports.png', '/assets/erp-receipt.png', '/assets/erp-whatsapp.png', '/assets/sr-dashboard.png', '/assets/sr-class-setup.png', '/assets/sr-hostel.png', '/assets/sr-student-entry.png', '/assets/sr-startup.png',
  '/assets/vidyasetu-erp.png', '/assets/vidyasetu-erp-sr.png', '/docs/vidyasetu-erp-manual.pdf',
  '/docs/vidyasetu-erp-sr-manual.pdf', '/docs/vidyasetu-erp-release-notes.pdf'
]);
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function send(response, status, type, body) {
  response.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' });
  response.end(body);
}

function json(response, status, body) {
  send(response, status, 'application/json; charset=utf-8', JSON.stringify(body));
}

async function saveEnquiry(request, response) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    return json(response, 415, { error: 'Expected a JSON submission.' });
  }

  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 8192) {
      response.setHeader('Connection', 'close');
      return json(response, 413, { error: 'This enquiry is too long.' });
    }
    chunks.push(chunk);
  }

  let payload;
  try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { return json(response, 400, { error: 'Invalid enquiry.' }); }

  const values = Object.keys(fields).map(key =>
    typeof payload?.[key] === 'string' ? payload[key].trim() : ''
  );
  const [name, school, email, product, message] = values;
  if (values.some((value, index) => !value || value.length > Object.values(fields)[index]) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !products.has(product)) {
    return json(response, 400, { error: 'Enter valid details in all required fields.' });
  }

  const result = insert.run(name, school, email, product, message);
  return json(response, 201, { id: Number(result.lastInsertRowid) });
}

function inbox(request, response, url) {
  response.setHeader('Cache-Control', 'no-store');
  const credentials = request.headers.authorization?.match(/^Basic (.+)$/i)?.[1] || '';
  if (!timingSafeEqual(adminDigest, digest(Buffer.from(credentials, 'base64').toString('utf8')))) {
    response.setHeader('WWW-Authenticate', 'Basic realm="VidyaSetu enquiry inbox"');
    return send(response, 401, 'text/plain; charset=utf-8', 'Sign in to view enquiries.');
  }

  const before = Number(url.searchParams.get('before'));
  const rows = list.all(Number.isSafeInteger(before) && before > 0 ? before : Number.MAX_SAFE_INTEGER);
  const entries = rows.slice(0, 50);
  const cards = entries.map(row => `
    <article class="enquiry inbox-card">
      <h3>#${row.id} · ${escapeHtml(row.school)}</h3>
      <p>${escapeHtml(row.created_at)} UTC · ${escapeHtml(row.product)}</p>
      <p>${escapeHtml(row.name)} · ${escapeHtml(row.email)}</p>
      <p class="inbox-message">${escapeHtml(row.message)}</p>
    </article>`).join('');
  const older = rows.length > 50 ? `<a href="?before=${entries.at(-1).id}">Older enquiries</a>` : '';
  return send(response, 200, types['.html'], `<!doctype html><html lang="en"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Enquiry inbox | VS Tech</title><link rel="stylesheet" href="/site.css"></head>
    <body><main class="wrap section"><header class="section-heading">
    <p class="label">VS TECH</p><h2>Enquiry inbox</h2><p><a href="/enquiries">Newest enquiries</a></p></header>
    ${cards || '<p>No enquiries on this page.</p>'}${older}</main></body></html>`);
}

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/api/enquiries' && request.method === 'POST') return await saveEnquiry(request, response);
    if (url.pathname === '/enquiries' && request.method === 'GET') return inbox(request, response, url);
    const file = url.pathname === '/' ? '/index.html' : url.pathname;
    if (request.method !== 'GET' || !publicFiles.has(file)) {
      return send(response, 404, 'text/plain; charset=utf-8', 'Page not found.');
    }
    return send(response, 200, types[extname(file)], await readFile(join(__dirname, file.slice(1))));
  } catch (error) {
    console.error('Request failed:', error.message);
    if (!response.headersSent && !response.destroyed) json(response, 500, { error: 'Could not complete the request.' });
  }
}).listen(Number(process.env.PORT || 8000), process.env.HOST || '127.0.0.1', () => {
  console.log('VidyaSetu website server is listening.');
});

