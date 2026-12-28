import { pageMetadata } from '../../../seo/next-meta.js';
import '../../../styles/main.css';
import '../../../styles/sections/policies.css';
import '../../../styles/sections/info.css';

import SectionPage from '../../../components/info/SectionPage.jsx';

export const metadata = pageMetadata('science.html');

export default function Page() {
  return <SectionPage which="science" />;
}
