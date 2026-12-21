import '../../../styles/main.css';
import '../../../styles/sections/stories.css';
import '../../../styles/sections/product-page.css';
import BagDrawerShell from '../../../components/ui/BagDrawerShell.jsx';
import PagesHeader from '../../../components/layout/PagesHeader.jsx';
import SiteFooter from '../../../components/layout/SiteFooter.jsx';
import ShellMain from '../../../components/seo/ShellMain.jsx';

// /products and /products/<product> (the backend fills in the page from the live catalogue: modules/seo)
export default function ProductsPage() {
  return (
    <>
      <PagesHeader showBag />
      <ShellMain id="product" />
      <SiteFooter copyright="© 2026 TranzLife Biosciences" />
      <BagDrawerShell />
    </>
  );
}
