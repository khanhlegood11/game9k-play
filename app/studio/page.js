import StudioHeader from '../components/studio-header';
import StudioClient from '../components/studio-client';
export const metadata = { title: 'Publish your game – Game9K' };
export default function Page() { return <main className="studio-page"><StudioHeader /><section className="studio-hero"><p className="eyebrow">GAME9K · STUDIO</p><h1>Publish your game</h1><p>Gửi trò chơi HTML5 của studio đến Game9K. Mỗi hồ sơ được admin kiểm tra trước khi xuất bản.</p></section><StudioClient mode="studio" /></main>; }
