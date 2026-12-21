import { pageMetadata } from '../../../seo/next-meta.js';
import '../../../styles/admin-page.css';
import AdminShell from '../../../components/admin/AdminShell.jsx';

export const metadata = pageMetadata('admin.html');

export default function AdminPage() {
  return <AdminShell />;
}
