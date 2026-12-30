import { pageMetadata } from '../../../seo/next-meta.js';
import '../../../styles/main.css';
import '../../../styles/sections/policies.css';
import '../../../styles/sections/sitemap.css';
import PagesHeader from '../../../components/layout/PagesHeader.jsx';
import SitemapView from '../../../components/sitemap/SitemapView.jsx';
import SiteFooter from '../../../components/layout/SiteFooter.jsx';

export const metadata = pageMetadata('sitemap.html');

export default function SitemapPage() {
  return (
    <>
      <PagesHeader />
      <SitemapView />
      <SiteFooter />
    </>
  );
}
