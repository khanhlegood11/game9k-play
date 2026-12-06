import StudioHeader from '../components/studio-header';
import StudioClient from '../components/studio-client';
export const metadata = { title: 'Tài khoản – Game9K' };
export default function Page() { return <main className="studio-page"><StudioHeader /><section className="studio-hero"><p className="eyebrow">GAME9K · ACCOUNT</p><h1>Tài khoản Game9K</h1><p>Đăng nhập hoặc tạo tài khoản cho người chơi và studio. Admin sử dụng cùng tài khoản, với quyền được cấp riêng.</p></section><StudioClient mode="account" /></main>; }
