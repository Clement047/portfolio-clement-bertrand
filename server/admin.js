// Back-office page: login, then forms for the editable content. Every text is set
// with textContent / value (never innerHTML), so edited content cannot inject markup.
const $ = selector => document.querySelector(selector);
const api = (url, options = {}) => fetch(url, {
  credentials: 'same-origin',
  ...options,
  headers: { 'Content-Type': 'application/json', 'X-Portfolio-Admin': '1', ...(options.headers || {}) },
}).then(async response => {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Erreur ' + response.status), { status: response.status });
  return data;
});

let content = null, dirty = false;

function element(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'on') for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter(child => child !== null && child !== undefined));
  return node;
}

function setStatus(text, kind = '') { const status = $('#status'); status.textContent = text; status.className = 'status ' + kind; }
function changed() { dirty = true; setStatus('Modifications non enregistrées.'); }

// A labelled input bound to obj[key].
function field(label, obj, key, { multiline = false, list = false } = {}) {
  const id = 'f' + Math.random().toString(36).slice(2);
  const value = list ? (obj[key] || []).join(', ') : obj[key] || '';
  const input = element(multiline ? 'textarea' : 'input', {
    id, value,
    on: { input: event => { obj[key] = list ? event.target.value.split(',').map(s => s.trim()).filter(Boolean) : event.target.value; changed(); } },
  });
  return element('div', {}, element('label', { htmlFor: id, textContent: label }), input);
}

function bilingual(title, obj, options) {
  return element('div', { className: 'row two' }, field(title + ' — français', obj, 'fr', options), field(title + ' — anglais', obj, 'en', options));
}

function moveTools(items, index, render) {
  const move = delta => { const target = index + delta; if (target < 0 || target >= items.length) return; [items[index], items[target]] = [items[target], items[index]]; changed(); render(); };
  return element('div', { className: 'tools' },
    element('button', { type: 'button', className: 'small', textContent: '↑', ariaLabel: 'Monter', on: { click: () => move(-1) } }),
    element('button', { type: 'button', className: 'small', textContent: '↓', ariaLabel: 'Descendre', on: { click: () => move(1) } }),
    element('button', { type: 'button', className: 'small danger', textContent: 'Supprimer', on: { click: () => { if (confirm('Supprimer cet élément ?')) { items.splice(index, 1); changed(); render(); } } } }));
}

function renderContact() {
  $('#contact-list').replaceChildren(...content.contact.map(item => element('div', { className: 'card' },
    element('div', { className: 'card-head' }, element('strong', { textContent: item.name })),
    element('div', { className: 'row two' }, field('Texte affiché', item, 'label'), field('Lien (https:// ou mailto:)', item, 'href')))));
}
function renderPresentation() {
  $('#presentation-list').replaceChildren(...content.presentation.map((item, index) => element('div', { className: 'card' },
    element('div', { className: 'card-head' }, element('strong', { textContent: 'Paragraphe ' + (index + 1) }), moveTools(content.presentation, index, renderPresentation)),
    bilingual('Texte', item, { multiline: true }))));
}
function renderProjects() {
  $('#project-list').replaceChildren(...content.projects.map(item => element('div', { className: 'card' },
    element('div', { className: 'card-head' }, element('strong', {}, element('span', { className: 'dot', style: `background:${item.color}` }), `${item.number} / ${item.title}`)),
    bilingual('Description', item.description, { multiline: true }),
    bilingual('Compétences', item.skills, { list: true }))));
}
function renderFacts() {
  $('#fact-list').replaceChildren(...content.facts.map((item, index) => element('div', { className: 'card' },
    element('div', { className: 'card-head' }, element('strong', { textContent: 'Anecdote ' + (index + 1) }), moveTools(content.facts, index, renderFacts)),
    bilingual('Texte', item, { multiline: true }))));
}
function renderAll() { renderContact(); renderPresentation(); renderProjects(); renderFacts(); }

async function loadHistory() {
  const { versions } = await api('/api/admin/history');
  const select = $('#history');
  select.replaceChildren(element('option', { value: '', textContent: versions.length ? 'Versions précédentes…' : 'Aucune version précédente' }),
    ...versions.map(name => {
      const date = name.replace(/^content-|\.json$/g, '').replace(/^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2}).*$/, '$1 $2:$3:$4 UTC');
      return element('option', { value: name, textContent: date });
    }));
}

async function openEditor() {
  content = await fetch('/api/content', { cache: 'no-cache' }).then(response => response.json());
  renderAll();
  $('#login').hidden = true; $('#editor').hidden = false; $('#bar').hidden = false;
  dirty = false; setStatus('Aucune modification.');
  loadHistory().catch(() => {});
}

$('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  $('#login-error').textContent = '';
  try { await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: $('#password').value }) }); $('#password').value = ''; await openEditor(); }
  catch (error) { $('#login-error').textContent = error.message; }
});

for (const tab of document.querySelectorAll('[data-tab]')) tab.addEventListener('click', () => {
  for (const other of document.querySelectorAll('[data-tab]')) other.setAttribute('aria-selected', String(other === tab));
  for (const panel of document.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== tab.dataset.tab;
});
$('#add-paragraph').addEventListener('click', () => { content.presentation.push({ fr: '', en: '' }); changed(); renderPresentation(); });
$('#add-fact').addEventListener('click', () => { content.facts.push({ fr: '', en: '' }); changed(); renderFacts(); });

$('#save').addEventListener('click', async () => {
  setStatus('Enregistrement…');
  try {
    const result = await api('/api/admin/content', { method: 'PUT', body: JSON.stringify(content) });
    content = result.content; renderAll(); dirty = false;
    setStatus('Enregistré : visible sur le site au prochain chargement.', 'ok');
    loadHistory().catch(() => {});
  } catch (error) {
    setStatus(error.message, 'error');
    if (error.status === 401) { $('#editor').hidden = true; $('#bar').hidden = true; $('#login').hidden = false; }
  }
});
$('#restore').addEventListener('click', async () => {
  const version = $('#history').value;
  if (!version || !confirm('Remplacer le contenu actuel par cette version ?')) return;
  try { const result = await api('/api/admin/restore', { method: 'POST', body: JSON.stringify({ version }) }); content = result.content; renderAll(); dirty = false; setStatus('Version restaurée et publiée.', 'ok'); loadHistory().catch(() => {}); }
  catch (error) { setStatus(error.message, 'error'); }
});
$('#export').addEventListener('click', () => {
  const link = element('a', { href: URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' })), download: 'content.json' });
  link.click(); URL.revokeObjectURL(link.href);
});
$('#logout').addEventListener('click', async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => {}); location.reload(); });
addEventListener('beforeunload', event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });

api('/api/admin/session').then(openEditor).catch(() => { $('#login').hidden = false; $('#password').focus(); });
