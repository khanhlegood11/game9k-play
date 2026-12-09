'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from './language';
import SiteBrand from './site-brand';
import translations from '../../data/footer-translations.json';

const routes = ['/', '/about/', '/whitepaper/', '/studios/', '/funding/', '/studio/', '/admin/review/', '/account/'];
// Labels 0-6 belong to the original destinations, 7 names the directory and 8
// labels the navigation landmark; keep those indexes stable.
const labelIndexes = { '/': 0, '/about/': 1, '/whitepaper/': 2, '/studios/': 7, '/funding/': 3, '/studio/': 4, '/admin/review/': 5, '/account/': 6 };

export default function SiteFooter() {
  const { lang } = useLanguage();
  const pathname = usePathname();
  const normalize = path => path === '/' ? path : path?.replace(/\/+$/, '');
  const labels = translations[lang];
  return <footer className="site-footer">
    <div className="site-footer-inner">
      <SiteBrand />
      <nav className="footer-nav" aria-label={labels[8]}>
        <p className="footer-nav-label">{labels[7]}</p>
        {/* Labels follow the route order; the navigation label is last. */}
        <div className="footer-links">{routes.map((href, index) => <Link href={href} key={href} aria-current={normalize(pathname) === normalize(href) ? 'page' : undefined}>{labels[labelIndexes[href]]}</Link>)}</div>
      </nav>
    </div>
  </footer>;
}
