'use client';
import Link from 'next/link';
import { useLanguage } from './language';
import SiteBrand from './site-brand';
import translations from '../../data/footer-translations.json';

const routes = ['/', '/about/', '/whitepaper/', '/funding/', '/studio/', '/admin/review/', '/account/'];

export default function SiteFooter() {
  const { lang } = useLanguage();
  const labels = translations[lang];
  return <footer className="site-footer">
    <div className="site-footer-inner">
      <SiteBrand />
      <nav className="footer-nav" aria-label={labels[7]}>
        {routes.map((href, index) => <Link href={href} key={href}>{labels[index]}</Link>)}
      </nav>
    </div>
  </footer>;
}
