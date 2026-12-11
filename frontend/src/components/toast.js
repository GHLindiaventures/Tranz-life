// Small status message at the bottom of the screen (promoted into the top layer when open over modal dialogs).
import { $ } from '../utils/dom.js';

function toast(msg){
  const t = $('#toast');
  if (!t) return;
  clearTimeout(toast._t);
  clearTimeout(toast._hide);
  if ('popover' in t && !t.hasAttribute('popover')) t.setAttribute('popover', 'manual');
  t.textContent = msg;
  if (typeof t.showPopover === 'function'){
    try {
      if (t.matches(':popover-open')) t.hidePopover();
      t.showPopover();
    } catch(err){}
    void t.offsetWidth;
  }
  t.classList.add('show');
  toast._t = setTimeout(() => {
    t.classList.remove('show');
    if (typeof t.hidePopover === 'function'){
      toast._hide = setTimeout(() => {
        if (!t.classList.contains('show') && t.matches(':popover-open')){
          try { t.hidePopover(); } catch(err){}
        }
      }, 520);
    }
  }, 2400);
}

export { toast };
