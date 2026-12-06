'use client';
import Link from 'next/link';
import backToContentsTranslations from '../../data/back-to-contents-translations.json';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../components/language';
import SiteHeader from '../components/site-header';
import translations from '../../data/whitepaper-intro-translations.json';
import ecosystemTranslations from '../../data/whitepaper-ecosystem-translations.json';
import architectureTranslations from '../../data/whitepaper-architecture-translations.json';
import finalTranslations from '../../data/whitepaper-final-translations.json';
import foundationTranslations from '../../data/about-foundation-translations.json';
import aboutIntro from '../../data/about-intro-translations.json';
import aboutRoadmap from '../../data/about-roadmap-translations.json';

const contents = [
  ['tong-quan', '01', 'Tổng quan'], ['van-de', '02', 'Vấn đề & cơ hội'],
  ['he-sinh-thai', '03', 'Hệ sinh thái'], ['kien-truc', '04', 'Kiến trúc đề xuất'],
  ['van-hanh', '05', 'Tuyển chọn & vận hành'], ['kinh-doanh', '06', 'Mô hình kinh doanh'],
  ['lo-trinh', '07', 'Lộ trình'], ['rui-ro', '08', 'Rủi ro & tuân thủ'],
  ['tai-lieu', '09', 'Nguồn & tài liệu gốc'],
];

function BackToContents({ label, contentsRef }) {
  return <a className="wp-back-to-contents" href="#wp-contents" onClick={() => { if (contentsRef.current) contentsRef.current.open = true; }}><span aria-hidden="true">↑</span> {label}</a>;
}

