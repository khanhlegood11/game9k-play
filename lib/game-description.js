// A translation is usable only while the source description still matches.
function translatedGameDescription(game, lang, viDescriptions, multilingualDescriptions, englishDescriptions = {}) {
  if (!game) return null;
  const item = lang === 'vi' ? viDescriptions[game.url] : lang === 'en' ? englishDescriptions[game.url] : multilingualDescriptions[game.url];
  return item && item.source === game.desc && typeof item[lang] === 'string' && item[lang].trim() ? item[lang] : null;
}
module.exports = { translatedGameDescription };
