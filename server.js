// Saathi server
// ------------
// A deliberately tiny Express server. All the real work (voice, matching,
// guidance) happens in the browser. The server only:
//   1. serves the static files in /public
//   2. answers GET /api/health so Docker / judges can check it is alive
// No database, no API keys, no outside services.

const path = require('path');
const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0'; // listen on all interfaces so Docker can expose the port

// Simple health check.
app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

// Serve the frontend (index.html, app.js, tasks.json, ...).
app.use(express.static(path.join(__dirname, 'public')));

// Page-like paths without a file extension (e.g. /home) fall back to the
// home screen. Missing files such as /x.js still get a normal 404.
app.get(/^[^.]*$/, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Saathi is running on http://localhost:${PORT}`);
});
