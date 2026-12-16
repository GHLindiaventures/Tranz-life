import { EMBLEM_SKETCH, EMBLEM_VIEWBOX, WORD_SKETCH, WORD_VIEWBOX } from '../../data/loader-sketch.js';

const toPathsHtml = (list) =>
  list
    .map(
      (item) =>
        `<path pathLength="1"${item.g ? ' class="g"' : ''} style="--t:${item.t};--d:${item.d}" d="${item.p}"/>`
    )
    .join('');

const EMBLEM_PATHS_HTML = toPathsHtml(EMBLEM_SKETCH);
const WORD_PATHS_HTML = toPathsHtml(WORD_SKETCH);

// First-paint botanical sketch loader overlay (#loader).
export default function HomeLoader() {
  return (
    <div className="loader" id="loader" aria-hidden="true">
      <div className="loader-in">
        <div className="ld-mark">
          <svg
            className="ld-sk"
            viewBox={EMBLEM_VIEWBOX}
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: EMBLEM_PATHS_HTML }}
          />
          <span className="logo-em ld-real" aria-hidden="true" />
        </div>
        <div className="ld-word">
          <svg
            className="ld-sk"
            viewBox={WORD_VIEWBOX}
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: WORD_PATHS_HTML }}
          />
          <span className="logo-word ld-real" aria-hidden="true" />
        </div>
        <p className="loader-tag">Innovating life beyond limits</p>
        <div className="loader-bar">
          <i id="loadBar" />
        </div>
      </div>
      <div className="loader-pct" id="loadPct">
        GROWING 0%
      </div>
    </div>
  );
}
