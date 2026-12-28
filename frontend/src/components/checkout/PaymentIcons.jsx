import qrcode from 'qrcode-generator';
import bhimLogo from '../../assets/payment/bhim.svg';
import gpayLogo from '../../assets/payment/gpay.svg';
import paytmLogo from '../../assets/payment/paytm.svg';
import phonepeLogo from '../../assets/payment/phonepe.svg';
import upiLogo from '../../assets/payment/upi.svg';

export const assetUrl = (img) => (typeof img === 'string' ? img : img?.src || '');

export const LOGOS = {
  gpay: assetUrl(gpayLogo),
  phonepe: assetUrl(phonepeLogo),
  paytm: assetUrl(paytmLogo),
  bhim: assetUrl(bhimLogo),
  upi: assetUrl(upiLogo)
};

export const SCAN_WITH = [
  ['gpay', 'Google Pay'],
  ['phonepe', 'PhonePe'],
  ['paytm', 'Paytm'],
  ['bhim', 'BHIM']
];

export const METHOD_NAMES = { upi: 'UPI', card: 'Card', cod: 'Cash on delivery' };

export const TABS = {
  upi: { label: 'UPI', sub: 'Pay by any UPI app' },
  card: { label: 'Debit / Credit Card', sub: 'Visa, Mastercard, RuPay' },
  cod: { label: 'Cash on Delivery', sub: 'Pay when it arrives' }
};

export const BRAND_NAMES = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  rupay: 'RuPay',
  amex: 'Amex',
  maestro: 'Maestro',
  diners: 'Diners Club'
};

