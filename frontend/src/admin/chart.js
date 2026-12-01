// The panel's charts, drawn as inline SVG at the width they are shown at (no chart library):
//   lineChart    this period against the one before (the dashboard's sales trend)
//   columnChart  one bar per period, or bars stacked from two series (analytics)
//   sparkline    the small trend line in a key-number tile (decorative: the number beside it is the value)
// Every chart answers on hover and keyboard focus, and every number is also in a table under it.
import { h, svg } from './lib.js';

const HEIGHT = 250;
const PAD = { top:14, right:10, bottom:30, left:54 };
const MIN_LABEL_SPACE = 58;

// a round top for the axis with 4 equal steps (whole numbers for counts)
function niceMax(max, whole){
  if (max <= 0) return 4;
  const rough = max / 4, pow = 10 ** Math.floor(Math.log10(rough));
  const steps = whole && pow < 10 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const step = Math.max(whole ? 1 : 0, steps.map(m => m * pow).find(s => s >= rough));
  return step * 4;
}

// a bar with a rounded top (round=false: square, for the lower part of a stack)
function barPath(x, y, w, height, round = true){
  const r = round ? Math.min(4, w / 2, height) : 0;
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + height}Z`;
}

// the frame both charts share: the grid, the y axis and x labels, the tooltip, and the table under it
function frame({ rows, max, width, title, format, whole, series }){
  const W = Math.max(300, Math.round(width));
  const plotW = W - PAD.left - PAD.right, plotH = HEIGHT - PAD.top - PAD.bottom;
  const top = niceMax(max, whole);
  const y = v => PAD.top + plotH - (v / top) * plotH;
  const band = plotW / Math.max(1, rows.length);
  const labelEvery = Math.max(1, Math.ceil(rows.length / Math.max(1, Math.floor(plotW / MIN_LABEL_SPACE))));
  const root = svg('svg', { viewBox:`0 0 ${W} ${HEIGHT}`, width:W, height:HEIGHT, role:'group', 'aria-label':title });
  for (let i = 0; i <= 4; i++){
    const v = (top / 4) * i, at = y(v);
    root.append(svg('line', { class:i === 0 ? 'axis' : 'grid', x1:PAD.left, x2:W - PAD.right, y1:at, y2:at }),
      svg('text', { x:PAD.left - 8, y:at + 4, 'text-anchor':'end' }, format.axis(v)));
  }
  rows.forEach((r, i) => {
    if (i % labelEvery === 0) root.append(svg('text', { x:PAD.left + band * (i + 0.5), y:HEIGHT - 10, 'text-anchor':'middle' }, r.label));
  });

  const tip = h('div', { class:'chart-tip', hidden:true });
  // a hover and focus target over each period
  const hits = rows.map((r, i) => {
    const hit = svg('rect', { class:'hit', x:PAD.left + band * i, y:PAD.top, width:band, height:plotH, tabindex:'0',
      'aria-label':`${r.label}: ${series.map(s => `${s.label} ${format.value(r[s.key])}`).join(', ')}` });
    const show = () => {
      tip.replaceChildren(h('b', {}, r.label), ...series.map(s => h('div', {}, h('i', { class:`key ${s.cls}` }), `${s.label}: `, h('strong', {}, format.value(r[s.key])))));
      tip.hidden = false;
      tip.style.left = `${(Math.min(Math.max(PAD.left + band * (i + 0.5), 80), W - 80) / W) * 100}%`;
      tip.style.top = `${PAD.top}px`;
      hit.dispatchEvent(new CustomEvent('chart:on', { detail:i }));
    };
    const hide = () => { tip.hidden = true; hit.dispatchEvent(new CustomEvent('chart:off', { detail:i })); };
    hit.addEventListener('pointerenter', show); hit.addEventListener('focus', show);
    hit.addEventListener('pointerleave', hide); hit.addEventListener('blur', hide);
    return hit;
  });

  const table = h('details', { class:'table-toggle' }, h('summary', {}, 'Show the numbers as a table'),
    h('div', { class:'table-scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'When'), series.map(s => h('th', { class:'right' }, s.label)))),
      h('tbody', {}, rows.map(r => h('tr', {}, h('td', {}, r.label), series.map(s => h('td', { class:'right num' }, format.value(r[s.key])))))))));
  const legend = series.length > 1 ? h('div', { class:'legend' }, series.map(s => h('span', {}, h('i', { class:`key ${s.cls}` }), s.label))) : null;
  return { W, plotH, band, y, root, hits, tip, table, legend };
}

// rows: [{ label, …values }]; series: [{ key, label, cls: 'c1' | 'c2' | 'prev', dashed }];
// format: { axis(v), value(v) }; whole: the numbers are counts
export function lineChart({ rows, series, width, title, format, whole = false }){
  const max = Math.max(0, ...rows.flatMap(r => series.map(s => r[s.key])));
  const f = frame({ rows, max, width, title, format, whole, series });
  const x = i => PAD.left + f.band * (i + 0.5);
  const guide = svg('line', { class:'guide', y1:PAD.top, y2:PAD.top + f.plotH, x1:0, x2:0, visibility:'hidden' });
  f.root.append(guide);
  // the earlier series first, so this period's line is drawn on top
  for (const s of [...series].reverse()){
    const points = rows.map((r, i) => `${x(i).toFixed(1)},${f.y(r[s.key]).toFixed(1)}`).join(' ');
    f.root.append(svg('polyline', { class:`line ${s.cls}${s.dashed ? ' dashed' : ''}`, points }));
  }
  const dots = series.map(s => svg('circle', { class:`dot ${s.cls}`, r:4, cx:0, cy:0, visibility:'hidden' }));
  f.root.append(...dots, ...f.hits);
  f.hits.forEach(hit => {
    hit.addEventListener('chart:on', e => {
      const i = e.detail;
      guide.setAttribute('x1', x(i)); guide.setAttribute('x2', x(i)); guide.setAttribute('visibility', 'visible');
      dots.forEach((d, k) => { d.setAttribute('cx', x(i)); d.setAttribute('cy', f.y(rows[i][series[k].key])); d.setAttribute('visibility', 'visible'); });
    });
    hit.addEventListener('chart:off', () => { guide.setAttribute('visibility', 'hidden'); dots.forEach(d => d.setAttribute('visibility', 'hidden')); });
  });
  return h('div', {}, f.legend, h('div', { class:'chart' }, f.root, f.tip), f.table);
}

// stacked: the series sit on top of each other (2 at most); otherwise only the first series is drawn
export function columnChart({ rows, series, width, title, format, whole = false, stacked = false }){
  const drawn = stacked ? series : series.slice(0, 1);
  const max = Math.max(0, ...rows.map(r => drawn.reduce((t, s) => t + r[s.key], 0)));
  const f = frame({ rows, max, width, title, format, whole, series });
  const barW = Math.max(2, Math.min(34, f.band * 0.64));
  rows.forEach((r, i) => {
    let base = 0;
    const left = PAD.left + f.band * (i + 0.5) - barW / 2;
    drawn.forEach((s, k) => {
      const v = r[s.key];
      if (v > 0){
        const topY = f.y(base + v), bottomY = f.y(base);
        f.root.append(svg('path', { class:`col ${s.cls}`, d:barPath(left, topY, barW, bottomY - topY, k === drawn.length - 1 || !drawn.slice(k + 1).some(n => r[n.key] > 0)) }));
      }
      base += v;
    });
  });
  f.root.prepend(...f.hits);   // behind the bars, so the band shows through as a highlight
  f.hits.forEach(hit => {
    hit.addEventListener('chart:on', () => hit.classList.add('on'));
    hit.addEventListener('chart:off', () => hit.classList.remove('on'));
  });
  return h('div', {}, f.legend, h('div', { class:'chart' }, f.root, f.tip), f.table);
}

// a tiny trend line; values: numbers in order
export function sparkline(values = []){
  const w = 120, ht = 32;
  const root = svg('svg', { class:'spark', viewBox:`0 0 ${w} ${ht}`, preserveAspectRatio:'none', 'aria-hidden':'true' });
  if (values.length < 2) return root;
  const max = Math.max(...values, 1), min = Math.min(...values, 0);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(ht - 3 - ((v - min) / (max - min || 1)) * (ht - 6)).toFixed(1)}`);
  root.append(svg('polygon', { class:'spark-fill', points:`0,${ht} ${pts.join(' ')} ${w},${ht}` }), svg('polyline', { class:'spark-line', points:pts.join(' ') }));
  return root;
}
