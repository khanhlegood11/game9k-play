'use strict';
// Exact published URL is the current catalog's common identity: many entries
// lack an id and some URLs occur more than once. This is not a secret or proof
// of a play. Do not normalize URLs: query parameters may select different games.
function validateProgressGameUrl(url) {
  if (typeof url !== 'string' || url.length > 2048 || !url.startsWith('https://') || /[\s\u0000-\u001f\u007f\\]/.test(url)) throw new TypeError('Invalid game URL');
  let parsed;
  try { parsed = new URL(url); } catch { throw new TypeError('Invalid game URL'); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new TypeError('Invalid game URL');
  return url;
}
async function progressGameKey(url, cryptoApi = globalThis.crypto) {
  validateProgressGameUrl(url);
  if (!cryptoApi?.subtle) throw new Error('Secure hashing unavailable');
  const digest = await cryptoApi.subtle.digest('SHA-256', new TextEncoder().encode(url));
  if (Object.prototype.toString.call(digest) !== '[object ArrayBuffer]' || digest.byteLength !== 32) throw new Error('Secure hashing unavailable');
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
async function buildProgressCatalog(games, cryptoApi = globalThis.crypto) {
  if (!Array.isArray(games)) throw new TypeError('Invalid catalog');
  const seen = new Map();
  for (const game of games) {
    const key = await progressGameKey(game?.url, cryptoApi);
    const previous = seen.get(key);
    if (previous !== undefined && previous !== game.url) throw new Error('Game key collision');
    seen.set(key, game.url);
  }
  // Safe for a trusted sync job; never use URLs supplied by browser clients.
  return [...seen.keys()].sort().map(game_id => ({ game_id }));
}
module.exports = { validateProgressGameUrl, progressGameKey, buildProgressCatalog };
