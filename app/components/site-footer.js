import Link from 'next/link';
import { HomeLabel } from './language';
import SiteBrand from './site-brand';

export default function SiteFooter() {
  return <footer className="site-footer">
    <div className="site-footer-inner">
      <SiteBrand />
      <nav className="footer-nav" aria-label="Điều hướng cuối trang">
        <Link href="/"><HomeLabel /></Link>
        <Link href="/about/">About Us</Link>
        <Link href="/whitepaper/">White Paper</Link>
        <Link href="/funding/">Funding for Game Studio</Link>
        <Link href="/studio/">Publish your game</Link>
        <Link href="/admin/review/">Admin</Link>
        <Link href="/account/">Tài khoản</Link>
      </nav>
    </div>
  </footer>;
}
