import { homeNoscriptHtml, pageMetadata } from '../../seo/next-meta.js';
import JsonLd from '../../components/seo/JsonLd.jsx';
import '../../styles/main.css';
import BagDrawerShell from '../../components/ui/BagDrawerShell.jsx';
import CertificationProvider from '../../components/ui/CertificationProvider.jsx';
import SiteFooter from '../../components/layout/SiteFooter.jsx';
import ContactSection from '../../components/home/ContactSection.jsx';
import HeroSection from '../../components/home/HeroSection.jsx';
import HomeBoot from '../../components/home/HomeBoot.jsx';
import HomeHeader from '../../components/home/HomeHeader.jsx';
import HomeLoader from '../../components/home/HomeLoader.jsx';
import InsiderSection from '../../components/home/InsiderSection.jsx';
import ProductsSection from '../../components/home/ProductsSection.jsx';
import ScienceSection from '../../components/home/ScienceSection.jsx';
import ShopSection from '../../components/home/ShopSection.jsx';

export const metadata = pageMetadata('index.html');
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#b6cba5' };

export default function HomePage() {
  return (
    <CertificationProvider>
      <noscript dangerouslySetInnerHTML={{ __html: homeNoscriptHtml() }} />
      <JsonLd file="index.html" />
      <HomeLoader />
      <HomeHeader />
      <main>
        <HeroSection />
        <InsiderSection />
        <ProductsSection />
        <ScienceSection />
        <ShopSection />
        <ContactSection />
      </main>
      <SiteFooter isHome showBadges copyright="© 2026 TranzLife Biosciences" />
      <BagDrawerShell />
      <HomeBoot />
    </CertificationProvider>
  );
}
