import { pageMetadata } from '../../../seo/next-meta.js';
import '../../../styles/main.css';
import '../../../styles/sections/policies.css';
import PagesHeader from '../../../components/layout/PagesHeader.jsx';
import PoliciesIndex from '../../../components/policies/PoliciesIndex.jsx';
import PoliciesView from '../../../components/policies/PoliciesView.jsx';
import SiteFooter from '../../../components/layout/SiteFooter.jsx';

export const metadata = pageMetadata('policies.html');

// /policies shows Terms & Conditions and moves on to /policies/<key> (old /policies#<key> links land on theirs)
export default function PoliciesPage() {
  return (
    <>
      <PoliciesIndex />
      <PagesHeader />
      <PoliciesView policyKey="terms" />
      <SiteFooter />
    </>
  );
}
