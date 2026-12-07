import { notFound } from 'next/navigation';
import FamilyReviewDemo from './review-demo';

// In-memory mock, unavailable in production and not linked from navigation.
export const dynamic = 'force-dynamic';
export default function FamilyReviewDemoPage() {
  if (process.env.NODE_ENV !== 'development' || process.env.VERCEL_ENV === 'production' || process.env.FAMILY_PROGRESS_DEMO !== '1') notFound();
  return <FamilyReviewDemo />;
}
