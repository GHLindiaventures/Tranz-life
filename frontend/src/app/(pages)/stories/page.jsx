import '../../../styles/main.css';
import '../../../styles/sections/stories.css';
import BagDrawerShell from '../../../components/ui/BagDrawerShell.jsx';
import PagesHeader from '../../../components/layout/PagesHeader.jsx';
import SiteFooter from '../../../components/layout/SiteFooter.jsx';
import StoriesView from '../../../components/stories/StoriesView.jsx';

export const metadata = {
  title: 'Stories | TranzLife Biosciences',
  description:
    'Stories from TranzLife: plain-spoken guides on quitting smoking, lung recovery, immunity, liver health and period comfort.',
  openGraph: {
    title: 'Stories | TranzLife Biosciences',
    description: 'Plain-spoken wellness guides from TranzLife: lungs, immunity, liver and period comfort.',
    type: 'website'
  }
};

export default function StoriesPage() {
  return (
    <>
      <PagesHeader active="stories" showBag />
      <StoriesView />
      <SiteFooter copyright="© 2026 TranzLife Biosciences" />
      <BagDrawerShell />
    </>
  );
}
