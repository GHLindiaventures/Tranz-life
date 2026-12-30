import BadgeList from '../ui/BadgeList.jsx';
import { CUTS, SHOTS } from '../../features/products/product-images.js';

const ABOUT_SCENES = ['Who we are', 'Our vision', 'What we stand for', 'How we work', 'Recognised by', 'Join us'];

// Brand story showcase section (#insider) + 6-scene horizontal About modal dialog (#about).
export default function InsiderSection() {
  return (
    <>
      <section className="page insider" id="insider" data-theme="cream">
        <div className="band">
          <div className="wrap">
            <h2 className="in-h rv-words">
              You deserve the best. <span className="lt">You deserve TranzLife.</span>
            </h2>
            <div className="in-grid">
              <div className="in-cards" aria-hidden="true">
                <div className="in-card">
                  <div data-shot="reviva" data-cut="">
                    <img src={CUTS.reviva} alt="TranzLife Reviva Roll-On" loading="lazy" decoding="async" />
                  </div>
                </div>
                <div className="in-card">
                  <div data-shot="gummies">
                    <img src={SHOTS.gummies} alt="TranzLife Lung Booster Gummies" loading="lazy" decoding="async" />
                  </div>
                </div>
                <div className="in-card">
                  <div data-shot="liver" data-cut="">
                    <img src={CUTS.liver} alt="TranzLife Liver Booster" loading="lazy" decoding="async" />
                  </div>
                </div>
              </div>
              <div className="in-copy">
                <p className="in-tag reveal">Our story</p>
                <p className="in-lead reveal">
                  Meet TranzLife, where the roots of nature meet the science of everyday wellness.
                </p>
                <p className="in-body reveal">
                  We turn herbs trusted for generations into six plant-based products you&apos;ll actually use:
                  gummies, a nasal inhaler, roll-ons, a liver tonic and an energy booster. Every batch passes six
                  stages of checks before it reaches you. See who we are, what we promise and who recognises our work.
                </p>
                <div className="in-row reveal">
                  <button
                    className="pill"
                    type="button"
                    id="aboutOpen"
                    aria-haspopup="dialog"
                    aria-controls="about"
                  >
                    <i aria-hidden="true">↗</i>
                    <b>Know more</b>
                  </button>
                  <span>Our story in six short scenes</span>
                </div>
              </div>
            </div>
            <div className="in-why" aria-hidden="true">
              <p className="hand">
                Why people
                <br />
                love it
                <svg viewBox="0 0 40 70">
                  <path className="draw" d="M24 4C8 22 6 44 20 64m0 0l-8-9m8 9l6-10" />
                </svg>
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="ab" id="about" role="dialog" aria-modal="true" aria-labelledby="abTitle" hidden>
        <div className="ab-bg" aria-hidden="true" />
        <header className="ab-top">
          <p className="ab-eye">
            <span id="abTitle">About TranzLife</span>
            <span className="ab-count" aria-hidden="true">
              <b id="abNow">01</b> / <span id="abAll">06</span>
            </span>
          </p>
          <div className="ab-bar" aria-hidden="true">
            <i id="abBar" />
          </div>
          <button className="ab-x" type="button" data-ab-close="">
            Close <i aria-hidden="true">×</i>
          </button>
        </header>
        <div className="ab-view" id="abView" tabIndex={-1} data-lenis-prevent="">
          <ol className="ab-track" id="abTrack">
            <li className="ab-scene ab-c1">
              <span className="ab-big" aria-hidden="true">01</span>
              <span className="ab-ring" aria-hidden="true" />
              <p className="ab-no">01 · Who we are</p>
              <h3 className="ab-h">
                Innovating life <span className="lt">beyond limits.</span>
              </h3>
              <p className="ab-p">
                TranzLife Biosciences makes plant-based wellness for everyday life. We take herbs people have trusted
                for generations and turn them into simple formats you will actually use: gummies, a nasal inhaler,
                roll-ons, a liver tonic and an energy booster.
              </p>
              <p className="ab-hint hand" aria-hidden="true">
                Scroll to explore →
              </p>
            </li>
            <li className="ab-scene ab-c2">
              <span className="ab-big" aria-hidden="true">02</span>
              <span className="ab-ring" aria-hidden="true" />
              <p className="ab-no">02 · Our vision</p>
              <h3 className="ab-h">
                Feeling well every day should be <span className="lt">simple and natural.</span>
              </h3>
              <p className="ab-p">
                We picture a world where looking after yourself does not need a cabinet full of harsh chemicals or a
                complicated routine. Small, honest, plant-based habits, kept up every day, that add up to a better
                life.
              </p>
            </li>
            <li className="ab-scene ab-c3">
              <span className="ab-big" aria-hidden="true">03</span>
              <span className="ab-ring" aria-hidden="true" />
              <p className="ab-no">03 · What we stand for</p>
              <h3 className="ab-h">
                Three promises in <span className="lt">every pack.</span>
              </h3>
              <ul className="ab-list">
                <li>
                  <b>Plant-based inside</b>
                  <span>Real herbs and botanical extracts are at the heart of every formula.</span>
                </li>
                <li>
                  <b>Honest labels</b>
                  <span>We say clearly what is in each product and what it is for, with no exaggerated claims.</span>
                </li>
                <li>
                  <b>Sustainably packed</b>
                  <span>
                    Our packs are designed to use less and waste less, so caring for yourself also means caring for the
                    planet.
                  </span>
                </li>
              </ul>
            </li>
            <li className="ab-scene ab-c4" data-tone="dark">
              <span className="ab-big" aria-hidden="true">04</span>
              <span className="ab-ring" aria-hidden="true" />
              <p className="ab-no">04 · How we work</p>
              <h3 className="ab-h">
                Made with care, <span className="lt">tested at every step.</span>
              </h3>
              <div className="ab-stats">
                <p>
                  <b>6</b>
                  <span>plant-based products</span>
                </p>
                <p>
                  <b>4</b>
                  <span>everyday formats</span>
                </p>
                <p>
                  <b>6</b>
                  <span>stage testing</span>
                </p>
              </div>
              <p className="ab-p">
                From choosing the herbs to the finished pack, every batch goes through six stages of checks before it
                reaches you.
              </p>
            </li>
            <li className="ab-scene ab-c5">
              <span className="ab-big" aria-hidden="true">05</span>
              <span className="ab-ring" aria-hidden="true" />
              <p className="ab-no">05 · Recognised by</p>
              <h3 className="ab-h">
                Registered and <span className="lt">recognised.</span>
              </h3>
              <BadgeList className="ab-badges" />
            </li>
            <li className="ab-scene ab-c6">
              <span className="ab-big" aria-hidden="true">06</span>
              <span className="ab-ring" aria-hidden="true" />
              <p className="ab-no">06 · Join us</p>
              <h3 className="ab-h">
                Feel a little better, <span className="lt">every single day.</span>
              </h3>
              <p className="ab-p">Find the TranzLife product that fits your day.</p>
              <div className="ab-cta">
                <a className="pill light" href="#shop" data-ab-close="">
                  <i aria-hidden="true">↗</i>
                  <b>Shop now</b>
                </a>
                <button className="ab-again" type="button" data-ab-go="0">
                  Back to start
                </button>
              </div>
            </li>
          </ol>
        </div>
        <nav className="ab-nav" aria-label="About scenes">
          <button className="ab-arrow" type="button" data-ab-step="-1" aria-label="Previous">
            ←
          </button>
          <div className="ab-dots" id="abDots">
            {ABOUT_SCENES.map((scene, index) => (
              <button
                type="button"
                data-ab-go={index}
                aria-label={`${index + 1}: ${scene}`}
                key={scene}
              />
            ))}
          </div>
          <button className="ab-arrow" type="button" data-ab-step="1" aria-label="Next">
            →
          </button>
        </nav>
      </div>
    </>
  );
}
