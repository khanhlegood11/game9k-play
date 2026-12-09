// Which repository migrations still have to run on a target database.
//
// Supabase records a row per applied migration in
// supabase_migrations.schema_migrations (version, name). Projects that were
// migrated by hand do not use the repository's timestamps: this project records
// 20261209000000_funding_proposals.sql as 20261209130839_game9k_funding_proposals.
// Matching on the timestamp alone would therefore re-run migrations that are
// already applied, so the name is matched first and the timestamp is only a
// fallback.

export function normalise(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// The part of a migration filename that identifies it: studio_directory.
export function migrationSlug(file) {
  return normalise(file.replace(/\.sql$/, '').replace(/^\d+_/, ''));
}

export function isApplied(file, recorded) {
  const slug = migrationSlug(file);
  const version = file.split('_')[0];
  return recorded.some((row) => {
    const name = normalise(row.name);
    return (name && (name === slug || name.endsWith(slug))) || String(row.version) === version;
  });
}

// Files to run, in filename order. A repository whose timestamps were never
// applied still runs everything, in the same order as a fresh database.
export function pendingMigrations(files, recorded) {
  return [...files].filter((file) => file.endsWith('.sql')).sort()
    .filter((file) => !isApplied(file, recorded));
}
