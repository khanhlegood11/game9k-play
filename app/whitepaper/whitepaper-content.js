'use client';
import Link from 'next/link';
import { VietnameseContentNotice, useLanguage } from '../components/language';
import SiteHeader from '../components/site-header';
import translations from '../../data/whitepaper-intro-translations.json';
import aboutIntro from '../../data/about-intro-translations.json';
import aboutRoadmap from '../../data/about-roadmap-translations.json';

const contents = [
  ['tong-quan', '01', 'Tổng quan'], ['van-de', '02', 'Vấn đề & cơ hội'],
  ['he-sinh-thai', '03', 'Hệ sinh thái'], ['kien-truc', '04', 'Kiến trúc đề xuất'],
  ['van-hanh', '05', 'Tuyển chọn & vận hành'], ['kinh-doanh', '06', 'Mô hình kinh doanh'],
  ['lo-trinh', '07', 'Lộ trình'], ['rui-ro', '08', 'Rủi ro & tuân thủ'],
  ['tai-lieu', '09', 'Nguồn & tài liệu gốc'],
];

export default function WhitepaperContent() {
  const { lang } = useLanguage();
  const w = translations[lang];
  const intro = aboutIntro[lang];
  const roadmap = aboutRoadmap[lang];
  return <main className="whitepaper-page">
    <SiteHeader />
    <VietnameseContentNotice />
    <section className="wp-hero">
      <p className="about-kicker"><span /> GAME9K / {w[0]}</p>
      <h1>{intro[1]}<br /><em>{intro[2]}</em></h1>
      <p>{w[1]}</p>
      <div className="wp-meta"><span><b>{w[2]}</b> {w[3]}</span><span><b>{w[4]}</b> 1.0</span><span><b>{w[5]}</b> {w[6]}</span></div>
      <div className="wp-hero-mark" aria-hidden="true">9K</div>
    </section>
    <div className="wp-notice"><strong>{w[7]}</strong><p>{w[8]}</p></div>
    <div className="wp-layout">
      <aside className="wp-sidebar" aria-label={w[9]}><p>{w[10]}</p><nav>{contents.map(([id, number], index) => <a key={id} href={`#${id}`}><span>{number}</span>{w[11 + index]}</a>)}</nav><Link className="wp-about-link" href="/about/">{w[20]}</Link></aside>
      <article className="wp-content">
        <section id="tong-quan"><p className="wp-eyebrow">01 / {w[21]}</p><h2>{w[22]}</h2><p>{w[23]}</p><div className="wp-callout"><b>{w[24]}</b><p>{w[25]}</p></div></section>
        <section id="van-de"><p className="wp-eyebrow">02 / THE CHALLENGE</p><h2>Vấn đề & cơ hội</h2><p>Nội dung game phân tán và không đồng đều khiến người học, gia đình và nhà trường khó lựa chọn trải nghiệm phù hợp. Ở phía nhà sáng tạo, việc kiểm chứng giá trị giáo dục và huy động nguồn lực cho từng giai đoạn phát triển cũng là những thách thức đáng quan tâm.</p><div className="wp-three"><div><b>01</b><h3>Chất lượng</h3><p>Cần tiêu chí tuyển chọn rõ ràng cho nội dung và trải nghiệm.</p></div><div><b>02</b><h3>Gắn kết</h3><p>Cần kết nối trải nghiệm mà không tạo áp lực học tập không cần thiết.</p></div><div><b>03</b><h3>Phát triển</h3><p>Cần cơ chế hỗ trợ studio minh bạch theo từng cột mốc.</p></div></div></section>
        <section id="he-sinh-thai"><p className="wp-eyebrow">03 / THE ECOSYSTEM</p><h2>Ba mảnh ghép của Game9K</h2><div className="wp-list"><div><span>01</span><div><h3>Cổng game giáo dục</h3><p>Đề xuất tuyển chọn game web theo mục tiêu học tập, chất lượng trải nghiệm và triết lý 3K.</p></div></div><div><span>02</span><div><h3>Loyalty liên game</h3><p>Đề xuất kết nối tiến trình và phần thưởng giữa các trò chơi, ưu tiên động lực học tập bền vững.</p></div></div><div><span>03</span><div><h3>Game9K Launchpad</h3><p>Đề xuất hỗ trợ studio phát triển từng phiên bản, gắn việc nghiệm thu và nguồn lực với các mốc cụ thể.</p></div></div></div></section>
        <section id="kien-truc"><p className="wp-eyebrow">04 / PRODUCT ARCHITECTURE</p><h2>Kiến trúc đề xuất</h2><p>Đề án định hướng web-first, với các thành phần độc lập kết nối người chơi, trò chơi và dữ liệu học tập. Những thành phần dưới đây cần được thiết kế, kiểm thử và đánh giá trước khi triển khai.</p><div className="wp-architecture"><div><b>01</b><strong>Web & game</strong><span>Trải nghiệm HTML5 trên trình duyệt</span></div><div><b>02</b><strong>Định danh</strong><span>Đăng nhập và quản lý quyền truy cập</span></div><div><b>03</b><strong>Dữ liệu học tập</strong><span>Đề xuất xAPI / LRS cho tiến trình</span></div><div><b>04</b><strong>Loyalty & Launchpad</strong><span>Hệ thống nghiệp vụ được tách biệt</span></div></div></section>
        <section id="van-hanh"><p className="wp-eyebrow">05 / QUALITY & CULTURE</p><h2>Tuyển chọn theo triết lý 3K</h2><p>Khung 3K là nền tảng văn hóa và là hướng đề xuất cho việc thẩm định: phát triển cá nhân, trách nhiệm tập thể và giá trị dài hạn của hệ sinh thái.</p><div className="wp-pillars"><div><strong>K1 · KNOW</strong><span>Knowledge · Kreativity · Kuriosity</span></div><div><strong>K2 · KINSHIP</strong><span>Kindness · Keep Promises · Kaizen</span></div><div><strong>K3 · KREATE</strong><span>Kinetic · Katalyst · Kingdom</span></div></div><p>Quy trình được đề xuất gồm đánh giá thiết kế, kiểm tra kỹ thuật, thẩm định sư phạm và thử nghiệm với người dùng. Đây không phải tuyên bố rằng danh mục hiện tại đã qua các bước này.</p><Link href="/about/#tri-ly" className="wp-text-link">Tìm hiểu triết lý 3K ↗</Link></section>
        <section id="kinh-doanh"><p className="wp-eyebrow">06 / BUSINESS MODEL</p><h2>Mô hình kinh doanh đề xuất</h2><p>Đề án xem xét ba hướng: hợp tác B2B2C với trường học và đối tác giáo dục; trải nghiệm freemium hoặc thuê bao B2C; và dịch vụ dành cho studio. Các giả định về giá, chi phí, chia sẻ doanh thu và tăng trưởng cần được kiểm chứng bằng nghiên cứu và dữ liệu vận hành.</p><div className="wp-callout"><b>Minh bạch về số liệu</b><p>Các con số mô phỏng trong đề án gốc không phải doanh thu, hiệu quả hay cam kết của Game9K. Tài liệu chưa công bố mức huy động, định giá hoặc điều khoản đầu tư.</p></div></section>
        <section id="lo-trinh"><p className="wp-eyebrow">07 / ROADMAP</p><h2>Lộ trình tham khảo</h2><p>Phác thảo 24 tháng trong đề án nhằm định hướng ưu tiên; mốc thời gian và phạm vi có thể thay đổi theo nguồn lực, kết quả thử nghiệm và yêu cầu pháp lý.</p><div className="wp-timeline"><div><span>THÁNG 01–06</span><h3>Xây nền tảng</h3><p>Chuẩn bị pháp lý, thiết kế hệ thống lõi và thử nghiệm danh mục giáo dục.</p></div><div><span>THÁNG 07–12</span><h3>Thử nghiệm & kết nối</h3><p>Đánh giá mô hình thí điểm với trường học và đề xuất Launchpad theo phiên bản.</p></div><div><span>THÁNG 13–24</span><h3>Mở rộng có trách nhiệm</h3><p>Đánh giá cơ hội hợp tác, mở rộng sản phẩm và tuân thủ tại các thị trường phù hợp.</p></div></div></section>
        <section id="rui-ro"><p className="wp-eyebrow">08 / RISKS & RESPONSIBILITY</p><h2>Rủi ro, an toàn & tuân thủ</h2><p>Thực hiện tầm nhìn phụ thuộc vào kiểm định nội dung, quyền sử dụng game, chất lượng tích hợp bên thứ ba, bảo vệ dữ liệu và an toàn trẻ em. Các sản phẩm và cơ chế huy động được đề xuất cần được chuyên gia độc lập thẩm định về pháp lý và bảo mật trước khi triển khai.</p><p>Danh mục nhúng có thể thay đổi theo nhà cung cấp; việc một game xuất hiện trên website không đồng nghĩa nội dung hoặc quảng cáo của game đã được Game9K kiểm duyệt.</p></section>
        <section id="tai-lieu"><p className="wp-eyebrow">09 / REFERENCES</p><h2>Nguồn & tài liệu gốc</h2><p>Bản tóm tắt này dựa trên đề án do người dùng cung cấp. Đề án có chứa nguồn trích dẫn, số liệu và nhận định pháp lý chưa được xác minh trong trang này; một số tham chiếu có thể thiếu hoặc không còn khả dụng. Các thông tin này cần được kiểm tra độc lập trước khi sử dụng.</p></section>
      </article>
    </div>
    <footer className="about-footer"><span>GAME<span>9K</span> <small>· {w[26]}</small></span><Link href="/">← {roadmap[22]}</Link></footer>
  </main>;
}