export const QR_ICONS = {
  gpay: (
    <svg viewBox="-12 -34 304 304" aria-hidden="true">
      <defs>
        <linearGradient
          id="tl-gp-r"
          gradientUnits="userSpaceOnUse"
          x1="166.32"
          y1="132.13"
          x2="270.06"
          y2="94.37"
          gradientTransform="matrix(1 0 0 -1 0 228.34)"
        >
          <stop offset=".2" stopColor="#D93025" />
          <stop offset=".6" stopColor="#EA4335" />
        </linearGradient>
        <linearGradient
          id="tl-gp-b"
          gradientUnits="userSpaceOnUse"
          x1="8.84"
          y1="119.91"
          x2="124.4"
          y2="77.85"
          gradientTransform="matrix(1 0 0 -1 0 228.34)"
        >
          <stop offset=".2" stopColor="#4285F4" />
          <stop offset=".8" stopColor="#1B74E8" />
        </linearGradient>
      </defs>
      <path
        fill="url(#tl-gp-r)"
        d="M148.8,145.3l69.9-121.1l38.1,22c24.6,14.2,33,45.6,18.8,70.2l-39.4,68.2c-8.9,15.4-28.5,20.6-43.9,11.8l-35.3-20.4C146.3,169.7,142.6,156,148.8,145.3z"
      />
      <path
        fill="#FDBD00"
        d="M141.4,61.2L54.5,211.8l38.1,22c24.6,14.2,56,5.8,70.2-18.8l56.4-97.7c8.9-15.4,3.6-35-11.8-43.9L172,53C161.3,46.8,147.6,50.5,141.4,61.2z"
      />
      <path
        fill="#2DA94F"
        d="M218.7,24.2L191.8,8.6c-30.7-17.7-70-7.2-87.8,23.5l-50,86.6c-8.9,15.4-3.6,35,11.8,43.9l26.9,15.6c15.4,8.9,35,3.6,43.9-11.8L196.3,63l0,0c12.4-21.5,39.8-28.8,61.3-16.4"
      />
      <path
        fill="url(#tl-gp-b)"
        d="M111.8,57.5L82.1,40.4c-13.3-7.6-30.2-3.1-37.8,10.1L8.5,112.1c-17.6,30.3-7.1,69.1,23.3,86.7l22.6,13l27.5,15.8l11.9,6.9C72.7,220.3,66,192,78.9,169.7l9.2-15.9l33.8-58.4C129.6,82,125,65.1,111.8,57.5z"
      />
    </svg>
  ),
  phonepe: (
    <svg viewBox="4 4 61.75 61.75" aria-hidden="true">
      <circle cx="34.873" cy="34.873" r="29.873" fill="#5f259f" />
      <path
        fill="#fff"
        d="m48.431 27.077c0-1.168-1.001-2.17-2.169-2.17h-4.006l-9.179-10.514c-.834-1-2.169-1.335-3.504-1.001l-3.171 1c-.501.167-.668.834-.334 1.168l10.013 9.513H20.895c-.501 0-.835.334-.835.834v1.669c0 1.168 1.002 2.17 2.17 2.17h2.336v8.01c0 6.008 3.171 9.513 8.512 9.513 1.668 0 3.004-.167 4.672-.835v5.341c0 1.502 1.169 2.67 2.671 2.67h2.336c.501 0 1.001-.501 1.001-1.001V29.58h3.839c.501 0 .834-.334.834-.835zM37.75 41.429c-1.001.501-2.336.668-3.337.668-2.671 0-4.006-1.335-4.006-4.339v-8.011h7.343z"
      />
    </svg>
  ),
  paytm: (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="20" fill="#002970" />
      <g transform="translate(3 14.66) scale(2.02)">
        <g transform="matrix(.35278 0 0 -.35278 16.777 1.561)">
          <path
            fill="#00baf2"
            d="M0 0c-.433 1.238-1.613 2.127-2.999 2.127h-.029c-.901 0-1.713-.375-2.291-.977-.579.602-1.391.977-2.291.977h-.029c-.792 0-1.516-.29-2.072-.77v.244c-.019.243-.219.434-.466.434h-2.126c-.26 0-.47-.21-.47-.471V-9.981c0-.261.21-.471.47-.471h2.126c.237 0 .432.177.463.406l-.001 8.288c0 .029.001.056.004.083.034.37.305.674.733.712h.392c.179-.016.33-.079.449-.174.185-.147.288-.373.288-.621l.008-8.247c0-.261.211-.472.47-.472h2.126c.251 0 .455.2.467.449l-.001 8.281c-.001.272.125.518.346.664.109.07.24.117.391.131h.392c.46-.04.738-.389.737-.795l.008-8.236c0-.261.211-.471.47-.471h2.126c.259 0 .47.21.47.471v8.858c0 .317-.068.574-.161.838"
          />
        </g>
        <g transform="matrix(.35278 0 0 -.35278 11.7 .854)">
          <path
            fill="#00baf2"
            d="M0 0h-1.216v1.976c0 .237-.192.429-.429.429a.45.45 0 0 1-.081-.009C-3.074 2.026-2.804.159-5.265 0h-.239c-.036 0-.07-.005-.103-.012h-.002l.002-.001c-.21-.047-.368-.233-.368-.457v-2.126c0-.259.211-.47.471-.47h1.283l-.002-9.015c0-.257.208-.465.465-.465h2.102c.256 0 .464.208.464.465l.001 9.015H0c.259 0 .47.211.47.47v2.126C.47-.211.259 0 0 0"
          />
        </g>
        <g transform="matrix(.35278 0 0 -.35278 9.001 .854)">
          <path
            fill="#fff"
            d="M0 0h-2.126c-.259 0-.469-.211-.469-.47v-4.396c-.005-.272-.225-.49-.498-.49h-.89c-.276 0-.499.222-.499.498l-.008 4.388c0 .259-.211.47-.47.47h-2.126c-.26 0-.47-.211-.47-.47v-4.818c0-1.83 1.305-3.135 3.136-3.135 0 0 1.374 0 1.416-.008.248-.028.441-.236.441-.492 0-.253-.189-.46-.434-.491l-.036-.007-3.109-.011c-.26 0-.47-.211-.47-.47v-2.125c0-.26.21-.47.47-.47h3.476c1.832 0 3.136 1.304 3.136 3.135V-.47C.47-.211.26 0 0 0"
          />
        </g>
        <g transform="matrix(.35278 0 0 -.35278 1.742 2.228)">
          <path
            fill="#fff"
            d="M0 0v-1.312c0-.275-.223-.499-.498-.499l-1.349-.001v2.629h1.349c.275 0 .498-.222.498-.498zM.187 3.896H-4.46c-.255 0-.461-.207-.461-.461V1.352l.001-.012-.001-.029V-8.117c0-.256.192-.465.43-.471h2.166c.259 0 .47.21.47.47l.008 3.231h2.034c1.702 0 2.888 1.181 2.888 2.89v2.999c0 1.709-1.186 2.894-2.888 2.894"
          />
        </g>
        <g transform="matrix(.35278 0 0 -.35278 4.854 3.989)">
          <path
            fill="#fff"
            d="M0 0v-.332l-.008-.078-.02-.069C-.094-.665-.28-.8-.501-.8h-.885c-.276 0-.501.21-.501.468v.401l-.001.015.001 1.067v.334l.001.003c.001.257.224.465.5.465h.885c.277 0 .5-.209.5-.468zm-.338 8.875h-2.95c-.261 0-.472-.198-.472-.441v-.827l.001-.016-.001-.018V6.44c0-.257.224-.467.5-.467h2.809c.222-.035.398-.197.423-.45v-.274c-.025-.241-.199-.417-.411-.437H-1.83c-1.85 0-3.168-1.229-3.168-2.955V-.615c0-1.716 1.133-2.937 2.97-2.937h3.855c.692 0 1.253.524 1.253 1.169v8.067c0 1.956-1.008 3.191-3.418 3.191"
          />
        </g>
      </g>
    </svg>
  ),
  bhim: (
    <svg viewBox="26.45 -0.35 7.0 7.0" aria-hidden="true">
      <path
        d="m0 0 4.466-8.881-9.388-8.88z"
        fill="#008c44"
        transform="matrix(.35277777 0 0 -.35277777 30.587739 .009974)"
      />
      <path
        d="m0 0 4.462-8.881-9.392-8.88z"
        fill="#f47920"
        transform="matrix(.35277777 0 0 -.35277777 29.48358 .009974)"
      />
    </svg>
  )
};

