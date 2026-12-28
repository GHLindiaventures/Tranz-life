'use client';
import Link from 'next/link';
import { cleanHref } from '../../utils/routes.js';

// A link whose address comes from data (policy text, footer and sitemap lists, chat replies): pages of this site go
// through next/link; email, phone and other websites stay plain links, as they leave the site, and so do jumps to a
// section of the page already open (#shop on the home page), which the page's own smooth scrolling handles.
export default function SiteLink({ href, children, ...rest }) {
  const to = cleanHref(href);
  // other websites, email and phone; and #section jumps within the page already open
  if (/^(?:[a-z]+:|\/\/|#)/i.test(to)) {
    return (
      <a href={to} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={to} {...rest}>
      {children}
    </Link>
  );
}
