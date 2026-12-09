'use strict';
// View model for the studio review log, shared by the studio timeline and the
// admin list so both describe an event the same way in every language.
//
// Event types come from the trigger in 20261213000000_studio_review_log.sql:
// created, updated, submitted, approved, rejected, suspended.
const EVENT_KEYS = { created: 0, updated: 1, submitted: 2, approved: 3, rejected: 4, suspended: 5 };
// Field names are the columns the trigger records in changed_fields.
const FIELD_KEYS = { name: 9, description: 10, website: 11 };
const HISTORY_COLUMNS = 'id,event_type,status,note,changed_fields,actor_id,created_at';

function eventLabel(t, eventType) {
  const key = EVENT_KEYS[eventType];
  return key === undefined ? eventType : t[key];
}

// A saved edit that changes nothing else still has to say what it touched.
function changedLabel(t, changedFields, formatList) {
  const fields = Array.isArray(changedFields) ? changedFields : [];
  if (!fields.length) return t[14];
  const names = fields.map((field) => (FIELD_KEYS[field] === undefined ? field : t[FIELD_KEYS[field]]));
  return formatList(names);
}

// Newest first: the timeline answers "what happened most recently", not
// "where did this start". Ties fall back to the identity column.
function sortHistory(rows) {
  return [...(Array.isArray(rows) ? rows : [])].sort((a, b) => {
    const left = new Date(a?.created_at || 0).getTime();
    const right = new Date(b?.created_at || 0).getTime();
    if (left !== right) return right - left;
    return Number(b?.id || 0) - Number(a?.id || 0);
  });
}

// Rejected and suspended are the only events that carry a reason; the trigger
// stores it in note and leaves it null otherwise.
function historyNote(row) {
  return row?.note && (row.event_type === 'rejected' || row.event_type === 'suspended') ? row.note : null;
}

module.exports = { EVENT_KEYS, FIELD_KEYS, HISTORY_COLUMNS, eventLabel, changedLabel, sortHistory, historyNote };
