import Fonts from '../../components/layout/Fonts.jsx';

// coming back from another page of the site (policies, sitemap set this): no logo sketch, no entrance animation
const QUICK_INTRO = "try{var q=+sessionStorage.getItem('tl.quickHome');sessionStorage.removeItem('tl.quickHome');if(q&&Date.now()-q<15000)document.documentElement.classList.add('quick-intro')}catch(e){}";
// first paint: the loading screen covers the page until the full stylesheet is ready (no flash of unstyled content)
// :where(...) keeps zero specificity because Next.js places component stylesheets before custom <style> tags in <head>.
const FIRST_PAINT = ':where(html,body){margin:0;background:#b6cba5}:where(.loader){position:fixed;inset:0;z-index:100;background:#b6cba5;display:grid;place-items:center;color:#24502a}:where(.ld-sk){display:none}';

// tab icon: declared here so Next.js manages the tag (a hand-written <link> can be dropped when React refreshes <head>)
export const metadata = { icons: { icon: { url: '/favicon.png', type: 'image/png' }, apple: '/apple-touch-icon.png' } };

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
