import Fonts from '../../components/layout/Fonts.jsx';
import ChatMount from '../../components/chat/ChatMount.jsx';

// stories, policies and sitemap
export default function PagesLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <Fonts />
      </head>
      <body>
        {children}
        <ChatMount />
      </body>
    </html>
  );
}
