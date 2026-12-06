import Link from 'next/link';
import { LanguageSelector, VietnameseContentNotice } from './language';
export default function StudioHeader() {
  return <><header className="toolbar"><Link className="brand" href="/"><span>▶</span> GAME<span>9K</span></Link><nav className="site-nav" aria-label="Điều hướng"><Link href="/">Trang chủ</Link><Link href="/studio/">Publish your game</Link><Link href="/funding/">Funding for Game Studio</Link><Link href="/admin/review/">Admin</Link><Link href="/account/">Tài khoản</Link></nav><LanguageSelector /></header><VietnameseContentNotice /></>;
}
