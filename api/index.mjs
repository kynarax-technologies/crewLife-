let cachedApp = null;

function redactErrorText(input) {
  return String(input || '')
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://[redacted]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted-key]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

async function getExpressApp() {
  if (cachedApp) return cachedApp;
  // Ensure serverless mode before evaluating the server bundle so app.listen never runs.
  if (!process.env.VERCEL) {
    process.env.VERCEL = '1';
  }
  const mod = await import('./_server.mjs');
  const app = mod.default || mod.app;
  if (typeof app !== 'function') {
    throw new Error('Server bundle did not export an Express handler function.');
  }
  cachedApp = app;
  return cachedApp;
}

export default async function handler(req, res) {
  try {
    const app = await getExpressApp();
    return app(req, res);
  } catch (err) {
    console.error('[CrewLife API boot error]', err);
    if (res.headersSent) return;
    const errorObj = err && typeof err === 'object' ? err : {};
    const name = typeof errorObj.name === 'string' ? errorObj.name : 'Error';
    const code = typeof errorObj.code === 'string' ? errorObj.code : 'SERVER_BOOT_ERROR';
    const detail = redactErrorText(err instanceof Error ? err.message : String(err));
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        error: 'The CrewLife server failed to initialize.',
        code,
        name,
        detail,
        node: process.version,
      }),
    );
  }
}
