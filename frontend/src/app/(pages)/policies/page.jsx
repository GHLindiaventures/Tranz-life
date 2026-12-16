import '../../../styles/main.css';
import '../../../styles/sections/policies.css';
import PagesHeader from '../../../components/layout/PagesHeader.jsx';
import PoliciesView from '../../../components/policies/PoliciesView.jsx';
import SiteFooter from '../../../components/layout/SiteFooter.jsx';

export const metadata = {
  title: 'Policies | TranzLife Biosciences',
  description:
    'TranzLife Biosciences policies: terms and conditions, shipping and delivery, cancellation and refunds, product and health disclaimer, and contact and grievance redressal.',
  openGraph: { title: 'Policies | TranzLife Biosciences', type: 'website' }
};

export default function PoliciesPage() {
  return (
    <>
      <PagesHeader />
      <PoliciesView />
      <SiteFooter />
    </>
  );
}
