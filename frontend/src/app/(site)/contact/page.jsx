import { pageMetadata } from '../../../seo/next-meta.js';
import '../../../styles/main.css';
import '../../../styles/sections/policies.css';
import '../../../styles/sections/info.css';
import '../../../styles/sections/contact.css';
import SectionPage from '../../../components/info/SectionPage.jsx';

export const metadata = pageMetadata('contact.html');

export default function Page() {
  return <SectionPage which="contact" />;
}
