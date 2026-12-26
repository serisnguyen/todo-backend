const express = require('express');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const DEFAULT_DB = path.join(__dirname, 'data.local.json');
const SEED_FILE = path.join(__dirname, 'data.json');
const titleValid = title => typeof title === 'string' && title.trim().length > 0 && title.trim().length <= 200;
const isTodo = item => item && typeof item.id === 'string' && titleValid(item.title) && typeof item.completed === 'boolean';

async function readTodos(dbFile, seedFile) {
  let raw;
  try { raw = await fs.readFile(dbFile, 'utf8'); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    if (!seedFile) return [];
    try { raw = await fs.readFile(seedFile, 'utf8'); }
    catch (seedError) { if (seedError.code === 'ENOENT') return []; throw seedError; }
  }
  const data = JSON.parse(raw);
  if (!Array.isArray(data) || !data.every(isTodo)) throw new Error('Invalid todo storage format');
  return data;
}

async function writeTodos(dbFile, todos) {
  await fs.mkdir(path.dirname(dbFile), { recursive: true });
  const temp = dbFile + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(temp, JSON.stringify(todos, null, 2) + '\n', 'utf8');
    await fs.rename(temp, dbFile);
  } finally { await fs.rm(temp, { force: true }); }
}

async function createApp({ dbFile = DEFAULT_DB, seedFile = dbFile === DEFAULT_DB ? SEED_FILE : undefined } = {}) {
  let todos = await readTodos(dbFile, seedFile);
  let queue = Promise.resolve();
  // Serialize writes and publish new in-memory state only after a completed save.
  const mutate = fn => {
    const action = queue.then(async () => {
      const { next, status, body } = fn(todos);
      if (next) { await writeTodos(dbFile, next); todos = next; }
      return { status, body };
    });
    queue = action.catch(() => {});
    return action;
  };

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
  app.get('/api/v1/todos', (_req, res) => res.json(todos));

  app.post('/api/v1/todos', async (req, res) => {
    const { title } = req.body || {};
    if (!titleValid(title)) return res.status(400).json({ message: 'Title must be a non-empty string of at most 200 characters.' });
    const todo = { id: randomUUID(), title: title.trim(), completed: false, createdAt: new Date().toISOString() };
    const result = await mutate(current => ({ next: [...current, todo], status: 201, body: todo }));
    res.status(result.status).json(result.body);
  });

  app.put('/api/v1/todos/:id', async (req, res) => {
    const { title, completed } = req.body || {};
    if (title === undefined && completed === undefined) return res.status(400).json({ message: 'Provide title or completed.' });
    if (title !== undefined && !titleValid(title)) return res.status(400).json({ message: 'Invalid title.' });
    if (completed !== undefined && typeof completed !== 'boolean') return res.status(400).json({ message: 'Completed must be a boolean.' });
    const result = await mutate(current => {
      const item = current.find(todo => todo.id === req.params.id);
      if (!item) return { status: 404, body: { message: 'Todo not found.' } };
      const updated = { ...item, ...(title !== undefined ? { title: title.trim() } : {}), ...(completed !== undefined ? { completed } : {}) };
      return { next: current.map(todo => todo.id === item.id ? updated : todo), status: 200, body: updated };
    });
    res.status(result.status).json(result.body);
  });

  app.delete('/api/v1/todos/:id', async (req, res) => {
    const result = await mutate(current => {
      if (!current.some(todo => todo.id === req.params.id)) return { status: 404, body: { message: 'Todo not found.' } };
      return { next: current.filter(todo => todo.id !== req.params.id), status: 200, body: { message: 'Todo deleted.', id: req.params.id } };
    });
    res.status(result.status).json(result.body);
  });

  app.use((_req, res) => res.status(404).json({ message: 'Route not found.' }));
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ message: 'Request too large.' });
    console.error('Request failed:', error.code || error.name);
    res.status(500).json({ message: 'Unable to complete request.' });
  });
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createApp({ dbFile: process.env.TODO_DB_FILE ? path.resolve(process.env.TODO_DB_FILE) : DEFAULT_DB })
    .then(app => app.listen(port, '127.0.0.1', () => console.log('Todo API: http://127.0.0.1:' + port)))
    .catch(error => { console.error('Unable to start:', error.message); process.exitCode = 1; });
}
module.exports = { createApp };
