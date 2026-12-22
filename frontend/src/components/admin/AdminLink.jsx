'use client';
import Link from 'next/link';
import { adminPath } from '../../features/admin/routes.js';

// A link to a page of the admin panel, given as its '#/…' key ('#/orders/TL-1234', '#/returns?status=all'):
// a next/link to the route (/admin/order?ref=TL-1234, /admin/returns?status=all).
export default function AdminLink({ href, children, ...rest }) {
  return (
    <Link href={adminPath(href)} {...rest}>
      {children}
    </Link>
  );
}
