// A computed grid template reports one pixel track per column in modern browsers.
function pageSizeForGrid(template) {
  const columns = String(template || '').trim().split(/\s+/).filter(track => /^\d+(?:\.\d+)?px$/.test(track)).length;
  return Math.max(1, columns) * 4;
}
module.exports = { pageSizeForGrid };
