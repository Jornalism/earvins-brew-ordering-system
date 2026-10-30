import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {localPreviewAllowed,previewManifest} from '@/lib/local-menu-preview';
import {LocalMenuPreview} from '@/components/local-menu-preview';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const metadata={title:'Local test menu | Earvin’s Brew',robots:{index:false,follow:false}};
export default async function Page(){
  if(!localPreviewAllowed(await headers()))notFound();
  const m=await previewManifest();
  // Strip filesystem paths and review-only source evidence before serialization.
  return <LocalMenuPreview categories={m.categories.map(c=>c.name)} products={m.products.map(p=>({id:p.id,name:p.name,category:p.category,primaryImage:p.primaryImage,identityReview:p.identityReview,images:p.images.map(i=>({reviewId:i.reviewId}))}))}/>;
}
