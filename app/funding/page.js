import StudioHeader from '../components/studio-header';
import StudioClient from '../components/studio-client';
import FundingHero from '../components/funding-hero';
export const metadata = { title: 'Funding for Game Studio – Game9K' };
export default function Page() { return <main className="studio-page"><StudioHeader showNotice={false} /><FundingHero /><StudioClient mode="funding" /></main>; }
