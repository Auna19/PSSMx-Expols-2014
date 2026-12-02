import PublicNav from '@/components/public/PublicNav';
import PublicFooter from '@/components/public/PublicFooter';
import GallerySection from '@/components/public/GallerySection';
import BackButton from '@/components/ui/BackButton';
import { getPublicSiteData } from '@/lib/site-data';

export const dynamic = 'force-dynamic';

export default async function PublicGalleryPage() {
  const { content, gallery } = await getPublicSiteData();

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      <PublicNav active="gallery" />

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-6">
          <BackButton href="/" label="Back to Home" />
        </div>
        <div className="mb-10 text-center">
          <span className="text-xs font-bold uppercase tracking-wider text-gold-600">
            Police Secondary School, Minna • 2014 Set
          </span>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-navy-900 sm:text-4xl">
            Memories &amp; Photo Archive
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600">
            Relive our parade grounds, classrooms, passing out celebrations, and alumni reunions.
            Click any photograph to view full screen.
          </p>
        </div>

        <GallerySection items={gallery} />
      </main>

      <PublicFooter content={content} />
    </div>
  );
}
