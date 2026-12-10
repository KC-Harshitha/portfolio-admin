// Builds DOM nodes with textContent (never innerHTML) so stored text can't inject HTML.
function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) node[k] = v;
  for (const c of children) node.append(c);
  return node;
}
function fill(id, nodes, emptyText) {
  const box = document.getElementById(id);
  box.replaceChildren(...(nodes.length ? nodes : [el('p', { className: 'empty', textContent: emptyText })]));
}

async function load() {
  try {
    const res = await fetch('/api/portfolio');
    if (!res.ok) throw new Error('Server returned ' + res.status);
    const d = await res.json();

    document.title = d.profile.name + ' | Portfolio';
    document.getElementById('name').textContent = d.profile.name;
    document.getElementById('title').textContent = d.profile.title;
    document.getElementById('bio').textContent = d.profile.bio;
    document.getElementById('email').textContent = d.profile.email || '';

    fill('skills-list', d.skills.map((s) => el('div', { className: 'skill' }, [
      el('div', { className: 'row' }, [el('span', { textContent: s.name }), el('span', { textContent: s.level + '%' })]),
      el('div', { className: 'bar' }, [el('span', { style: 'width:' + s.level + '%' })]),
    ])), 'No skills added yet.');

    fill('projects-list', d.projects.map((p) => {
      const card = el('div', { className: 'item' }, [el('h3', { textContent: p.title }), el('p', { textContent: p.description })]);
      if (p.link) card.append(el('a', { href: p.link, textContent: 'View project', target: '_blank', rel: 'noopener' }));
      return card;
    }), 'No projects added yet.');

    fill('achievements-list', d.achievements.map((a) => el('div', { className: 'item' }, [
      el('h3', { textContent: a.title }), el('p', { textContent: String(a.year) }),
    ])), 'No achievements added yet.');
  } catch (err) {
    document.getElementById('name').textContent = 'Could not load portfolio';
    document.getElementById('bio').textContent = 'Check that the server is running, then refresh. (' + err.message + ')';
  }
}
load();
