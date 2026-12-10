const express = require('express');
const path = require('path');
const app = express();

const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'admin123'; // change on the host!

app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- in-memory data (resets when the server restarts) ----------
// Starting content lives in seed.js, so you can set your own defaults there.
const db = require('./seed');
const nextId = {};
for (const k of ['skills', 'projects', 'achievements']) nextId[k] = db[k].reduce((m, x) => Math.max(m, x.id), 0) + 1;

// ---------- validation rules ----------
// type: 'string' | 'number' | 'url'. Every field is required unless optional:true.
const schemas = {
  profile: {
    name: { type: 'string', max: 60 },
    title: { type: 'string', max: 80 },
    bio: { type: 'string', max: 500 },
    email: { type: 'email', max: 80, optional: true },
  },
  skills: { name: { type: 'string', max: 40 }, level: { type: 'number', min: 0, max: 100 } },
  projects: {
    title: { type: 'string', max: 80 },
    description: { type: 'string', max: 400 },
    link: { type: 'url', max: 200, optional: true },
  },
  achievements: { title: { type: 'string', max: 120 }, year: { type: 'number', min: 1990, max: 2100 } },
};

// Returns { data, errors }. Only the fields in the schema are kept.
function validate(schema, body) {
  const errors = [];
  const data = {};
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { data, errors: ['Request body must be a JSON object.'] };
  }
  for (const [field, rule] of Object.entries(schema)) {
    let v = body[field];
    const missing = v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
    if (missing) {
      if (rule.optional) { data[field] = ''; continue; }
      errors.push(`"${field}" is required.`);
      continue;
    }
    if (rule.type === 'number') {
      if (typeof v !== 'number' || !Number.isFinite(v)) { errors.push(`"${field}" must be a number.`); continue; }
      if (rule.min !== undefined && v < rule.min) errors.push(`"${field}" must be at least ${rule.min}.`);
      if (rule.max !== undefined && v > rule.max) errors.push(`"${field}" must be at most ${rule.max}.`);
      data[field] = v;
    } else {
      if (typeof v !== 'string') { errors.push(`"${field}" must be text.`); continue; }
      v = v.trim();
      if (rule.max && v.length > rule.max) errors.push(`"${field}" must be at most ${rule.max} characters.`);
      if (rule.type === 'email' && !/^\S+@\S+\.\S+$/.test(v)) errors.push(`"${field}" must be a valid email address.`);
      if (rule.type === 'url' && !/^https?:\/\/\S+$/i.test(v)) errors.push(`"${field}" must start with http:// or https://.`);
      data[field] = v;
    }
  }
  return { data, errors };
}

const fail = (res, code, error, details) => res.status(code).json({ error, details: details || [] });

// ---------- auth: reading is public, changing needs the admin key ----------
function requireAdmin(req, res, next) {
  if (req.get('x-admin-key') !== ADMIN_KEY) return fail(res, 401, 'Wrong or missing admin key.');
  next();
}

// ---------- routes ----------
app.get('/api/admin/check', requireAdmin, (req, res) => res.json({ ok: true }));

app.get('/api/portfolio', (req, res) => res.json(db));

app.get('/api/profile', (req, res) => res.json(db.profile));
app.put('/api/profile', requireAdmin, (req, res) => {
  const { data, errors } = validate(schemas.profile, req.body);
  if (errors.length) return fail(res, 400, 'Validation failed.', errors);
  db.profile = data;
  res.json(db.profile);
});

function parseId(req) {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

for (const name of ['skills', 'projects', 'achievements']) {
  const list = () => db[name];

  app.get(`/api/${name}`, (req, res) => res.json(list()));

  app.get(`/api/${name}/:id`, (req, res) => {
    const id = parseId(req);
    if (id === null) return fail(res, 400, 'ID must be a positive whole number.');
    const item = list().find((x) => x.id === id);
    if (!item) return fail(res, 404, 'Item not found.');
    res.json(item);
  });

  app.post(`/api/${name}`, requireAdmin, (req, res) => {
    const { data, errors } = validate(schemas[name], req.body);
    if (errors.length) return fail(res, 400, 'Validation failed.', errors);
    const key = name === 'skills' ? 'name' : 'title';
    if (list().some((x) => x[key].toLowerCase() === data[key].toLowerCase())) {
      return fail(res, 409, `An item with this ${key} already exists.`);
    }
    const item = { id: nextId[name]++, ...data };
    list().push(item);
    res.status(201).json(item);
  });

  app.put(`/api/${name}/:id`, requireAdmin, (req, res) => {
    const id = parseId(req);
    if (id === null) return fail(res, 400, 'ID must be a positive whole number.');
    const index = list().findIndex((x) => x.id === id);
    if (index === -1) return fail(res, 404, 'Item not found.');
    const { data, errors } = validate(schemas[name], req.body);
    if (errors.length) return fail(res, 400, 'Validation failed.', errors);
    const key = name === 'skills' ? 'name' : 'title';
    if (list().some((x) => x.id !== id && x[key].toLowerCase() === data[key].toLowerCase())) {
      return fail(res, 409, `An item with this ${key} already exists.`);
    }
    list()[index] = { id, ...data };
    res.json(list()[index]);
  });

  app.delete(`/api/${name}/:id`, requireAdmin, (req, res) => {
    const id = parseId(req);
    if (id === null) return fail(res, 400, 'ID must be a positive whole number.');
    const index = list().findIndex((x) => x.id === id);
    if (index === -1) return fail(res, 404, 'Item not found.');
    list().splice(index, 1);
    res.status(204).end();
  });
}

// ---------- error handling ----------
app.use('/api', (req, res) => fail(res, 404, 'Unknown API route.'));
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return fail(res, 400, 'Request body is not valid JSON.');
  if (err.type === 'entity.too.large') return fail(res, 413, 'Request body is too large.');
  console.error(err);
  fail(res, 500, 'Something went wrong on the server.');
});

if (ADMIN_KEY === 'admin123') console.warn('WARNING: using the default ADMIN_KEY. Set the ADMIN_KEY environment variable.');
app.listen(PORT, () => console.log(`Portfolio running on http://localhost:${PORT}  (admin: /admin.html)`));
