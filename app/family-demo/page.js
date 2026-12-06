import { notFound } from 'next/navigation';
import FamilyDemo from './family-demo';

// This is an in-memory prototype, not an account feature. It is deliberately
// inaccessible from all production builds and never touches Supabase.
export const dynamic = 'force-dynamic';
export default function FamilyDemoPage() {
  if (process.env.NODE_ENV !== 'development' || process.env.VERCEL_ENV === 'production' || process.env.FAMILY_PROGRESS_DEMO !== '1') notFound();
  return <FamilyDemo />;
}
