import type { MetadataRoute } from 'next';
export default function sitemap():MetadataRoute.Sitemap{const base=process.env.NEXT_PUBLIC_SITE_URL||'https://your-domain.example';return ['','/faq','/privacy','/terms'].map(path=>({url:base+path,lastModified:new Date(),changeFrequency:'monthly' as const,priority:path===''?1:0.4}));}
