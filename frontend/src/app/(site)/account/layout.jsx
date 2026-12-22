import HtmlClass from '../../../components/layout/HtmlClass.jsx';
import { pageMetadata } from '../../../seo/next-meta.js';
import '../../../styles/account/page.css';
import AccountHeader from '../../../components/account/AccountHeader.jsx';
import AccountShell from '../../../components/account/AccountShell.jsx';
import BagDrawerShell from '../../../components/ui/BagDrawerShell.jsx';

export const metadata = pageMetadata('account.html');

// Every /account/* page: header, sidebar and login gate stay; only the page's content changes between routes.
export default function AccountLayout({ children }) {
  return (
    <>
      <HtmlClass name="t-cream" />
      <AccountHeader />
      <AccountShell>{children}</AccountShell>
      <BagDrawerShell />
    </>
  );
}
