import games from '../../../data/games.json';
import deployment from '../../../data/deployment-info.json';
import { createProgressCatalogManifest } from '../../../lib/progress-catalog-manifest';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = {'Cache-Control':'no-store, max-age=0', 'X-Content-Type-Options':'nosniff'};
export async function GET() {
  try {
    return Response.json(createProgressCatalogManifest(games, deployment), {headers});
  } catch {
    // Missing build provenance and invalid catalogs must never look like an
    // empty valid snapshot (which might deactivate every registered game).
    return Response.json({error:'Catalog manifest unavailable'}, {status:503, headers});
  }
}
