import StudioHeader from '../components/studio-header';
import StudioDirectory from '../components/studio-directory';
import StudioDirectoryHero from '../components/studio-directory-hero';
export const metadata = { title: 'Danh sách studio – Game9K' };
export default function Page() { return <main className="studio-page"><StudioHeader showNotice={false} /><StudioDirectoryHero /><StudioDirectory /></main>; }
