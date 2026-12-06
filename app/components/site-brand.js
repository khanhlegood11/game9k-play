import Link from 'next/link';

export default function SiteBrand() {
  return <Link className="brand" href="/" aria-label="Game9K – Trang chủ"><span aria-hidden="true">▶</span><span>GAME<b>9K</b></span></Link>;
}