export const ICONS = {
  upi: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="2" y="6" width="20" height="12" rx="2.2" />
      <text
        x="12"
        y="14.7"
        textAnchor="middle"
        fontSize="6.6"
        fontWeight="800"
        fontFamily="system-ui,sans-serif"
        fill="currentColor"
        stroke="none"
      >
        UPI
      </text>
    </svg>
  ),
  card: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="2" y="5" width="20" height="14" rx="2.2" />
      <path d="M2 9.5h20" />
      <path d="M5.5 15h4" />
    </svg>
  ),
  // a banknote: cash on delivery
  cod: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M5.5 9.5v5M18.5 9.5v5" />
    </svg>
  ),
  cardChip: (
    <svg viewBox="0 0 28 20" aria-hidden="true">
      <rect x="1" y="1" width="26" height="18" rx="3" fill="#dfe6f3" stroke="#b7c3d9" />
      <rect x="1" y="5" width="26" height="3.2" fill="#9fb0cf" />
      <rect x="4" y="12" width="9" height="2.2" rx="1" fill="#fff" />
    </svg>
  ),
  help: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6" />
      <circle cx="12" cy="17" r=".6" fill="currentColor" />
    </svg>
  ),
  back: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  ),
  phone: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
      <path d="m10.5 7.5 3 3-3 3" />
    </svg>
  ),
  lock: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  ),
  wait: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  ),
  pin: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 21s-6-5.3-6-10.5a6 6 0 1 1 12 0C18 15.7 12 21 12 21Z" />
      <circle cx="12" cy="10.5" r="2.2" />
    </svg>
  ),
  trash: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4.5 7h15M10 11v6M14 11v6M6.5 7l.8 12.2a1.5 1.5 0 0 0 1.5 1.3h6.4a1.5 1.5 0 0 0 1.5-1.3L17.5 7M9.5 7V4.8c0-.4.3-.8.8-.8h3.4c.5 0 .8.4.8.8V7" />
    </svg>
  )
};

// Draws a QR code as an inline React SVG (a single path, crisp at any size).
export function QrSvg({ text, label = '' }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const q = 4;
  const size = n + q * 2;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
    }
  }
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={d} fill="#111" />
    </svg>
  );
}
