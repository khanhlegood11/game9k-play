'use client';
import Link from 'next/link';
import { useRef } from 'react';
import backToContentsTranslations from '../../data/back-to-contents-translations.json';
import { useLanguage } from '../components/language';
import SiteHeader from '../components/site-header';
import translations from '../../data/about-intro-translations.json';
import solutionTranslations from '../../data/about-solution-translations.json';
import foundationTranslations from '../../data/about-foundation-translations.json';
import roadmapTranslations from '../../data/about-roadmap-translations.json';
import whitepaperTranslations from '../../data/whitepaper-intro-translations.json';

const pillars = [
  { number: '01', title: 'K1 · KNOW', values: ['KNOWLEDGE', 'KREATIVITY', 'KURIOSITY'], caption: 'INDIVIDUAL · Con người', tone: 'know' },
  { number: '02', title: 'K2 · KINSHIP', values: ['KINDNESS', 'KEEP PROMISES', 'KAIZEN'], caption: 'TEAM · Tập thể', tone: 'kinship' },
  { number: '03', title: 'K3 · KREATE', values: ['KINETIC', 'KATALYST', 'KINGDOM'], caption: 'FUTURE · Tương lai', tone: 'kreate' },
];
const logic = [
  { title: 'MINDSET', line: 'KNOW → CREATE → DISCOVER', caption: 'Học hỏi → Sáng tạo → Khám phá', tone: 'know' },
  { title: 'ACTION', line: 'COMMIT → ACT → IMPROVE', caption: 'Cam kết → Hành động → Cải tiến', tone: 'kinship' },
  { title: 'IMPACT', line: 'CARE → CONNECT → BUILD', caption: 'Tử tế → Gắn kết → Kiến tạo', tone: 'kreate' },
];

function BackToContents({ label, contentsRef }) {
  return <a className="about-back-to-contents" href="#about-contents" onClick={() => { if (contentsRef.current) contentsRef.current.open = true; }}><span aria-hidden="true">↑</span> {label}</a>;
}

