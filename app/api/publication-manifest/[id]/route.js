import games from '../../../../data/games.json';
import deployment from '../../../../data/deployment-info.json';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export async function GET(request, {params}) {
  const {id} = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return Response.json({error:'Invalid ID'}, {status:400});
  // Catalog information is already public. Never include submission metadata.
  const game = games.find(entry => entry.id === `studio-${id.toLowerCase()}`) || null;
  return Response.json({deployment,game}, {headers:{'Cache-Control':'no-store, max-age=0'}});
}
