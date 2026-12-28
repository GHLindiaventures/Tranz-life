import { BAND_SVG, BAND_TOP } from '../../features/hero/curve-band-markup.js';

// Hero stage: 3D product mount (#heroProd), orbital facts, animated headline, and sweeping bottom curve band.
export default function HeroSection() {
  return (
    <section className="page stage" id="home" data-theme="cream">
      <div className="st-arc" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="49.2" pathLength={100} />
        </svg>
      </div>
      <div className="st-hill" aria-hidden="true" />
      <div className="st-prod" id="heroProd" />
      <div className="facts" aria-label="TranzLife in numbers">
        <div className="fact" style={{ '--a': '30deg', '--am': '62deg' }}>
          <b>6</b>
          <span>plant-based products</span>
        </div>
        <div className="fact" style={{ '--a': '48deg', '--am': '90deg' }}>
          <b>4</b>
          <span>everyday formats</span>
        </div>
        <div className="fact" style={{ '--a': '66deg', '--am': '118deg' }}>
          <b>6</b>
          <span>stage testing</span>
        </div>
      </div>
      <p className="st-note hand" aria-hidden="true">
        Real herbs,
        <br />
        honest care
        <svg viewBox="0 0 44 40">
          <path d="M6 4c-2 14 6 26 30 30m0 0l-9-7m9 7l-10 4" />
        </svg>
      </p>
      <div className="st-copy">
        <h1 className="st-h" aria-label="Innovating life beyond limits">
          <span className="ln">
            <span className="wl">
              <span className="w">Innovating</span>
            </span>
          </span>
          <span className="ln">
            <span className="wl">
              <span className="w">life</span>
            </span>{' '}
            <span className="wl">
              <span className="w">beyond</span>
            </span>
          </span>
          <span className="ln">
            <span className="wl">
              <span className="w">limits</span>
            </span>
          </span>
        </h1>
        <p className="st-lede">
          Plant-based care in lung booster gummies, a calming inhaler, soothing roll-ons, liver and energy tonics{' '}
          you&apos;ll actually reach for.
        </p>
        <a className="pill st-buy" href="#shop">
          <i aria-hidden="true">↗</i>
          <b>Buy now</b>
        </a>
      </div>
      <div className="stage-space" aria-hidden="true" />
      <div className="curve-band" id="curveBand" style={{ top: BAND_TOP }} dangerouslySetInnerHTML={{ __html: BAND_SVG }} />
    </section>
  );
}
