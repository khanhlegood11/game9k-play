'use strict';
// Shared, local-only validation for the studio profile form. The database
// repeats these rules; this module exists so the UI can explain them first.
const NAME_MAX = 100;
const DESCRIPTION_MAX = 1000;
const WEBSITE_MAX = 2048;

function normalizeStudioProfileInput(input = {}) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const website = typeof input.website === 'string' ? input.website.trim() : '';
  if (!name) return { error: 'name' };
  if (name.length > NAME_MAX) return { error: 'name' };
  if (description.length > DESCRIPTION_MAX) return { error: 'description' };
  if (website) {
    if (website.length > WEBSITE_MAX) return { error: 'website' };
    let parsed;
    try { parsed = new URL(website); } catch { return { error: 'website' }; }
    // The database checks the same literal prefix; credentials are never
    // accepted in a public profile link. The '@' check also covers text the URL
    // parser would fold into the host or a path segment.
    if (!website.startsWith('https://') || parsed.protocol !== 'https:' || parsed.username || parsed.password || website.includes('@')) return { error: 'website' };
  }
  return { error: null, value: { name, description, website: website || null } };
}

// A profile is editable while it is a draft, in review, rejected or approved.
// Suspended profiles are read-only until an admin lifts the suspension.
function canEditStudioProfile(status) {
  return status === 'draft' || status === 'pending' || status === 'rejected' || status === 'approved';
}
// Resubmitting is allowed from every editable state except a live approval;
// the database repeats the rule.
function needsStudioReviewSubmission(status) {
  return status === 'draft' || status === 'pending' || status === 'rejected';
}
// Only an approved profile may publish new games; the database enforces this
// as well, so the UI must not promise more than the server allows.
function studioMayPublish(status) {
  return status === 'approved';
}

module.exports = {
  NAME_MAX,
  DESCRIPTION_MAX,
  WEBSITE_MAX,
  normalizeStudioProfileInput,
  canEditStudioProfile,
  needsStudioReviewSubmission,
  studioMayPublish,
};
