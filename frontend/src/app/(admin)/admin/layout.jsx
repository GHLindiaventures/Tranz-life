import Fonts from '../../../components/layout/Fonts.jsx';

export default function AdminLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <Fonts set="admin" />
      </head>
      <body>{children}</body>
    </html>
  );
}
