import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Link from 'next/link';
import { LanguageSelector, HomeLabel, VietnameseContentNotice } from '../components/language';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './about.css';

export const metadata = {
  title: 'About Us – Game9K',
  description: 'Game9K – tầm nhìn, mô hình và lộ trình phát triển hệ sinh thái game giáo dục.',
};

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

export default async function AboutPage() {
  const strategy = await readFile(path.join(process.cwd(), 'data/game9k-strategy.md'), 'utf8');
  return <main className="about-page">
    <header className="toolbar about-toolbar">
      <Link className="brand" href="/" aria-label="Game9K"><span>▶</span> GAME<span>9K</span></Link>
      <nav className="site-nav" aria-label="Main navigation"><Link href="/"><HomeLabel /></Link><Link href="/about/" aria-current="page">About Us</Link><Link href="/whitepaper/">White Paper</Link></nav>
      <LanguageSelector />
    </header>
    <VietnameseContentNotice />

    <section className="about-hero pitch-hero">
      <p className="about-kicker"><span /> GAME9K · INVESTOR OVERVIEW</p>
      <h1>Chơi để học.<br /><em>Kiến tạo tương lai.</em></h1>
      <p>Game9K hướng tới một hệ sinh thái game giáo dục, kết nối trải nghiệm chơi, cộng đồng học tập và cơ hội sáng tạo cho các studio.</p>
      <div className="pitch-actions"><a className="pitch-primary" href="#co-hoi">Khám phá cơ hội <span aria-hidden="true">↗</span></a><a className="pitch-secondary" href="#de-an">Đọc đề án <span aria-hidden="true">↓</span></a></div>
      <div className="about-orbit" aria-hidden="true"><span>9K</span></div>
    </section>
    <div className="pitch-disclaimer"><span className="pitch-dot" /> Tài liệu giới thiệu định hướng dự án · Các mô hình và lộ trình dưới đây là đề xuất, chưa phải kết quả đã đạt được.</div>

    <section className="pitch-section" id="co-hoi">
      <div className="pitch-section-head"><div><p className="about-kicker">01 / THE OPPORTUNITY</p><h2>Game có thể là<br /><em>nhiều hơn giải trí.</em></h2></div><p>Nội dung phân mảnh khiến phụ huynh, trường học và người học khó tìm được trải nghiệm vừa hấp dẫn, vừa phù hợp mục tiêu học tập.</p></div>
      <div className="pitch-problems"><article><span>01</span><h3>Khó chọn lọc</h3><p>Danh mục mở đa dạng nhưng chất lượng và mức độ phù hợp không đồng đều.</p></article><article><span>02</span><h3>Thiếu kết nối</h3><p>Trải nghiệm và tiến trình học tập thường bị chia nhỏ giữa các trò chơi.</p></article><article><span>03</span><h3>Rủi ro phát triển</h3><p>Studio cần một cách kiểm chứng sản phẩm và nguồn lực theo từng cột mốc.</p></article></div>
    </section>

    <section className="pitch-section pitch-solution">
      <div className="pitch-section-head"><div><p className="about-kicker">02 / THE SOLUTION</p><h2>Một hệ sinh thái.<br /><em>Ba mảnh ghép.</em></h2></div><p>Đề án kết hợp trải nghiệm web-first với tuyển chọn nội dung, kết nối tiến trình và hỗ trợ phát triển game.</p></div>
      <div className="pitch-products"><article><span className="product-index">01 / PLAY</span><h3>Cổng game giáo dục</h3><p>Định hướng tuyển chọn game theo mục tiêu học tập và triết lý 3K, với trải nghiệm chơi trên trình duyệt.</p><span className="product-status">SẢN PHẨM ĐỊNH HƯỚNG</span></article><article><span className="product-index">02 / CONNECT</span><h3>Loyalty liên game</h3><p>Đề xuất kết nối tiến trình và phần thưởng xuyên suốt các trò chơi để khuyến khích học tập bền vững.</p><span className="product-status">Ý TƯỞNG ĐỀ XUẤT</span></article><article><span className="product-index">03 / BUILD</span><h3>Game9K Launchpad</h3><p>Đề xuất hỗ trợ studio phát triển theo phiên bản, gắn nguồn lực với các cột mốc có thể đánh giá.</p><span className="product-status">Ý TƯỞNG ĐỀ XUẤT</span></article></div>
      <p className="pitch-note">Hiện tại website cung cấp danh mục game nhúng trên trình duyệt. Kiểm duyệt giáo dục, loyalty và Launchpad chưa được xác nhận là đã triển khai.</p>
    </section>

    <section className="pitch-section pitch-model">
      <div className="pitch-section-head"><div><p className="about-kicker">03 / BUSINESS MODEL</p><h2>Xây dựng giá trị<br /><em>cùng đối tác.</em></h2></div><p>Mô hình doanh thu trong đề án là giả thuyết cần được kiểm chứng bằng khách hàng và dữ liệu thực tế.</p></div>
      <div className="model-grid"><article><span>01</span><h3>B2B2C · Trường học</h3><p>Hợp tác với trường học và đối tác giáo dục để đưa game vào trải nghiệm học tập.</p></article><article><span>02</span><h3>B2C · Gia đình</h3><p>Khám phá mô hình freemium và thuê bao cho người học, phụ huynh.</p></article><article><span>03</span><h3>Đối tác · Studio</h3><p>Đề xuất chia sẻ doanh thu minh bạch và dịch vụ Launchpad theo từng phiên bản.</p></article></div>
    </section>

    <section className="about-section" id="tri-ly">
      <div className="about-section-heading"><div><p className="about-kicker">04 / OUR FOUNDATION</p><h2>Sơ đồ triết lý văn hóa GAME9K</h2></div><p>Ba tầng giá trị. Một hành trình từ con người đến tương lai.</p></div>
      <div className="philosophy-stack">
        {pillars.map((p, index) => <div key={p.title} className="pillar-wrap">
          {index > 0 && <div className="stack-arrow" aria-hidden="true">↓</div>}
          <article className={`pillar ${p.tone}`}><div className="pillar-top"><span className="pillar-number">{p.number} / 03</span><h3>{p.title}</h3><span className="pillar-spark" aria-hidden="true">✳</span></div>
            <div className="pillar-values">{p.values.map(value => <span key={value}>{value}</span>)}</div><p>{p.caption}</p>
          </article>
        </div>)}
      </div>
    </section>

    <section className="about-section logic-section">
      <div className="about-section-heading"><div><p className="about-kicker">05 / HOW WE CONNECT</p><h2>Logic kết nối của bộ 9K</h2></div><p>Từ tư duy đến hành động, và từ hành động tạo nên tác động.</p></div>
      <div className="logic-stack">
        {logic.map((item, index) => <div key={item.title} className="logic-wrap">
          {index > 0 && <div className="stack-arrow" aria-hidden="true">↓</div>}
          <article className={`logic-card ${item.tone}`}><p className="logic-label">{item.title}</p><h3>{item.line}</h3><p>{item.caption}</p></article>
        </div>)}
      </div>
    </section>

    <section className="pitch-section pitch-roadmap">
      <div className="pitch-section-head"><div><p className="about-kicker">06 / THE ROAD AHEAD</p><h2>Từ ý tưởng<br /><em>đến tác động.</em></h2></div><p>Lộ trình 24 tháng theo đề án; thời gian, phạm vi và điều kiện triển khai cần được xác thực.</p></div>
      <div className="roadmap-grid"><article><span>01—06 THÁNG</span><h3>Xây nền tảng</h3><p>Chuẩn bị pháp lý, phát triển hệ thống lõi và thử nghiệm danh mục giáo dục ban đầu.</p></article><article><span>07—12 THÁNG</span><h3>Thử nghiệm & kết nối</h3><p>Đề xuất thí điểm với trường học và thử nghiệm mô hình Launchpad theo cột mốc.</p></article><article><span>13—24 THÁNG</span><h3>Mở rộng có trách nhiệm</h3><p>Đánh giá sản phẩm nhiều người chơi, cơ hội quốc tế và các yêu cầu tuân thủ.</p></article></div>
    </section>
    <section className="pitch-section pitch-ask">
      <div><p className="about-kicker">07 / JOIN THE JOURNEY</p><h2>Cùng tạo nên thế hệ<br /><em>trải nghiệm học tập mới.</em></h2><p>Game9K tìm kiếm đối thoại với nhà đầu tư và đối tác giáo dục để cùng kiểm chứng và phát triển tầm nhìn này.</p><p className="pitch-note">Mức huy động, định giá, điều khoản và các chỉ số kinh doanh chưa được công bố.</p></div>
      <a href="https://github.com/khanhlegood2/giochi-playcombo" className="pitch-primary">Tìm hiểu dự án <span aria-hidden="true">↗</span></a>
    </section>

    <section className="about-section strategy-section" id="de-an">
      <p className="about-kicker">08 / THE BIGGER PICTURE</p>
      <div className="strategy-heading"><div><h2>Định hướng hệ sinh thái</h2><p>Tài liệu đề án do Game9K cung cấp, trình bày ý tưởng về cổng game giáo dục, loyalty và Launchpad. Đây là định hướng đề xuất, không phải mô tả các tính năng đã triển khai.</p></div><span className="strategy-icon" aria-hidden="true">↗</span></div>
      <details className="strategy-details"><summary>Đọc toàn bộ đề án <span aria-hidden="true">＋</span></summary><div className="strategy-content"><ReactMarkdown remarkPlugins={[remarkGfm]}>{strategy}</ReactMarkdown></div></details>
    </section>
    <footer className="about-footer"><span>GAME<span>9K</span> <small>· Chơi, học hỏi và kiến tạo.</small></span><Link href="/">← Trở về trang chủ</Link></footer>
  </main>;
}
