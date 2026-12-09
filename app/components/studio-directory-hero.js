'use client';
import { useLanguage } from './language';
import translations from '../../data/studio-directory-translations.json';
export default function StudioDirectoryHero() {
  const { lang } = useLanguage();
  const t = translations[lang];
  return <section className="studio-hero"><h1>{t[0]}</h1><p>{t[1]}</p></section>;
}
