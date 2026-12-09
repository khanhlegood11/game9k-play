import {notFound} from 'next/navigation';
import InviteDemo from './invite-demo';
// Fictional in-memory demonstration; unavailable in production and unlinked.
export const dynamic='force-dynamic';
export default function InviteDemoPage(){
 if(process.env.NODE_ENV!=='development'||process.env.VERCEL_ENV==='production'||process.env.FAMILY_PROGRESS_DEMO!=='1')notFound();
 return <InviteDemo />;
}
