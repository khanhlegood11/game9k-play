'use client';
import { useLanguage } from './language';
import translations from '../../data/studio-translations.json';
export default function StudioHero() {
  const { lang } = useLanguage();
  const t = translations[lang];
  return <section className="studio-hero"><p className="eyebrow">GAME9K · STUDIO</p><h1>{t[0]}</h1><p>{t[1]}</p></section>;
}
