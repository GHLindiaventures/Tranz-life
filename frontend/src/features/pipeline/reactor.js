// Process video that plays on its own (no controls on the page) with a synced step overlay, plus a fullscreen modal that has controls.
import { NSTAGE, RX } from '../../data/pipeline.js';
import { $ } from '../../utils/dom.js';
import { listen, loop, onTeardown, track } from '../../site/teardown.js';
import video720 from '../../assets/process/process-video-web.mp4';
import video540 from '../../assets/process/process-video-540.mp4';
import video360 from '../../assets/process/process-video-360.mp4';
import posterUrl from '../../assets/process/process-poster.webp';

const assetUrl = (a) => (typeof a === 'string' ? a : a?.src || a?.default || '');

// One encode per device class: slow connection or Data Saver 360p (1.6 MB), phone 540p (3 MB), tablet and computer 720p (4.9 MB).
function pickProcessVideo() {
  const c = navigator.connection;
  if (c && (c.saveData || /(^|-)2g|3g/.test(c.effectiveType || ''))) return assetUrl(video360);
  const shortSide = Math.min(window.screen?.width || innerWidth, window.screen?.height || innerHeight);
  return assetUrl(shortSide < 600 ? video540 : video720);
}

const STEP_CUES = [
  { start: 0.0  }, // 01 Ethical sourcing
  { start: 5.6  }, // 02 Gentle extraction
  { start: 11.0 }, // 03 Formulation
  { start: 20.1 }, // 04 Batch testing
  { start: 30.1 }, // 05 Stability & sensory
  { start: 38.0 }, // 06 Sealed & shipped
];

