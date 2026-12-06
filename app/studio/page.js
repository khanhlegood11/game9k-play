import StudioHeader from '../components/studio-header';
import StudioClient from '../components/studio-client';
import StudioHero from '../components/studio-hero';
export const metadata = { title: 'Publish your game – Game9K' };
export default function Page() { return <main className="studio-page"><StudioHeader showNotice={false} /><StudioHero /><StudioClient mode="studio" /></main>; }
