#!/usr/bin/env node
'use strict';

// Produce review artifacts only. No catalog is changed and no game is removed.
const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

function extractGames(html) {
  const match = /\b(?:var|let|const)\s+listaGiochi\s*=\s*\[/.exec(html);
  if (!match) return [];
  const start = html.indexOf('[', match.index);
  let depth = 0, quoted = false, escaped = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === '[') depth++;
    else if (ch === ']' && --depth === 0) return JSON.parse(html.slice(start, i + 1));
  }
  throw new Error('Unterminated listaGiochi array');
}
function feedItems(data) {
  const items = Array.isArray(data) ? data : data?.data || data?.games || data?.items;
  if (!Array.isArray(items)) throw new Error('Unsupported feed structure');
  return items;
}
function cleanUrl(value) {
  try {
    const u = new URL(value);
    return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u.href : '';
  } catch { return ''; }
}
function normalize(game, source) {
  const thumb = game.thumb1 || game.thumb || game.image || game.thumbnailUrl || '';
  return {
    titolo: String(game.title || game.name || game.titolo || '').trim(),
    url: cleanUrl(game.url || game.embed_url || ''),
    img: cleanUrl(typeof thumb === 'object' ? thumb.url || thumb.large : thumb),
    desc: String(game.desc_it || game.description || game.instructions || game.desc || ''),
    categoria: String(game.category || game.categoria || 'Altri').trim(),
    source
  };
}
function statusClass(status) {
  if (status >= 200 && status < 400) return 'ok';
  if (status === 404 || status === 410) return 'possibly_broken';
  return 'inconclusive';
}
async function request(url, options = {}) {
  // Restrict requests and redirects to the game hosts present in this catalog.
  const allowedHosts = new Set(['play.gamepix.com', 'html5.gamemonetize.co', 'cdn.htmlgames.com', 'play.famobi.com']);
  let current = url;
  for (let i = 0; i <= 5; i++) {
    const parsed = new URL(current);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || !allowedHosts.has(parsed.hostname)) throw new Error('Unsupported game host');
    const response = await fetch(current, { ...options, redirect: 'manual', signal: AbortSignal.timeout(12000) });
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      await response.body?.cancel();
      current = new URL(response.headers.get('location'), current).href;
      continue;
    }
    await response.body?.cancel();
    return response.status;
  }
  throw new Error('Too many redirects');
}
async function checkLink(url) {
  try {
    let status = await request(url, { method: 'HEAD' });
    if ([403, 405, 501].includes(status)) status = await request(url, { method: 'GET' });
    return { status, classification: statusClass(status) };
  } catch (error) { return { status: null, classification: 'inconclusive', error: error.name || 'Error' }; }
}
async function main() {
  const out = process.env.REPORT_DIR || 'maintenance-report';
  const pages = ['index.html', ...(await fs.readdir('src')).filter(n => n.endsWith('.html')).map(n => path.join('src', n))];
  const catalog = new Map();
  for (const file of pages) {
    const games = extractGames(await fs.readFile(file, 'utf8'));
    for (const g of games) {
      const url = cleanUrl(g.url);
      if (!url) continue;
      if (!catalog.has(url)) catalog.set(url, { title: g.titolo || '', url, files: [] });
      catalog.get(url).files.push(file);
    }
  }
  const feeds = [['GamePix', process.env.GAMEPIX_FEED_URL], ['GameMonetize', process.env.GAMEMONETIZE_FEED_URL]];
  const feedStatus = [], candidates = [], seen = new Set(catalog.keys());
  for (const [source, url] of feeds) {
    if (!url) { feedStatus.push({ source, status: 'not configured' }); continue; }
    try {
      const safe = cleanUrl(url);
      if (!safe || new URL(safe).protocol !== 'https:') throw new Error('Feed URL must be HTTPS');
      const response = await fetch(safe, { signal: AbortSignal.timeout(30000), redirect: 'error' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const games = feedItems(await response.json());
      let added = 0;
      for (const game of games) {
        const normalized = normalize(game, source);
        if (!normalized.titolo || !normalized.url || !normalized.img || seen.has(normalized.url)) continue;
        seen.add(normalized.url); candidates.push(normalized); added++;
      }
      feedStatus.push({ source, status: 'ok', entries: games.length, new_candidates: added });
    } catch (error) { feedStatus.push({ source, status: 'error', message: error.name === 'TypeError' ? 'Network error' : error.message }); }
  }
  const all = [...catalog.values()];
  const limit = Math.max(0, Number.parseInt(process.env.LINK_CHECK_LIMIT || '100', 10) || 0);
  // Rotate the sample daily to eventually cover the full catalog without hammering providers.
  const day = Math.floor(Date.now() / 86400000);
  const selected = all.length ? Array.from({length: Math.min(limit, all.length)}, (_, i) => all[(day * limit + i) % all.length]) : [];
  const checked = [];
  for (const game of selected) {
    const first = await checkLink(game.url);
    // A single 404/410 is not proof of a permanently broken game.
    if (first.classification === 'possibly_broken') {
      await delay(1000);
      const second = await checkLink(game.url);
      checked.push({ ...game, first, second, review: second.classification === 'possibly_broken' });
    } else checked.push({ ...game, first, review: false });
    await delay(100);
  }
  const summary = { generated_at: new Date().toISOString(), unique_urls: all.length, checked: checked.length, possibly_broken: checked.filter(x => x.review).length, inconclusive: checked.filter(x => x.first.classification === 'inconclusive').length, feeds: feedStatus, new_candidates: candidates.length };
  await fs.mkdir(out, { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n'),
    fs.writeFile(path.join(out, 'new-games.json'), JSON.stringify(candidates, null, 2) + '\n'),
    fs.writeFile(path.join(out, 'link-results.json'), JSON.stringify(checked, null, 2) + '\n')
  ]);
  console.log(JSON.stringify(summary, null, 2));
  if (feedStatus.some(x => x.status === 'error')) process.exitCode = 1;
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { extractGames, feedItems, normalize, cleanUrl, statusClass, checkLink };
