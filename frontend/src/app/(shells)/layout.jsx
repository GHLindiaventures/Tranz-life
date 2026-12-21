import Fonts from '../../components/layout/Fonts.jsx';
import ChatMount from '../../components/chat/ChatMount.jsx';

// The Stories and Products pages. The backend sends them with their own title, description, icons, social cards and
// structured data (modules/seo puts those in <head>), so these pages carry none of their own: a tag React put there
// and the backend took out would not match when the page starts up. postbuild.mjs copies them to out/_shell/.
export default function ShellLayout({ children }) {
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