export default function AboutContent() {
  const { lang } = useLanguage();
  const contentsRef = useRef(null);
  const t = translations[lang];
  const sol = solutionTranslations[lang];
  const f = foundationTranslations[lang];
  const r = roadmapTranslations[lang];
  const sections = [
    ['co-hoi', t[7]], ['giai-phap', sol[0]], ['mo-hinh', sol[15]],
    ['tri-ly', f[0]], ['ket-noi', f[15]], ['lo-trinh', r[0]],
    ['dong-hanh', r[13]], ['de-an', r[18]],
  ];
  return <main className="about-page">
    <SiteHeader />

    <section className="about-hero pitch-hero">
      <p className="about-kicker"><span /> GAME9K · {t[0]}</p>
      <h1>{t[1]}<br /><em>{t[2]}</em></h1>
      <div className="pitch-hero-details"><p>{t[3]}</p>
      <div className="pitch-actions"><a className="pitch-primary" href="#co-hoi">{t[4]} <span aria-hidden="true">↗</span></a><a className="pitch-secondary" href="#de-an">{t[5]} <span aria-hidden="true">↓</span></a></div></div>
    </section>
    <div className="pitch-disclaimer"><span className="pitch-dot" /> {t[6]}</div>
    <details ref={contentsRef} className="about-contents" id="about-contents">
      <summary>{whitepaperTranslations[lang][9]}<span aria-hidden="true">+</span></summary>
      <nav aria-label={whitepaperTranslations[lang][9]}><ol>{sections.map(([id, label], index) => <li key={id}><a href={`#${id}`}><span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>{label}</a></li>)}</ol></nav>
    </details>

    <section className="pitch-section" id="co-hoi">
      <div className="pitch-section-head"><div><p className="about-kicker">01 / {t[7]}</p><h2>{t[8]}<br /><em>{t[9]}</em></h2></div><p>{t[10]}</p></div>
      <div className="pitch-problems"><article><span>01</span><h3>{t[11]}</h3><p>{t[12]}</p></article><article><span>02</span><h3>{t[13]}</h3><p>{t[14]}</p></article><article><span>03</span><h3>{t[15]}</h3><p>{t[16]}</p></article></div>
      <BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} />
    </section>

    <section className="pitch-section pitch-solution" id="giai-phap">
      <div className="pitch-section-head"><div><p className="about-kicker">02 / {sol[0]}</p><h2>{sol[1]}<br /><em>{sol[2]}</em></h2></div><p>{sol[3]}</p></div>
      <div className="pitch-products"><article><span className="product-index">01 / {sol[4]}</span><h3>{sol[5]}</h3><p>{sol[6]}</p><span className="product-status">{sol[7]}</span></article><article><span className="product-index">02 / {sol[8]}</span><h3>{sol[9]}</h3><p>{sol[10]}</p><span className="product-status">{sol[11]}</span></article><article><span className="product-index">03 / {sol[12]}</span><h3>Game9K Launchpad</h3><p>{sol[13]}</p><span className="product-status">{sol[11]}</span></article></div>
      <p className="pitch-note">{sol[14]}</p>
      <BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} />
    </section>

    <section className="pitch-section pitch-model" id="mo-hinh">
      <div className="pitch-section-head"><div><p className="about-kicker">03 / {sol[15]}</p><h2>{sol[16]}<br /><em>{sol[17]}</em></h2></div><p>{sol[18]}</p></div>
      <div className="model-grid"><article><span>01</span><h3>{sol[19]}</h3><p>{sol[20]}</p></article><article><span>02</span><h3>{sol[21]}</h3><p>{sol[22]}</p></article><article><span>03</span><h3>{sol[23]}</h3><p>{sol[24]}</p></article></div>
      <BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} />
    </section>

    <section className="about-section" id="tri-ly">
      <div className="about-section-heading"><div><p className="about-kicker">04 / {f[0]}</p><h2>{f[1]}</h2></div><p>{f[2]}</p></div>
      <div className="philosophy-stack">
        {pillars.map((p, index) => <div key={p.title} className="pillar-wrap">
          {index > 0 && <div className="stack-arrow" aria-hidden="true">↓</div>}
          <article className={`pillar ${p.tone}`}><div className="pillar-top"><span className="pillar-number">{p.number} / 03</span><h3>{p.title}</h3><span className="pillar-spark" aria-hidden="true">✳</span></div>
            <div className="pillar-values">{p.values.map((value, valueIndex) => <span key={value}>{value}<br /><small>{f[3 + index * 3 + valueIndex]}</small></span>)}</div><p>{f[12 + index]}</p>
          </article>
        </div>)}
      </div>
      <BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} />
    </section>

    <section className="about-section logic-section" id="ket-noi">
      <div className="about-section-heading"><div><p className="about-kicker">05 / {f[15]}</p><h2>{f[16]}</h2></div><p>{f[17]}</p></div>
      <div className="logic-stack">
        {logic.map((item, index) => <div key={item.title} className="logic-wrap">
          {index > 0 && <div className="stack-arrow" aria-hidden="true">↓</div>}
          <article className={`logic-card ${item.tone}`}><p className="logic-label">{item.title} · {f[18 + index * 2]}</p><h3>{item.line}</h3><p>{f[19 + index * 2]}</p></article>
        </div>)}
      </div>
      <BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} />
    </section>

    <section className="pitch-section pitch-roadmap" id="lo-trinh">
      <div className="pitch-section-head"><div><p className="about-kicker">06 / {r[0]}</p><h2>{r[1]}<br /><em>{r[2]}</em></h2></div><p>{r[3]}</p></div>
      <div className="roadmap-grid"><article><span>{r[4]}</span><h3>{r[5]}</h3><p>{r[6]}</p></article><article><span>{r[7]}</span><h3>{r[8]}</h3><p>{r[9]}</p></article><article><span>{r[10]}</span><h3>{r[11]}</h3><p>{r[12]}</p></article></div>
      <BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} />
    </section>
    <section className="pitch-section pitch-ask" id="dong-hanh">
      <div><p className="about-kicker">07 / {r[13]}</p><h2>{r[14]}<br /><em>{r[15]}</em></h2><p>{r[16]}</p><p className="pitch-note">{r[17]}</p></div>
      <BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} />
    </section>

    <section className="about-section strategy-section" id="de-an">
      <p className="about-kicker">08 / {r[18]}</p>
      <div className="strategy-heading"><div><h2>{r[19]}</h2><p>{r[20]}</p></div><span className="strategy-icon" aria-hidden="true">↗</span></div>
      <BackToContents label={backToContentsTranslations[lang]} contentsRef={contentsRef} />
    </section>
    <div className="about-footer"><p>{r[21]}</p><Link href="/"><span aria-hidden="true">←</span> {r[22]}</Link></div>
  </main>;
}
