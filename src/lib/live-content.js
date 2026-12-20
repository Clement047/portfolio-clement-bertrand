// Editable content (contact details, presentation, projects, portrait anecdotes).
// The build carries a default copy (src/data/content.json); every page then loads
// the current version from the server (/api/content), edited in the back office
// (/admin/). A change is visible on the next page load, with no rebuild.
import defaults from '../data/content.json';
import { getLang } from './i18n.js';

let current = defaults, request = null;

const isContent = data => !!data && Array.isArray(data.contact) && Array.isArray(data.presentation)
  && Array.isArray(data.projects) && Array.isArray(data.facts);

export function mergeProjects(saved) {
  return defaults.projects.map(base => {
    const item = saved.find(project => project.slug === base.slug || (base.slug === 'mlj-studio' && project.slug === 'nokturne-studio'));
    if (!item) return base;
    return { ...base, ...item, slug: base.slug, number: base.number, color: base.color, title: item.slug === 'nokturne-studio' ? base.title : item.title };
  });
}

export function getContent() { return current; }

// One request per page view; falls back to the built-in copy if the server is unreachable.
export function loadContent() {
  return request ??= fetch('/api/content', { cache: 'no-cache', headers: { Accept: 'application/json' } })
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      if (isContent(data)) {
        current = { ...data, projects: mergeProjects(data.projects) };
        document.dispatchEvent(new CustomEvent('portfolio:content', { detail: current }));
      }
      return current;
    })
    .catch(() => current);
}

// A field written in both languages: { fr, en }.
export function pick(field) {
  if (!field || typeof field !== 'object') return field ?? '';
  return (getLang() === 'en' ? field.en : field.fr) || field.fr || '';
}

export function contactById(id) { return current.contact.find(item => item.id === id); }

// Displayed handle: Instagram is shown with its @.
export function contactText(item) { return item.id === 'instagram' ? '@' + item.label : item.label; }

// Static markup rendered by Astro: presentation paragraphs and contact links.
function applyToPage() {
  for (const copy of document.querySelectorAll('[data-content-presentation]')) {
    const paragraphs = current.presentation.map(item => {
      const p = document.createElement('p');
      pick(item).split('\n').forEach((line, i) => { if (i) p.append(document.createElement('br')); p.append(line); });
      return p;
    });
    copy.replaceChildren(...paragraphs);
  }
  for (const link of document.querySelectorAll('[data-contact-id]')) {
    const item = contactById(link.dataset.contactId);
    if (!item) continue;
    link.href = item.href;
    const text = link.querySelector('[data-contact-text]');
    if (text) text.textContent = contactText(item);
  }
}

let mounted = false;
export function mountLiveContent() {
  applyToPage();
  loadContent();
  if (mounted) return;
  mounted = true;
  document.addEventListener('portfolio:content', applyToPage);
  document.addEventListener('portfolio:lang', applyToPage);
  document.addEventListener('astro:page-load', applyToPage);
}
