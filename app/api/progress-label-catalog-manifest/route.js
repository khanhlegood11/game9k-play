import games from '../../../data/games.json';
import deployment from '../../../data/deployment-info.json';
import { createProgressCatalogLabelManifest } from '../../../lib/progress-catalog-label-provenance';

// Public catalog fields only. Build metadata is self-reported, not proof that
// this is the current production alias or that external games are appropriate.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = {'Cache-Control':'no-store, max-age=0', 'X-Content-Type-Options':'nosniff'};
export async function GET() {
  try {
    return Response.json(createProgressCatalogLabelManifest(games, deployment), {headers});
  } catch {
    return Response.json({error:'Catalog label manifest unavailable'}, {status:503, headers});
  }
}
