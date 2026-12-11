// Official TranzLife registration and recognition certificates shown in the in-page certification viewer.
import fssaiCertImg from '../assets/certifications/fssai.webp';
import dpiitCertImg from '../assets/certifications/dpiit-startup-india.webp';
import msmeCertImg from '../assets/certifications/msme-udyam.webp';

export const CERTIFICATIONS = {
  fssai: {
    id: 'fssai',
    no: '01 · FSSAI Registration',
    topTag: 'Food Safety Wing · Tamil Nadu',
    code: '22426542000185',
    headline: 'Food safety',
    headlineLt: 'registered.',
    summary: 'Issued under the Food Safety and Standards Act, 2006 for retailing and wholesaling plant-based nutritional and Ayurveda Aahara formulations.',
    img: fssaiCertImg,
    alt: 'FSSAI Registration Certificate No. 22426542000185 for Tranz Life Bio Sciences Private Limited',
    landscape: false,
    facts: [
      { label: 'Registration No.', value: '22426542000185' },
      { label: 'Registered Entity', value: 'Tranz Life Bio Sciences Pvt. Ltd.' },
      { label: 'Kind of Business', value: 'Retailer, Wholesaler' },
      { label: 'Key Categories', value: 'Ayurveda Aahara (102) & Nutritional Foods' },
      { label: 'Valid Period', value: '18 Jul 2026 – 17 Jul 2027' },
      { label: 'Location', value: 'Egmore, Nungambakkam, Chennai – 600008' }
    ]
  },
  dpiit: {
    id: 'dpiit',
    no: '02 · DPIIT Startup India',
    topTag: 'Govt. of India · Ministry of Commerce',
    code: 'DIPP264296',
    headline: 'Startup India',
    headlineLt: 'recognised.',
    summary: 'Recognised as an official startup by the Department for Promotion of Industry and Internal Trade in Healthcare, Lifesciences and Biotechnology.',
    img: dpiitCertImg,
    alt: 'DPIIT Startup India Certificate of Recognition DIPP264296 for Tranz Life Bio Sciences Private Limited',
    landscape: true,
    facts: [
      { label: 'Certificate No.', value: 'DIPP264296' },
      { label: 'Registered Entity', value: 'Tranz Life Bio Sciences Pvt. Ltd.' },
      { label: 'Industry', value: 'Healthcare & Lifesciences' },
      { label: 'Sector', value: 'Biotechnology' },
      { label: 'Issued & Valid', value: '28 May 2026 – 08 Mar 2036' },
      { label: 'Incorporation Date', value: '09 Mar 2026' }
    ]
  },
  msme: {
    id: 'msme',
    no: '03 · MSME',
    topTag: 'Ministry of MSME · Govt. of India',
    code: 'UDYAM-TN-02-0473149',
    headline: 'MSME',
    headlineLt: 'certified.',
    summary: 'Registered Micro Enterprise under the Ministry of Micro, Small and Medium Enterprises for manufacturing botanical and biochemical preparations.',
    img: msmeCertImg,
    alt: 'MSME Udyam Registration Certificate UDYAM-TN-02-0473149 for Tranz Life Bio Sciences Private Limited',
    landscape: false,
    facts: [
      { label: 'Udyam No.', value: 'UDYAM-TN-02-0473149' },
      { label: 'Enterprise Type', value: 'Micro · Manufacturing' },
      { label: 'NIC Activity Code', value: '21004 · Botanical & Biochemical Prep.' },
      { label: 'Udyam Registration', value: '16 May 2026 (Inc. 09 Mar 2026)' },
      { label: 'District Office', value: 'Chennai, Tamil Nadu' },
      { label: 'Premises', value: 'Egmore, Chennai – 600008' }
    ]
  }
};
