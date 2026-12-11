// In-page certification showcase overlay ("Know more"-style single-screen view with key extracted facts & certificate image).
import { gsap, hasGsap } from '../../lib/gsap.js';
import { state } from '../../app/state.js';
import { CERTIFICATIONS } from '../../data/certifications.js';
import { $ } from '../../utils/dom.js';
import { reduce } from '../../utils/media.js';

function initCertViewer() {
  const modal = document.createElement('div');
  modal.className = 'cv';
  modal.id = 'certModal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'cvHeadline');
  modal.hidden = true;
  modal.innerHTML = `
    <div class="cv-bg" aria-hidden="true"></div>
    <div class="cv-ring" aria-hidden="true"></div>
    <header class="cv-top">
      <p class="cv-eye"><span id="cvTag">Official Registration</span><span class="cv-code"><b id="cvCode"></b></span></p>
      <div class="cv-bar" aria-hidden="true"><i></i></div>
      <button class="ab-x cv-x" type="button" data-cv-close>Close <i aria-hidden="true">×</i></button>
    </header>
    <div class="cv-view" id="cvView" data-lenis-prevent>
      <div class="cv-grid">
        <div class="cv-info">
          <p class="ab-no" id="cvNo"></p>
          <h2 class="ab-h cv-h" id="cvHeadline"></h2>
          <p class="ab-p cv-p" id="cvSummary"></p>
          <ul class="ab-list cv-facts" id="cvFacts"></ul>
        </div>
        <div class="cv-doc">
          <button type="button" class="cv-frame" id="cvFrame" aria-label="Zoom certificate image">
            <img id="cvImg" alt="" loading="eager" decoding="async">
            <span class="cv-zoom-tip" id="cvZoomTip">Click to zoom</span>
          </button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(modal);

  const tagEl = $('#cvTag', modal);
  const codeEl = $('#cvCode', modal);
  const noEl = $('#cvNo', modal);
  const headlineEl = $('#cvHeadline', modal);
  const summaryEl = $('#cvSummary', modal);
  const factsEl = $('#cvFacts', modal);
  const frameEl = $('#cvFrame', modal);
  const imgEl = $('#cvImg', modal);
  const zoomTipEl = $('#cvZoomTip', modal);
  const closeBtn = $('[data-cv-close]', modal);
  const viewEl = $('#cvView', modal);

  let lastFocus = null;
  let activeTrigger = null;
  let isOpen = false;

  const clipOf = el => {
    const r = el ? el.getBoundingClientRect() : null;
    const vw = innerWidth, vh = innerHeight;
    if (r && r.width > 0 && r.bottom > 0 && r.top < vh) {
      return `inset(${r.top.toFixed(0)}px ${(vw - r.right).toFixed(0)}px ${(vh - r.bottom).toFixed(0)}px ${r.left.toFixed(0)}px round 24px)`;
    }
    return 'inset(8% 8% 8% 8% round 30px)';
  };

  const setZoomed = zoomed => {
    modal.classList.toggle('is-zoomed', zoomed);
    zoomTipEl.textContent = zoomed ? 'Click to fit screen' : 'Click to zoom';
    viewEl.scrollTop = 0;
  };

  const renderCert = cert => {
    tagEl.textContent = cert.topTag;
    codeEl.textContent = cert.code;
    noEl.textContent = cert.no;
    headlineEl.innerHTML = `${cert.headline} <span class="lt">${cert.headlineLt}</span>`;
    summaryEl.textContent = cert.summary;
    factsEl.innerHTML = cert.facts.map(f => `<li><b>${f.value}</b><span>${f.label}</span></li>`).join('');
    imgEl.src = cert.img;
    imgEl.alt = cert.alt;
    frameEl.classList.toggle('is-landscape', Boolean(cert.landscape));
    setZoomed(false);
    viewEl.scrollTop = 0;
  };

  const open = (key, triggerEl) => {
    const cert = CERTIFICATIONS[key];
    if (!cert) return;
    if (hasGsap) gsap.killTweensOf(modal);
    isOpen = true;
    lastFocus = document.activeElement;
    activeTrigger = triggerEl || null;
    renderCert(cert);

    modal.hidden = false;
    document.documentElement.classList.add('cv-lock');
    if (state.lenis) state.lenis.stop();

    if (hasGsap && !reduce) {
      gsap.fromTo(
        modal,
        { clipPath: clipOf(activeTrigger) },
        { clipPath: 'inset(0px 0px 0px 0px round 0px)', duration: .72, ease: 'power3.inOut', clearProps: 'clipPath' }
      );
      gsap.fromTo(
        ['.cv-top', '.cv-info > *', '.cv-frame'].map(s => modal.querySelectorAll(s)).flatMap(n => [...n]),
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: .46, delay: .22, stagger: .035, ease: 'power2.out', clearProps: 'transform,opacity' }
      );
    }
    closeBtn.focus({ preventScroll: true });
  };

  const close = () => {
    if (!isOpen) return;
    isOpen = false;
    const finish = () => {
      modal.hidden = true;
      modal.style.clipPath = '';
      setZoomed(false);
      document.documentElement.classList.remove('cv-lock');
      if (state.lenis && !document.documentElement.classList.contains('ab-lock')) state.lenis.start();
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    };

    if (hasGsap && !reduce) {
      gsap.to(modal, { clipPath: clipOf(activeTrigger), duration: .55, ease: 'power3.inOut', onComplete: finish });
    } else {
      finish();
    }
  };

  frameEl.addEventListener('click', () => setZoomed(!modal.classList.contains('is-zoomed')));

  document.addEventListener('click', e => {
    const badge = e.target.closest('[data-cert]');
    if (badge) {
      e.preventDefault();
      open(badge.dataset.cert, badge);
      return;
    }
    if (!modal.hidden && e.target.closest('[data-cv-close]')) {
      close();
    }
  });

  // Capture phase so Escape closes the certification modal without dismissing the underlying "Know more" dialog.
  window.addEventListener('keydown', e => {
    if (modal.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    }
  }, true);
}

export { initCertViewer };
