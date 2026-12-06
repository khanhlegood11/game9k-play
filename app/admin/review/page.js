import StudioHeader from '../../components/studio-header';
import StudioClient from '../../components/studio-client';
export const metadata = { title: 'Admin review – Game9K' };
export default function Page() { return <main className="studio-page"><StudioHeader /><section className="studio-hero"><p className="eyebrow">GAME9K · ADMIN</p><h1>Kiểm duyệt game</h1><p>Kiểm tra quyền phân phối, nội dung, ảnh và khả năng nhúng trước khi chấp nhận.</p></section><StudioClient mode="admin" /></main>; }
