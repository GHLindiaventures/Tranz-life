// The dashboard's orders chart: one bar per hour, day, month or year, drawn as inline SVG at the width it is shown at.
// It shows one measure at a time (orders placed, or revenue), so there is a single axis. Each bar answers on hover and
// on keyboard focus with all three numbers, and every number is also in the table under the chart.
import { compactInr, h, inr, num, svg } from './lib.js';

const HEIGHT = 260;
const PAD = { top:14, right:8, bottom:30, left:52 };
const MAX_BAR = 24, GAP = 2, MIN_LABEL_SPACE = 58;

// a round top for the axis with 4 equal steps (whole numbers for counts)
function niceMax(max, whole){
  if (max <= 0) return 4;
  const rough = max / 4, pow = 10 ** Math.floor(Math.log10(rough));
  const steps = whole && pow < 10 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const step = Math.max(whole ? 1 : 0, steps.map(m => m * pow).find(s => s >= rough));
  return step * 4;
}

// a bar with a 4px rounded top and a square foot on the baseline
function barPath(x, y, w, height){
  const r = Math.min(4, w / 2, height);
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + height}Z`;
}

// bars: [{ label, orders, paid, revenue }]; metric: 'orders' or 'revenue'; width: the space it has, in pixels
export function barChart({ bars, metric, width, title }){
  const value = b => b[metric];
  const axisText = metric === 'revenue' ? compactInr : num;
  const W = Math.max(300, Math.round(width));
  const plotW = W - PAD.left - PAD.right, plotH = HEIGHT - PAD.top - PAD.bottom;
  const max = niceMax(Math.max(0, ...bars.map(value)), metric === 'orders');
  const band = plotW / bars.length;
  const barW = Math.max(2, Math.min(MAX_BAR, band - GAP));
  const y = v => PAD.top + plotH - (v / max) * plotH;
  const labelEvery = Math.max(1, Math.ceil(bars.length / Math.floor(plotW / MIN_LABEL_SPACE)));

  const tip = h('div', { class:'chart-tip', hidden:true });
  const root = svg('svg', { viewBox:`0 0 ${W} ${HEIGHT}`, width:W, height:HEIGHT, role:'group', 'aria-label':title });

  for (let i = 0; i <= 4; i++){
    const v = (max / 4) * i, at = y(v);
    root.append(
      svg('line', { class:i === 0 ? 'axis' : 'grid', x1:PAD.left, x2:W - PAD.right, y1:at, y2:at }),
      svg('text', { x:PAD.left - 8, y:at + 4, 'text-anchor':'end' }, axisText(v)));
  }

  bars.forEach((b, i) => {
    const left = PAD.left + band * i, centre = left + band / 2;
    const top = y(value(b)), height = PAD.top + plotH - top;
    const hit = svg('rect', { class:'hit', x:left, y:PAD.top, width:band, height:plotH, tabindex:'0',
      'aria-label':`${b.label}: ${num(b.orders)} orders, ${num(b.paid)} paid, ${inr(b.revenue)} revenue` });
    const bar = svg('path', { class:'bar', d:height > 0.5 ? barPath(centre - barW / 2, top, barW, height) : '' });
    root.append(hit, bar);
    if (i % labelEvery === 0) root.append(svg('text', { x:centre, y:HEIGHT - 10, 'text-anchor':'middle' }, b.label));

    const show = () => {
      tip.replaceChildren(h('b', {}, b.label), `${num(b.orders)} orders · ${num(b.paid)} paid`, h('br'), `${inr(b.revenue)} revenue`);
      tip.hidden = false;
      tip.style.left = `${Math.min(Math.max(centre, 70), W - 70)}px`;
      tip.style.top = `${Math.min(top, PAD.top + plotH) - 8}px`;
    };
    const hide = () => { tip.hidden = true; };
    hit.addEventListener('pointerenter', show);
    hit.addEventListener('focus', show);
    hit.addEventListener('pointerleave', hide);
    hit.addEventListener('blur', hide);
  });

  return h('div', {},
    h('div', { class:'chart' }, root, tip),
    h('details', { class:'table-toggle' }, h('summary', {}, 'Show the numbers as a table'),
      h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'When'), h('th', { class:'right' }, 'Orders'), h('th', { class:'right' }, 'Paid'), h('th', { class:'right' }, 'Revenue'))),
        h('tbody', {}, bars.map(b => h('tr', {},
          h('td', {}, b.label), h('td', { class:'right num' }, num(b.orders)),
          h('td', { class:'right num' }, num(b.paid)), h('td', { class:'right num' }, inr(b.revenue))))))));
}
