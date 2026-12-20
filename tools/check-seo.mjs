import fs from 'node:fs';
import assert from 'node:assert/strict';
import { getSeo, indexablePaths, SITE_URL } from '../src/data/seo.js';

const root = new URL('../', import.meta.url);
const titles = new Set(), descriptions = new Set();
for (const path of indexablePaths) {
  const seo = getSeo(path);
  assert.equal(seo.canonical, SITE_URL + path);
  assert.equal(seo.noindex, false);
  assert.ok(seo.title.startsWith('Clément Bertrand'));
  assert.ok(!titles.has(seo.title), 'Duplicate title: ' + path); titles.add(seo.title);
  assert.ok(!descriptions.has(seo.description), 'Duplicate description: ' + path); descriptions.add(seo.description);
  const html = fs.readFileSync(new URL('dist/' + path.slice(1) + 'index.html', root), 'utf8');
  assert.equal((html.match(/<title>/g) || []).length, 1, path);
  assert.equal((html.match(/name="description"/g) || []).length, 1, path);
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1, path);
  assert.ok(html.includes('max-image-preview:large'), path);
  const match = html.match(/type="application\/ld\+json"[^>]*>(.*?)<\/script>/s);
  assert.ok(match, 'Missing JSON-LD: ' + path);
  assert.deepEqual(JSON.parse(match[1]), seo.graph);
  const ids = seo.graph['@graph'].map(node => node['@id']); assert.equal(new Set(ids).size, ids.length);
  assert.ok(fs.existsSync(new URL('public' + new URL(seo.imageUrl).pathname, root)), 'Missing social image: ' + path);
  if (path === '/musiques/') {
    const tracks = seo.graph['@graph'].filter(node => node['@type'] === 'MusicRecording');
    assert.equal(tracks.length, 4);
    for (const track of tracks) {
      assert.equal(track.recordingOf['@type'], 'MusicComposition');
      assert.equal(track.recordingOf.composer['@id'], SITE_URL + '/#person');
      assert.ok(fs.existsSync(new URL('public' + new URL(track.audio.contentUrl).pathname, root)));
    }
  }
}
const sitemap = fs.readFileSync(new URL('dist/sitemap.xml', root), 'utf8');
const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
assert.deepEqual(urls, indexablePaths.map(path => SITE_URL + path));
for (const path of ['/test-ville/', '/test-espace/']) assert.equal(getSeo(path).noindex, true);
assert.equal(getSeo('/projets/we-heard-you?from=space').canonical, SITE_URL + '/projets/we-heard-you/');
assert.match(fs.readFileSync(new URL('dist/project-orbit/index.html', root), 'utf8'), /name="robots" content="noindex, follow"/);
console.log(`SEO validé : ${indexablePaths.length} pages, titres et descriptions uniques, graphes JSON-LD et ressources présents, sitemap cohérent.`);
