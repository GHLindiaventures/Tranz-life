import { notFound } from 'next/navigation';
import { pageMetadata } from '../../../../seo/next-meta.js';
import JsonLd from '../../../../components/seo/JsonLd.jsx';
import '../../../../styles/main.css';
import '../../../../styles/sections/policies.css';
import PagesHeader from '../../../../components/layout/PagesHeader.jsx';
import PoliciesView from '../../../../components/policies/PoliciesView.jsx';
import SiteFooter from '../../../../components/layout/SiteFooter.jsx';
import { POLICIES } from '../../../../data/policies.js';
import { ROUTES } from '../../../../utils/routes.js';

// /policies/terms, /policies/shipping, /policies/refunds, /policies/disclaimer, /policies/grievance, /policies/privacy
export const dynamicParams = false;
export const generateStaticParams = () => POLICIES.map((p) => ({ policy: p.key }));

const policyOf = (key) => POLICIES.find((p) => p.key === key);

export async function generateMetadata({ params }) {
  const doc = policyOf((await params).policy);
  if (!doc) return {};
  return pageMetadata('policies.html', {
    title: `${doc.title} | TranzLife Biosciences`,
    path: ROUTES.policy(doc.key)
  });
}

export default async function PolicyPage({ params }) {
  const doc = policyOf((await params).policy);
  if (!doc) notFound();
  return (
    <>
      <JsonLd file="policies.html" />
      <PagesHeader />
      <PoliciesView policyKey={doc.key} />
      <SiteFooter />
    </>
  );
}
