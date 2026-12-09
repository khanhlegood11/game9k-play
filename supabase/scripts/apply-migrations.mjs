// Applies repository migrations in filename order against the chosen database,
// and refuses to run the studio directory migration before a clean backfill
// preview. Nothing here is automatic: it never runs unless it is called.
//
// Preview only (no writes, prints what the backfill would create):
//   node supabase/scripts/apply-migrations.mjs --dry-run --url postgres://...
// Apply:
//   node supabase/scripts/apply-migrations.mjs --apply --url postgres://...
//
// The connection string comes from the argument or DATABASE_URL. It is the
// project's database password from the Supabase dashboard; it is never stored
// in the repository.
import {readFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {pendingMigrations} from './migration-plan.mjs';

const MIGRATIONS = path.resolve('supabase/migrations');
const PREVIEW = path.resolve('supabase/backfill/studio_directory_preview.sql');
const STUDIO = '20261212000000_studio_directory.sql';
// The project's own history table may be absent on a database that was
// migrated with raw SQL; be explicit about what is read and written.
const HISTORY = 'supabase_migrations.schema_migrations';

// The history row is what stops the next run from applying the same file again:
// re-running a table-creating migration aborts on the first existing object.
// Supabase's own table has extra bookkeeping columns, so only the two columns
// that identify the migration are written.
async function recordMigration(client, file) {
  const name = file.replace(/\.sql$/, '');
  const version = file.split('_')[0];
  const exists = await client.query(
    "select to_regclass('supabase_migrations.schema_migrations') as table"
  );
  if (!exists.rows[0].table) {
    await client.query('create schema if not exists supabase_migrations');
    await client.query(
      `create table ${HISTORY} (version text primary key, name text)`
    );
  }
  const columns = await client.query(
    `select column_name from information_schema.columns where table_schema='supabase_migrations' and table_name='schema_migrations'`
  );
  const hasName = columns.rows.some((row) => row.column_name === 'name');
  await client.query(
    hasName
      ? `insert into ${HISTORY}(version,name) values ($1,$2) on conflict do nothing`
      : `insert into ${HISTORY}(version) values ($1) on conflict do nothing`,
    hasName ? [version, name] : [version]
  );
}

function parseArgs(argv) {
  const mode = argv.includes('--apply') ? 'apply' : argv.includes('--dry-run') ? 'dry-run' : null;
  if (!mode) throw new Error('Pass --dry-run or --apply');
  const at = argv.indexOf('--url');
  const url = (at === -1 ? process.env.DATABASE_URL : argv[at + 1]) || '';
  if (!url) throw new Error('Pass --url postgres://... or set DATABASE_URL');
  return {mode, url};
}

async function loadPg() {
  try {
    return (await import('pg')).default;
  } catch {
    throw new Error('This script needs the pg driver: npm install --no-save pg');
  }
}

async function recordedMigrations(client) {
  const exists = await client.query(
    "select to_regclass('supabase_migrations.schema_migrations') as table"
  );
  if (!exists.rows[0].table) return [];
  const rows = await client.query(`select version::text as version, name from ${HISTORY}`);
  return rows.rows;
}

export async function run(client, {mode}) {
    const files = (await readdir(MIGRATIONS)).filter((f) => f.endsWith('.sql'));
    const recorded = await recordedMigrations(client);
    const pending = pendingMigrations(files, recorded);
    console.log(`mode=${mode} recorded=${recorded.length} pending=${pending.length}`);
    for (const file of pending) console.log(`  pending: ${file}`);
    if (!pending.includes(STUDIO) && files.includes(STUDIO)) {
      // Already applied: the preview would describe nothing.
      const applied = await client.query(`select to_regclass('public.game9k_studios') as table`);
      console.log(`studio directory: ${applied.rows[0].table ? 'applied' : 'recorded but missing'}`);
      if (mode === 'apply') return;
    }

    // The preview is a read-only select and always runs first.
    const preview = await client.query(await readFile(PREVIEW, 'utf8'));
    const rows = preview.rows.filter((row) => row.account);
    console.table(rows.map((row) => ({
      account: row.account,
      games: row.games,
      proposed_name: row.proposed_name,
      outcome: row.outcome,
      note: row.note,
    })));
    const skipped = rows.filter((row) => String(row.outcome).startsWith('skipped'));
    const created = rows.length - skipped.length;
    console.log(`accounts=${rows.length} draft_profiles=${created} skipped=${skipped.length}`);
    if (rows.length && preview.rows[0].backfill_not_yet_applied === false) {
      console.log('studio directory is already applied; the rows above are history, not a plan');
    }
    if (mode === 'dry-run') return;
    if (!rows.length && !pending.includes(STUDIO)) {
      console.log('nothing to apply');
      return;
    }
    for (const file of pending) {
      console.log(`applying ${file}`);
      const sql = await readFile(path.join(MIGRATIONS, file), 'utf8');
      await client.query('begin');
      try {
        // Migrations are multi-statement scripts; exec where the driver has it.
        if (typeof client.exec === 'function') await client.exec(sql);
        else await client.query(sql);
        await recordMigration(client, file);
        await client.query('commit');
        console.log(`applied ${file}`);
      } catch (error) {
        await client.query('rollback');
        throw new Error(`${file} failed, rolled back: ${error.message}`);
      }
    }
    console.log('done');
}

async function main() {
  const {mode, url} = parseArgs(process.argv.slice(2));
  const pg = await loadPg();
  const client = new pg.Client({connectionString: url});
  await client.connect();
  try {
    await run(client, {mode});
  } finally {
    await client.end();
  }
}

// The script is importable for tests; only its own execution connects.
if (process.argv[1] && process.argv[1].endsWith('apply-migrations.mjs')) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
