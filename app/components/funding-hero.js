'use client';
import { useLanguage } from './language';
import translations from '../../data/funding-translations.json';
export default function FundingHero() {
  const { lang } = useLanguage();
  const t = translations[lang];
  return <section className="studio-hero"><h1>{t[0]}</h1><p>{t[1]}</p></section>;
}