export default function WhitepaperContent() {
  const { lang } = useLanguage();
  const [activeSection, setActiveSection] = useState(null);
  const contentsRef = useRef(null);
  useEffect(() => {
    const details = contentsRef.current;
    if (!details) return;
    const smallScreen = window.matchMedia('(max-width: 600px)');
    const setLayout = () => { details.open = !smallScreen.matches; };
    setLayout();
    smallScreen.addEventListener('change', setLayout);
    return () => smallScreen.removeEventListener('change', setLayout);
  }, []);
  useEffect(() => {
    const sections = contents.map(([id]) => document.getElementById(id)).filter(Boolean);
    let frame;
    const update = () => {
      frame = undefined;
      const readingLine = Math.min(window.innerHeight * 0.3, 240);
      let current = null;
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= readingLine) current = section.id;
      }
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2 && current) {
        current = sections[sections.length - 1]?.id || current;
      }
      setActiveSection(current);
    };
    const schedule = () => { if (frame === undefined) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, []);
  const w = translations[lang];
  const e = ecosystemTranslations[lang];
  const a = architectureTranslations[lang];
  const end = finalTranslations[lang];
  const f = foundationTranslations[lang];
  const intro = aboutIntro[lang];
  const roadmap = aboutRoadmap[lang];
  return <main className="whitepaper-page">
    <SiteHeader />
    <section className="wp-hero">
      <p className="about-kicker"><span /> GAME9K</p>
      <h1>{w[0]}</h1>
      <p className="wp-thesis">{intro[1]} {intro[2]}</p>
      <p>{w[1]}</p>
      <div className="wp-meta"><span><b>{w[2]}</b> {w[3]}</span><span><b>{w[4]}</b> 1.0</span><span><b>{w[5]}</b> {w[6]}</span></div>
    </section>
    <div className="wp-notice"><strong>{w[7]}</strong><p>{w[8]}</p></div>
    <div className="wp-layout">
      <aside className="wp-sidebar" id="wp-contents" aria-label={w[9]}><details ref={contentsRef} open><summary><span>{w[10]}</span><span className="wp-contents-current">{activeSection && w[11 + contents.findIndex(([id]) => id === activeSection)]}</span><span className="wp-contents-chevron" aria-hidden="true">⌄</span></summary><nav>{contents.map(([id, number], index) => <a key={id} href={`#${id}`} aria-current={activeSection === id ? 'location' : undefined}><span>{number}</span>{w[11 + index]}</a>)}</nav><Link className="wp-about-link" href="/about/">{w[20]}</Link></details></aside>
      <article className="wp-content">
        <section id="tong-quan"><p className="wp-eyebrow">01 / {w[21]}</p><h2>{w[22]}</h2><p>{w[23]}</p><div className="wp-callout"><b>{w[24]}</b><p>{w[25]}</p></div><BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} /></section>
        <section id="van-de"><p className="wp-eyebrow">02 / {e[0]}</p><h2>{e[1]}</h2><p>{e[2]}</p><div className="wp-three"><div><b>01</b><h3>{e[3]}</h3><p>{e[4]}</p></div><div><b>02</b><h3>{e[5]}</h3><p>{e[6]}</p></div><div><b>03</b><h3>{e[7]}</h3><p>{e[8]}</p></div></div><BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} /></section>
        <section id="he-sinh-thai"><p className="wp-eyebrow">03 / {e[9]}</p><h2>{e[10]}</h2><div className="wp-list"><div><span>01</span><div><h3>{e[11]}</h3><p>{e[12]}</p></div></div><div><span>02</span><div><h3>{e[13]}</h3><p>{e[14]}</p></div></div><div><span>03</span><div><h3>Game9K Launchpad</h3><p>{e[15]}</p></div></div></div><BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} /></section>
        <section id="kien-truc"><p className="wp-eyebrow">04 / {a[0]}</p><h2>{a[1]}</h2><p>{a[2]}</p><div className="wp-architecture"><div><b>01</b><strong>{a[3]}</strong><span>{a[4]}</span></div><div><b>02</b><strong>{a[5]}</strong><span>{a[6]}</span></div><div><b>03</b><strong>{a[7]}</strong><span>{a[8]}</span></div><div><b>04</b><strong>Loyalty & Launchpad</strong><span>{a[9]}</span></div></div><BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} /></section>
        <section id="van-hanh"><p className="wp-eyebrow">05 / {a[10]}</p><h2>{a[11]}</h2><p>{a[12]}</p><div className="wp-pillars"><div><strong>K1 · KNOW</strong><span>Knowledge · Kreativity · Kuriosity<br />{f[3]} · {f[4]} · {f[5]}</span></div><div><strong>K2 · KINSHIP</strong><span>Kindness · Keep Promises · Kaizen<br />{f[6]} · {f[7]} · {f[8]}</span></div><div><strong>K3 · KREATE</strong><span>Kinetic · Katalyst · Kingdom<br />{f[9]} · {f[10]} · {f[11]}</span></div></div><p>{a[13]}</p><Link href="/about/#tri-ly" className="wp-text-link">{a[14]}</Link><BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} /></section>
        <section id="kinh-doanh"><p className="wp-eyebrow">06 / {end[0]}</p><h2>{end[1]}</h2><p>{end[2]}</p><div className="wp-callout"><b>{end[3]}</b><p>{end[4]}</p></div><BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} /></section>
        <section id="lo-trinh"><p className="wp-eyebrow">07 / {end[5]}</p><h2>{end[6]}</h2><p>{end[7]}</p><div className="wp-timeline"><div><span>{roadmap[4]}</span><h3>{roadmap[5]}</h3><p>{end[8]}</p></div><div><span>{roadmap[7]}</span><h3>{roadmap[8]}</h3><p>{end[9]}</p></div><div><span>{roadmap[10]}</span><h3>{roadmap[11]}</h3><p>{end[10]}</p></div></div><BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} /></section>
        <section id="rui-ro"><p className="wp-eyebrow">08 / {end[11]}</p><h2>{end[12]}</h2><p>{end[13]}</p><p>{end[14]}</p><BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} /></section>
        <section id="tai-lieu"><p className="wp-eyebrow">09 / {end[15]}</p><h2>{end[16]}</h2><p>{end[17]}</p><BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} /></section>
      </article>
    </div>
    <div className="about-footer"><p>{w[26]}</p><Link href="/"><span aria-hidden="true">←</span> {roadmap[22]}</Link></div>
  </main>;
}
