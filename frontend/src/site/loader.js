// Loading screen progress bar.
import { $ } from '../utils/dom.js';

let loadP = 0;

// (the bar is looked up when it moves rather than when this file loads: the server build loads this file too)
function setLoad(p){ const loadBar = $('#loadBar'), loadPct = $('#loadPct'); loadP = Math.max(loadP, p); loadBar.style.transform = `scaleX(${loadP/100})`; loadPct.textContent = `GROWING ${Math.round(loadP)}%`; }

export { setLoad };
