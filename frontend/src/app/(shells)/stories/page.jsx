import '../../../styles/main.css';
import '../../../styles/sections/stories.css';
import BagDrawerShell from '../../../components/ui/BagDrawerShell.jsx';
import PagesHeader from '../../../components/layout/PagesHeader.jsx';
import InlineScript from '../../../components/layout/InlineScript.jsx';
import SiteFooter from '../../../components/layout/SiteFooter.jsx';
import ShellMain from '../../../components/seo/ShellMain.jsx';

// links from before stories had their own addresses: stories.html#<story> -> /stories/<story>,
// #cat-<category> -> /stories?category=<category>
const OLD_LINKS = "(function(){var h=decodeURIComponent(location.hash.slice(1));if(!h)return;var c=/^cat-(.+)$/.exec(h);if(location.pathname.replace(/\\/+$/,'')!=='/stories'&&!/\\.html$/.test(location.pathname))return;location.replace(c?'/stories?category='+encodeURIComponent(c[1]):'/stories/'+encodeURIComponent(h))})()";

// /stories, /stories?category=<category> and /stories/<story> (the backend fills in the page: modules/seo)
export default function StoriesPage() {
  return (
    <>
      <InlineScript html={OLD_LINKS} />
      <PagesHeader active="stories" showBag />
      <ShellMain id="stories" />
      <SiteFooter copyright="© 2026 TranzLife Biosciences" />
      <BagDrawerShell />
    </>
  );
}
