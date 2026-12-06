// A translation is usable only while the source description still matches.
function translatedGameDescription(game, lang, viDescriptions, multilingualDescriptions) {
  if (!game) return null;
  const item = lang === 'vi' ? viDescriptions[game.url] : multilingualDescriptions[game.url];
  return item && item.source === game.desc && typeof item[lang] === 'string' && item[lang].trim() ? item[lang] : null;
}
module.exports = { translatedGameDescription };
