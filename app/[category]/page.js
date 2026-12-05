import { notFound } from 'next/navigation';
import Catalog from '../catalog';
import categories from '../../data/categories.json';
import translations from '../../data/translations.json';

export const dynamicParams = false;

export function generateStaticParams() {
  return categories.map(({ slug }) => ({ category: slug }));
}

export async function generateMetadata({ params }) {
  const { category } = await params;
  const group = categories.find(item => item.slug === category);
  return group ? { title: `${translations.vi[13][group.index]} – Game9K` } : {};
}

export default async function CategoryPage({ params }) {
  const { category } = await params;
  const group = categories.find(item => item.slug === category);
  if (!group) notFound();
  return <Catalog categoryIndex={group.index} />;
}
