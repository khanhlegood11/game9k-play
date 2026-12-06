import StudioHeader from '../../components/studio-header';
import StudioClient from '../../components/studio-client';
import AdminHero from '../../components/admin-hero';
export const metadata = { title: 'Admin review – Game9K' };
export default function Page() { return <main className="studio-page"><StudioHeader showNotice={false} /><AdminHero /><StudioClient mode="admin" /></main>; }
