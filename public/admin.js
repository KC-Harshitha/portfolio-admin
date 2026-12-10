// Field lists drive both the forms and the API calls.
const config = {
  skills:       { label: 'Skills',       fields: [['name', 'Skill name', 'text'], ['level', 'Level (0-100)', 'number']], show: (i) => `${i.name} (${i.level}%)` },
  projects:     { label: 'Projects',     fields: [['title', 'Title', 'text'], ['description', 'Description', 'textarea'], ['link', 'Link (optional, https://...)', 'text']], show: (i) => i.title },
  achievements: { label: 'Achievements', fields: [['title', 'Title', 'text'], ['year', 'Year', 'number']], show: (i) => `${i.title} (${i.year})` },
};
const profileFields = [['name', 'Name', 'text'], ['title', 'Title', 'text'], ['bio', 'Bio', 'textarea'], ['email', 'Email (optional)', 'text']];

let adminKey = '';
const statusBox = document.getElementById('status');
const forms = {};     // name -> { form, editingId }

function say(msg, isError) { statusBox.textContent = msg; statusBox.className = 'status' + (isError ? ' error' : ''); }

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-admin-key': adminKey },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = [data && data.error, ...((data && data.details) || [])].filter(Boolean).join(' ');
    throw new Error(msg || 'Request failed (' + res.status + ')');
  }
  return data;
}

function el(tag, props = {}, kids = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) n[k] = v;
  for (const c of kids) n.append(c);
  return n;
}

function buildForm(fields, prefix) {
  const form = el('form');
  for (const [name, label, type] of fields) {
    const id = prefix + '-' + name;
    form.append(el('label', { htmlFor: id, textContent: label }));
    form.append(type === 'textarea' ? el('textarea', { id, name, rows: 3 }) : el('input', { id, name, type }));
  }
  return form;
}

// Turns form inputs into a JSON object. Empty number boxes are left out so the server reports them as missing.
function readForm(form, fields) {
  const out = {};
  for (const [name, , type] of fields) {
    const v = form.elements[name].value;
    if (type === 'number') { if (v.trim() !== '') out[name] = Number(v); }
    else out[name] = v;
  }
  return out;
}

function setForm(form, fields, item) {
  for (const [name] of fields) form.elements[name].value = item ? (item[name] ?? '') : '';
}

async function refreshList(name) {
  const { listBox } = forms[name];
  const items = await api('GET', '/api/' + name);
  if (!items.length) { listBox.replaceChildren(el('p', { className: 'empty', textContent: 'Nothing here yet. Use the form to add the first one.' })); return; }
  listBox.replaceChildren(...items.map((item) => {
    const edit = el('button', { className: 'ghost', type: 'button', textContent: 'Edit' });
    const del = el('button', { className: 'danger', type: 'button', textContent: 'Delete' });
    edit.onclick = () => startEdit(name, item);
    del.onclick = () => removeItem(name, item);
    return el('div', { className: 'list-item' }, [el('span', { textContent: config[name].show(item) }), el('div', { className: 'actions' }, [edit, del])]);
  }));
}

function startEdit(name, item) {
  const f = forms[name];
  f.editingId = item.id;
  setForm(f.form, config[name].fields, item);
  f.submit.textContent = 'Save changes';
  f.cancel.hidden = false;
  say('Editing "' + config[name].show(item) + '".');
}

function resetForm(name) {
  const f = forms[name];
  f.editingId = null;
  setForm(f.form, config[name].fields, null);
  f.submit.textContent = 'Add';
  f.cancel.hidden = true;
}

async function removeItem(name, item) {
  if (!window.confirm('Delete "' + config[name].show(item) + '"?')) return;
  try {
    await api('DELETE', `/api/${name}/${item.id}`);
    if (forms[name].editingId === item.id) resetForm(name);
    say('Deleted.');
    await refreshList(name);
  } catch (e) { say(e.message, true); }
}

function buildPanel(name) {
  const c = config[name];
  const form = buildForm(c.fields, name);
  const submit = el('button', { type: 'submit', textContent: 'Add' });
  const cancel = el('button', { type: 'button', className: 'ghost', textContent: 'Cancel', hidden: true });
  form.append(el('div', { style: 'margin-top:14px;display:flex;gap:8px' }, [submit, cancel]));
  const listBox = el('div');
  forms[name] = { form, submit, cancel, listBox, editingId: null };

  cancel.onclick = () => { resetForm(name); say(''); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = forms[name];
    try {
      const body = readForm(form, c.fields);
      if (f.editingId) { await api('PUT', `/api/${name}/${f.editingId}`, body); say('Changes saved.'); }
      else { await api('POST', '/api/' + name, body); say('Added.'); }
      resetForm(name);
      await refreshList(name);
    } catch (err) { say(err.message, true); }
  };
  return el('div', { className: 'panel' }, [el('h2', { textContent: c.label }), el('div', { className: 'cols' }, [form, listBox])]);
}

function buildProfilePanel() {
  const form = buildForm(profileFields, 'profile');
  form.append(el('div', { style: 'margin-top:14px' }, [el('button', { type: 'submit', textContent: 'Save profile' })]));
  forms.profile = { form };
  form.onsubmit = async (e) => {
    e.preventDefault();
    try { await api('PUT', '/api/profile', readForm(form, profileFields)); say('Profile saved.'); }
    catch (err) { say(err.message, true); }
  };
  return el('div', { className: 'panel' }, [el('h2', { textContent: 'Profile' }), form]);
}

async function unlock() {
  adminKey = document.getElementById('key').value;
  try {
    await api('GET', '/api/admin/check');
    const profile = await api('GET', '/api/profile');
    const panels = document.getElementById('panels');
    panels.replaceChildren(buildProfilePanel(), ...Object.keys(config).map(buildPanel));
    setForm(forms.profile.form, profileFields, profile);
    for (const name of Object.keys(config)) await refreshList(name);
    say('Unlocked. Changes appear on the public page straight away.');
  } catch (e) { say(e.message, true); }
}
document.getElementById('save-key').onclick = unlock;
document.getElementById('key').addEventListener('keydown', (e) => { if (e.key === 'Enter') unlock(); });
