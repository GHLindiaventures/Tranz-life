import '../../../styles/admin-page.css';
import AdminShell from '../../../components/admin/AdminShell.jsx';

export const metadata = { title: 'TranzLife Admin', robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminShell />;
}
