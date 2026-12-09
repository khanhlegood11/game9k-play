// A message's wording always carries the meaning; colour is an additional cue.
function adminNoticeTone(key) {
  if ([0, 1, 3, 4, 6].includes(key)) return 'error';
  if ([2, 5, 7, 8, 9].includes(key)) return 'success';
  return 'info';
}
function fundingNoticeTone(key) {
  if ([26, 27, 28, 30].includes(key)) return 'error';
  if ([29, 31].includes(key)) return 'success';
  return 'info';
}
function authNoticeTone(message) {
  if (message?.key === 16) return 'success';
  if (message?.key === 15) return 'info';
  return 'error';
}
function studioNoticeTone(message) {
  if (message?.uncertain) return 'info';
  return message?.error || message?.loadError ? 'error' : 'success';
}
// Profile messages: validation errors and failed writes are errors, saved
// changes are success, and an unconfirmed write is informational because the
// outcome is unknown.
function studioProfileNoticeTone(notice) {
  if (notice?.uncertain) return 'info';
  if (notice?.invalidField || notice?.error) return 'error';
  return 'success';
}
function studioAdminNoticeTone(notice) {
  if (notice?.uncertain) return 'info';
  return 'success';
}
module.exports = { adminNoticeTone, fundingNoticeTone, authNoticeTone, studioNoticeTone, studioProfileNoticeTone, studioAdminNoticeTone };
