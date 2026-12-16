import Fonts from '../../../components/layout/Fonts.jsx';

export default function AdminLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <Fonts set="admin" />
        <link rel="icon" type="image/webp" href="/assets/logo-emblem.webp" />
      </head>
      <body>{children}</body>
    </html>
  );
}
