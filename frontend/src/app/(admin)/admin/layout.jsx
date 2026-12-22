import { Suspense } from 'react';
import Fonts from '../../../components/layout/Fonts.jsx';
import { pageMetadata } from '../../../seo/next-meta.js';
import '../../../styles/admin-page.css';
import AdminShell from '../../../components/admin/AdminShell.jsx';

export const metadata = pageMetadata('admin.html');

// The admin panel. Every /admin/* page shares this layout: the sign-in, the menu and the top bar stay put and only
// the section changes (AdminShell reads which one from the route). Each section's folder here is its address.
export default function AdminLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <Fonts set="admin" />
      </head>
      <body>
        {/* AdminShell reads the query (/admin/order?ref=…), which is only known in the browser */}
        <Suspense fallback={null}>
          <AdminShell />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
