import Fonts from '../../components/layout/Fonts.jsx';

// no logo sketch and no entrance animation when coming back from another page of the site (policies, sitemap set
// tl.quickHome), or when the visitor has already watched the intro in this browser tab session (tl.introSeen): the
// full intro plays once per visit, every later home page load is instant
const QUICK_INTRO = "try{var s=sessionStorage,q=+s.getItem('tl.quickHome');s.removeItem('tl.quickHome');if((q&&Date.now()-q<15000)||s.getItem('tl.introSeen'))document.documentElement.classList.add('quick-intro');s.setItem('tl.introSeen','1')}catch(e){}";
// first paint: the loading screen covers the page until the full stylesheet is ready (no flash of unstyled content)
// :where(...) keeps zero specificity because Next.js places component stylesheets before custom <style> tags in <head>.
const FIRST_PAINT = ':where(html,body){margin:0;background:#b6cba5}:where(.loader){position:fixed;inset:0;z-index:100;background:#b6cba5;display:grid;place-items:center;color:#24502a}:where(.ld-sk){display:none}';

export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#b6cba5' };

export default function HomeLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: QUICK_INTRO }} />
        <Fonts set="home" />
        <style dangerouslySetInnerHTML={{ __html: FIRST_PAINT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
