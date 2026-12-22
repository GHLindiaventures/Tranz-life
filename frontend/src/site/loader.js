// Loading screen progress bar.
import { $ } from '../utils/dom.js';

let loadP = 0;

// (the bar is looked up when it moves rather than when this file loads: the server build loads this file too)
function setLoad(p){ const loadBar = $('#loadBar'); loadP = Math.max(loadP, p); if (loadBar) loadBar.style.transform = `scaleX(${loadP/100})`; }

// the bar starts empty again on the next visit to the home page
function resetLoad(){ loadP = 0; }

export { resetLoad, setLoad };
