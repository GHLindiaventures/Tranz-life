'use client';
import { useCertificationViewer } from './CertificationProvider.jsx';

// Shared regulatory & recognition badges (rendered in both Insider "About" scene 5 and Home footer).
const BADGES = [
  {
    cert: 'fssai',
    aria: 'View FSSAI Registration Certificate',
    src: '/assets/badges/fssai.png',
    alt: 'FSSAI',
    width: 453,
    height: 220
  },
  {
    src: '/assets/badges/make-in-india.png',
    alt: 'Make in India',
    width: 480,
    height: 220
  },
  {
    cert: 'dpiit',
    aria: 'View DPIIT Startup India Recognition Certificate',
    src: '/assets/badges/startup-india.png',
    alt: 'DPIIT Startup India',
    width: 591,
    height: 220
  },
  {
    cert: 'msme',
    aria: 'View MSME Udyam Registration Certificate',
    src: '/assets/badges/msme.png',
    alt: 'MSME, Micro, Small & Medium Enterprises',
    width: 190,
    height: 220
  },
  {
    src: '/assets/badges/gem.png',
    alt: 'GeM, Government e Marketplace',
    width: 640,
    height: 190
  }
];

export default function BadgeList({ className }) {
  const openCertification = useCertificationViewer();

  return (
    <ul className={className} aria-label="Registrations and recognitions">
      {BADGES.map((b) => {
        const img = (
          <img src={b.src} alt={b.alt} width={b.width} height={b.height} loading="lazy" decoding="async" />
        );
        return (
          <li key={b.alt}>
            {b.cert ? (
              <button
                type="button"
                data-cert={b.cert}
                aria-label={b.aria}
                title={b.aria}
                onClick={(event) => openCertification(b.cert, event.currentTarget)}
              >
                {img}
              </button>
            ) : (
              img
            )}
          </li>
        );
      })}
    </ul>
  );
}