const PLAY_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7 4 21 12 7 20 7 4"></polygon></svg>`;
const PAUSE_ICON = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>`;

function controlsMarkup(prefix) {
  return `
    <div class="process-controls" id="${prefix}Controls">
      <input class="pc-seek" id="${prefix}Seek" type="range" min="0" max="100" step="0.1" value="0" aria-label="Seek video">
    </div>`;
}

function initReactor(getProgress) {
  const slidesEl = $('#slides');
  const ringEl = $('#wipeRing'), tag = $('#molTag'), canvas = $('#reactCanvas');
  if (ringEl) ringEl.style.display = 'none';
  if (tag) tag.classList.remove('on');
  if (canvas) canvas.style.display = 'none';

  const totalPad = String(NSTAGE).padStart(2, '0');

  slidesEl.innerHTML = `
    <div class="wrap process-layout">
      <div class="process-header">
        <p class="eyebrow">The TranzLife process</p>
        <!-- the empty pill is only the video's resting place inside the sentence; the video itself (#processGrow, below) is laid over it
             by process-grow.js, which also grows it to full screen -->
        <h3 class="h2 process-heading" aria-hidden="true"><span class="ph-line">From the roots <span class="process-slot" id="processSlot"></span> of nature</span> <span class="ph-line">to the infinity of science</span></h3>
      </div>

       <div class="process-grow" id="processGrow">
        <div class="process-mini-card" id="processMiniCard">
          <video class="process-mini-video" id="processMiniVideo" muted playsinline loop preload="none" poster="${assetUrl(posterUrl)}"></video>
          <div class="process-mini-scrim"></div>
          <div class="process-mini-top">
            <div class="process-live-step">
              <div class="st-head">
                <p class="st-no"><b id="processStepNum">01</b> / ${totalPad}</p>
                <h4 class="st-title" id="processStepTitle">${RX[0].t}</h4>
              </div>
              <p class="st-desc" id="processStepDesc">${RX[0].d}</p>
            </div>
          </div>
        </div>
       </div>
    </div>`;

  // Fullscreen modal mounted on document.body so it covers navbar/dock cleanly
  let modal = $('#processFullscreenModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'processFullscreenModal';
    modal.className = 'process-modal';
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
      <video class="process-modal-video" id="processModalVideo" muted playsinline loop preload="none" poster="${assetUrl(posterUrl)}"></video>
      <div class="process-modal-scrim"></div>
      <button class="process-modal-close" id="processModalClose" type="button" aria-label="Close full screen video">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
      <button class="pc-center-play" id="modalPlayBtn" type="button" aria-label="Pause video">${PAUSE_ICON}</button>
      <div class="process-modal-copy">
        <div class="st-head">
          <p class="st-no"><b id="modalStepNum">01</b> / ${totalPad}</p>
          <h4 class="st-title" id="modalStepTitle">${RX[0].t}</h4>
        </div>
        <p class="st-desc" id="modalStepDesc">${RX[0].d}</p>
      </div>
      ${controlsMarkup('modal')}`;
    document.body.appendChild(modal);
  }

  const miniCard = $('#processMiniCard', slidesEl);
  const miniVideo = $('#processMiniVideo', slidesEl);
  const modalVideo = $('#processModalVideo', modal);
  const closeBtn = $('#processModalClose', modal);

  const modalControls = $('#modalControls', modal);
  const modalPlayBtn = $('#modalPlayBtn', modal);
  const modalSeek = $('#modalSeek', modal);

  const numEl = $('#processStepNum', slidesEl);
  const titleEl = $('#processStepTitle', slidesEl);
  const descEl = $('#processStepDesc', slidesEl);
  const modalNumEl = $('#modalStepNum', modal);
  const modalTitleEl = $('#modalStepTitle', modal);
  const modalDescEl = $('#modalStepDesc', modal);

  let activeStage = 0;
  let shownStage = -1;
  let wasVisible = false;
  let isOpen = false;
  let userPaused = false;

  function activeVideo() {
    return isOpen ? modalVideo : miniVideo;
  }

  function syncPlayButtons() {
    const v = activeVideo();
    const isPaused = v.paused;
    modalPlayBtn.innerHTML = isPaused ? PLAY_ICON : PAUSE_ICON;
    modalPlayBtn.setAttribute('aria-label', isPaused ? 'Play video' : 'Pause video');
  }

  function syncUI(t, dur) {
    let idx = 0;
    for (let i = STEP_CUES.length - 1; i >= 0; i--) {
      if (t >= STEP_CUES[i].start) {
        idx = i;
        break;
      }
    }
    activeStage = idx;

    if (idx !== shownStage) {
      shownStage = idx;
      const num = String(idx + 1).padStart(2, '0');
      const { t: title, d: desc } = RX[idx];
      numEl.textContent = num;
      titleEl.textContent = title;
      descEl.textContent = desc;
      modalNumEl.textContent = num;
      modalTitleEl.textContent = title;
      modalDescEl.textContent = desc;
    }

    const total = dur && !isNaN(dur) ? dur : 49.53;
    const pct = Math.min(100, Math.max(0, (t / total) * 100));
    modalSeek.value = pct.toFixed(1);
    modalSeek.style.setProperty('--pct', `${pct}%`);
  }

  function togglePlay(e) {
    if (e) e.stopPropagation();
    const v = activeVideo();
    if (v.paused) {
      userPaused = false;
      v.play().catch(() => {});
    } else {
      userPaused = true;
      v.pause();
    }
    syncPlayButtons();
  }

  function handleSeek(seekEl) {
    const v = activeVideo();
    const total = v.duration && !isNaN(v.duration) ? v.duration : 49.53;
    const target = (parseFloat(seekEl.value) / 100) * total;
    v.currentTime = target;
    syncUI(target, total);
  }

  modalControls.addEventListener('click', (e) => e.stopPropagation());
  modalPlayBtn.addEventListener('click', togglePlay);
  modalSeek.addEventListener('input', () => handleSeek(modalSeek));

  // Real full screen where the browser allows it (desktop, Android, iPad): no address bar, and on a phone it turns
  // to landscape so the 16:9 video fills the screen. iPhones cannot put a page element full screen, so there the
  // modal covers the page and shows the whole video (styles: portrait screens fit it instead of cropping it).
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  let wentFullscreen = false;
  function enterFullscreen() {
    const req = modal.requestFullscreen || modal.webkitRequestFullscreen;
    if (!req) return;
    try {
      Promise.resolve(req.call(modal, { navigationUI: 'hide' }))
        .then(() => {
          wentFullscreen = true;
          if (matchMedia('(pointer: coarse)').matches) return screen.orientation?.lock?.('landscape');
        })
        .catch(() => {});
    } catch (_) {}
  }
  function exitFullscreen() {
    try { screen.orientation?.unlock?.(); } catch (_) {}
    if (!fsEl()) return;
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try { Promise.resolve(exit?.call(document)).catch(() => {}); } catch (_) {}
  }
  // leaving full screen with the browser's own Esc / back gesture closes the video too
  const onFsChange = () => { if (!fsEl() && wentFullscreen) { wentFullscreen = false; closeModal(); } };
  listen(document, 'fullscreenchange', onFsChange);
  listen(document, 'webkitfullscreenchange', onFsChange);

  let miniVideoLoaded = false;
  let modalVideoLoaded = false;

  function ensureVideoSource(video, loadedFlag) {
    if (loadedFlag) return true;
    video.src = pickProcessVideo();
    video.preload = 'auto';
    video.load();
    return true;
  }

  function ensureMiniLoaded() {
    if (!miniVideoLoaded) miniVideoLoaded = ensureVideoSource(miniVideo, miniVideoLoaded);
  }

  function openModal(e) {
    if (e) e.stopPropagation();
    if (isOpen) return;
    isOpen = true;
    ensureMiniLoaded();
    if (!modalVideoLoaded) modalVideoLoaded = ensureVideoSource(modalVideo, modalVideoLoaded);
    modalVideo.currentTime = miniVideo.currentTime || 0;
    if (!miniVideo.paused) miniVideo.pause();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    enterFullscreen();
    if (!userPaused) modalVideo.play().catch(() => {});
    syncPlayButtons();
  }

  function closeModal() {
    if (!isOpen) return;
    isOpen = false;
    wentFullscreen = false;
    exitFullscreen();
    miniVideo.currentTime = modalVideo.currentTime || 0;
    if (!modalVideo.paused) modalVideo.pause();
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    // the video on the page has no pause button and plays all the time, so a pause made inside the full screen view ends with it
    userPaused = false;
    if (wasVisible) miniVideo.play().catch(() => {});
    syncPlayButtons();
  }

  miniCard.addEventListener('click', openModal);
  closeBtn.addEventListener('click', closeModal);
  listen(window, 'keydown', (e) => {
    if (e.key === 'Escape' && isOpen) closeModal();
  });

  function frame() {
    const st = getProgress();
    const visible = st.visible;

    if (isOpen) {
      syncUI(modalVideo.currentTime || 0, modalVideo.duration);
      return;
    }

    if (visible) {
      ensureMiniLoaded();
      if (!wasVisible) {
        wasVisible = true;
        if (!userPaused && miniVideo.paused) {
          miniVideo.play().catch(() => {});
        }
        syncPlayButtons();
      }
      syncUI(miniVideo.currentTime || 0, miniVideo.duration);
    } else if (wasVisible) {
      wasVisible = false;
      if (!miniVideo.paused) miniVideo.pause();
    }
  }

  const processSection = slidesEl.closest('#process') || slidesEl;
  if ('IntersectionObserver' in window) {
    const io = track(new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        ensureMiniLoaded();
        io.disconnect();
      }
    }, { rootMargin: '900px 0px' }));
    io.observe(processSection);
  }
  syncUI(0, 49.53);
  syncPlayButtons();
  loop(frame);
  // leaving the home page: stop both videos, leave full screen, and take the modal (which lives on <body>) away
  onTeardown(() => {
    wentFullscreen = false;
    exitFullscreen();
    for (const v of [miniVideo, modalVideo]) { v.pause(); v.removeAttribute('src'); v.load(); }
    modal.remove();
  });

  return {
    resize() {},
    theme: () => 'green',
    stage: () => activeStage,
    count: NSTAGE,
  };
}

export { initReactor };
