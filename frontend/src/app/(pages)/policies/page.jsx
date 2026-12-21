import { pageMetadata } from '../../../seo/next-meta.js';
import JsonLd from '../../../components/seo/JsonLd.jsx';
import '../../../styles/main.css';
import '../../../styles/sections/policies.css';
import PagesHeader from '../../../components/layout/PagesHeader.jsx';
import PoliciesView from '../../../components/policies/PoliciesView.jsx';
import SiteFooter from '../../../components/layout/SiteFooter.jsx';

export const metadata = pageMetadata('policies.html');

export default function PoliciesPage() {
  return (
    <>
      <JsonLd file="policies.html" />
      <PagesHeader />
      <PoliciesView />
      <SiteFooter />
    </>
  );
}
