import '../../../styles/main.css';
import '../../../styles/sections/policies.css';
import '../../../styles/sections/sitemap.css';
import PagesHeader from '../../../components/layout/PagesHeader.jsx';
import SitemapView from '../../../components/sitemap/SitemapView.jsx';
import SiteFooter from '../../../components/layout/SiteFooter.jsx';

export const metadata = {
  title: 'Sitemap | TranzLife Biosciences',
  description:
    'Every page of the TranzLife Biosciences website in one place: products, stories, company information, help, your account and our policies.',
  openGraph: { title: 'Sitemap | TranzLife Biosciences', type: 'website' }
};

export default function SitemapPage() {
  return (
    <>
      <PagesHeader />
      <SitemapView />
      <SiteFooter />
    </>
  );
}
