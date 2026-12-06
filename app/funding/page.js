import StudioHeader from '../components/studio-header';
import StudioClient from '../components/studio-client';
export const metadata = { title: 'Funding for Game Studio – Game9K' };
export default function Page() { return <main className="studio-page"><StudioHeader /><section className="studio-hero"><p className="eyebrow">GAME9K · STUDIO FUNDING</p><h1>Funding for Game Studio</h1><p>Khám phá các đợt giới thiệu dự án theo từng phiên bản game và đăng ký quan tâm để kết nối với studio.</p></section><StudioClient mode="funding" /></main>; }
