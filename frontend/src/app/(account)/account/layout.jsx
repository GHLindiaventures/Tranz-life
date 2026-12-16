import Fonts from '../../../components/layout/Fonts.jsx';

export default function AccountLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <Fonts />
        <link rel="icon" type="image/webp" href="/assets/logo-emblem.webp" />
      </head>
      <body className="t-cream">{children}</body>
    </html>
  );
}
