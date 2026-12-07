import { notFound } from 'next/navigation';
import FamilyCatalogDemo from './catalog-demo';
export const dynamic='force-dynamic';
export default function FamilyCatalogDemoPage(){
 if(process.env.NODE_ENV!=='development'||process.env.VERCEL_ENV==='production'||process.env.FAMILY_PROGRESS_DEMO!=='1')notFound();
 return <FamilyCatalogDemo />;
}
