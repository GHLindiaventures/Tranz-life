import { pageMetadata } from '../../../seo/next-meta.js';
import '../../../styles/account-page.css';
import AccountHeader from '../../../components/account/AccountHeader.jsx';
import AccountShell from '../../../components/account/AccountShell.jsx';
import BagDrawerShell from '../../../components/ui/BagDrawerShell.jsx';
import ChatMount from '../../../components/chat/ChatMount.jsx';

export const metadata = pageMetadata('account.html');

export default function AccountPage() {
  return (
    <>
      <AccountHeader />
      <AccountShell />
      <BagDrawerShell />
      <ChatMount />
    </>
  );
}
