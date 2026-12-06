import { VietnameseContentNotice } from './language';
import SiteHeader from './site-header';
export default function StudioHeader({ showNotice = true }) {
  return <><SiteHeader />{showNotice && <VietnameseContentNotice />}</>;
}
