import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.disable('x-powered-by');

// Serve application assets (styles and ES modules)
app.use('/src', express.static(path.join(__dirname, 'src'), {
  dotfiles: 'ignore',
  fallthrough: false,
}));

// Serve index.html for the root route
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/index.html', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Handle missing assets cleanly and fall back to index.html for GET navigation requests
app.use((err, _req, res, next) => {
  if (err && (err.status === 404 || err.statusCode === 404)) {
    return res.status(404).type('text/plain').send('Not Found');
  }
  return next(err);
});

app.use((req, res) => {
  if (req.method === 'GET' && req.accepts('html')) {
    return res.sendFile(path.join(__dirname, 'index.html'));
  }
  return res.status(404).type('text/plain').send('Not Found');
});

app.listen(PORT, HOST, () => {
  console.log(`AceIt server running at http://${HOST}:${PORT}`);
});
