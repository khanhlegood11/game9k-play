import SiteBrand from './site-brand';
import { LanguageSelector } from './language';

export default function SiteHeader() {
  return <header className="toolbar language-toolbar"><SiteBrand /><LanguageSelector /></header>;
}
