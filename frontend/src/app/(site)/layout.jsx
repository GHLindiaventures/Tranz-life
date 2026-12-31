import Fonts from '../../components/layout/Fonts.jsx';
import InlineScript from '../../components/layout/InlineScript.jsx';
import ChatMount from '../../components/chat/ChatMount.jsx';
import '../../styles/main.css';

// One layout for the home page, My Account, the policies and the sitemap, so moving between them with <Link> is
// a client-side page change (no full reload). The home page's scroll/3D runtime stops itself when it is left
// (components/home/HomeBoot.jsx -> site/home-runtime.js stop). The admin panel and the Stories/Products pages keep
// their own layouts: the admin's stylesheet restyles the whole page, and those two pages get their <head> from the backend.

// __tlEntry: the address this tab first opened on (HomeBoot uses it to tell a fresh visit from a return).
// Coming back from another page with a full load (policies, sitemap set tl.quickHome): no logo sketch, no entrance animation.
// The same on the home page once the visitor has watched the intro in this tab session (tl.introSeen): it plays once per visit.
// My Account pages use the cream palette (components/layout/HtmlClass.jsx keeps it right on <Link> moves).
const BOOT = "try{window.__tlEntry=location.pathname;if(/^\\/account(\\/|\\.html|$)/.test(location.pathname))document.documentElement.classList.add('t-cream');var s=sessionStorage,h=/^\\/(index(\\.html)?)?$/.test(location.pathname),q=+s.getItem('tl.quickHome');s.removeItem('tl.quickHome');if((q&&Date.now()-q<15000)||(h&&s.getItem('tl.introSeen')))document.documentElement.classList.add('quick-intro');if(h)s.setItem('tl.introSeen','1')}catch(e){}";
// first paint: the loading screen covers the page until the full stylesheet is ready (no flash of unstyled content)
// :where(...) keeps zero specificity because Next.js places component stylesheets before custom <style> tags in <head>.
const FIRST_PAINT = ':where(html,body){margin:0;background:#b6cba5}:where(.loader){position:fixed;inset:0;z-index:100;background:#b6cba5;display:grid;place-items:center;color:#24502a}:where(.ld-sk){display:none}';

export default function SiteLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <InlineScript html={BOOT} />
        <Fonts />
        <style dangerouslySetInnerHTML={{ __html: FIRST_PAINT }} />
      </head>
      <body>
        {children}
        <ChatMount />
      </body>
    </html>
  );
}
