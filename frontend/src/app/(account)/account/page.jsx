import '../../../styles/account-page.css';
import AccountHeader from '../../../components/account/AccountHeader.jsx';
import AccountShell from '../../../components/account/AccountShell.jsx';
import BagDrawerShell from '../../../components/ui/BagDrawerShell.jsx';
import ChatMount from '../../../components/chat/ChatMount.jsx';

export const metadata = {
  title: 'My Account | TranzLife Biosciences',
  description: 'Your TranzLife account: your orders and their delivery, your profile and your saved addresses.',
  robots: { index: false }
};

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
