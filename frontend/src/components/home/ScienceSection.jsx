'use client';
import { useState } from 'react';
import { HerbSelector, HerbVitrine } from './HerbPicker.jsx';
import HerbShow from './HerbShow.jsx';
import LabBoard from './LabBoard.jsx';

// Process 3D pipeline (#process), Ingredients/Botanical Science (#science), and R&D Pipeline (#lab).
export default function ScienceSection() {
  const [selectedHerb, setSelectedHerb] = useState(0);

  return (
    <>
      <section className="page process" id="process" data-theme="cream">
        <div className="pin" id="pin">
          <h2 className="sr">From the roots of nature to the infinity of science</h2>
          <div id="slides" />
          <div className="wipe-ring" id="wipeRing" />
          <canvas id="reactCanvas" aria-hidden="true" />
          <div className="mol-tag" id="molTag" />
        </div>
      </section>

      <section className="page sci-bg" id="science" data-theme="cream">
        <div className="band">
          <div className="wrap sci">
            <div>
              <div className="sci-eyebrow-row">
                <p className="eyebrow reveal">The science inside</p>
                <span className="sci-lab-tag">PHYTOTHERAPY ARCHIVE</span>
              </div>
              <h2 className="h2 rv-words">
                Rooted. Tested. <span className="lt">Trusted.</span>
              </h2>
              <p className="sub reveal" style={{ marginTop: 18 }}>
                <span className="sci-sub-large">
                  Eight signature botanicals across our TranzLife formulations—from respiratory essential oils to
                  standardized liver and wellness actives. Pick one to see it up close.
                </span>
                <span className="sci-sub-small">
                  Eight herbs go into our products. Pick one to see what it gives you, and where we use it.
                </span>
              </p>
              <HerbSelector selected={selectedHerb} onSelect={setSelectedHerb} />
              <HerbShow selected={selectedHerb} onSelect={setSelectedHerb} />
              <div className="sci-standards reveal" aria-label="Phytotherapy quality standards">
                <div className="sci-standard-item">
                  <b>100%</b>
                  <small>Plant-based actives</small>
                </div>
                <div className="sci-standard-div" aria-hidden="true" />
                <div className="sci-standard-item">
                  <b>8</b>
                  <small>Standardized herbs</small>
                </div>
                <div className="sci-standard-div" aria-hidden="true" />
                <div className="sci-standard-item">
                  <b>0%</b>
                  <small>Synthetics or fillers</small>
                </div>
              </div>
            </div>
            <div className="sci-art reveal">
              <div className="sci-vitrine-frame">
                <HerbVitrine selected={selectedHerb} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="page" id="lab" data-theme="cream">
        <div className="band">
          <div className="wrap">
            <div className="lab-head">
              <div>
                <p className="eyebrow reveal">R&amp;D pipeline</p>
                <h2 className="h2 rv-words">
                  What&apos;s growing <span className="lt">in the lab.</span>
                </h2>
              </div>
              <p className="sub reveal">
                <span className="b-long">
                  Every TranzLife product moves through the same four gates. Here is where our next formulations stand
                  today.
                </span>
                <span className="b-short">Our next products, and how far each has come. Tap a group to see what&apos;s inside.</span>
              </p>
            </div>
            <LabBoard />
            <p className="lab-note">
              <span className="b-long">Timelines are targets and may shift with testing results.</span>
              <span className="b-short">Years are targets and may shift with testing results.</span>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
