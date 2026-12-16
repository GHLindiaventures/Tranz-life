'use client';
import { useEffect, useRef, useState } from 'react';

const HEIGHT = 250;
const PAD = { top: 14, right: 10, bottom: 30, left: 54 };
const MIN_LABEL_SPACE = 58;

function niceMax(max, whole) {
  if (max <= 0) return 4;
  const rough = max / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const steps = whole && pow < 10 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const step = Math.max(whole ? 1 : 0, steps.map((m) => m * pow).find((s) => s >= rough));
  return step * 4;
}

function barPath(x, y, w, height, round = true) {
  const r = round ? Math.min(4, w / 2, height) : 0;
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + height}Z`;
}

function useContainerWidth(fallback = 600) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  return [ref, width];
}

function ChartFrame({
  rows,
  max,
  title,
  format,
  whole,
  series,
  fallbackWidth = 600,
  hitsBehind = false,
  renderPlot,
  onHoverIndex
}) {
  const [wrapRef, width] = useContainerWidth(fallbackWidth);
  const [activeIdx, setActiveIdx] = useState(null);

  const W = Math.max(300, Math.round(width));
  const plotW = W - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const top = niceMax(max, whole);
  const y = (v) => PAD.top + plotH - (v / top) * plotH;
  const band = plotW / Math.max(1, rows.length);
  const labelEvery = Math.max(1, Math.ceil(rows.length / Math.max(1, Math.floor(plotW / MIN_LABEL_SPACE))));

  const activeRow = activeIdx !== null ? rows[activeIdx] : null;
  const tipLeftPct =
    activeIdx !== null ? `${(Math.min(Math.max(PAD.left + band * (activeIdx + 0.5), 80), W - 80) / W) * 100}%` : '0%';

  const hitNodes = rows.map((r, i) => (
    <rect
      key={`hit-${i}`}
      className={`hit${onHoverIndex && activeIdx === i ? ' on' : ''}`}
      x={PAD.left + band * i}
      y={PAD.top}
      width={band}
      height={plotH}
      tabIndex={0}
      aria-label={`${r.label}: ${series.map((s) => `${s.label} ${format.value(r[s.key])}`).join(', ')}`}
      onPointerEnter={() => setActiveIdx(i)}
      onFocus={() => setActiveIdx(i)}
      onPointerLeave={() => setActiveIdx((cur) => (cur === i ? null : cur))}
      onBlur={() => setActiveIdx((cur) => (cur === i ? null : cur))}
    />
  ));
  const plotNodes = renderPlot({ W, plotW, plotH, band, y, activeIdx });

  return (
    <div ref={wrapRef}>
      {series.length > 1 && (
        <div className="legend">
          {series.map((s) => (
            <span key={s.key}>
              <i className={`key ${s.cls}`} />
              {s.label}
            </span>
          ))}
        </div>
      )}

      <div className="chart">
        <svg viewBox={`0 0 ${W} ${HEIGHT}`} width={W} height={HEIGHT} role="group" aria-label={title}>
          {[0, 1, 2, 3, 4].map((i) => {
            const v = (top / 4) * i;
            const at = y(v);
            return (
              <g key={i}>
                <line className={i === 0 ? 'axis' : 'grid'} x1={PAD.left} x2={W - PAD.right} y1={at} y2={at} />
                <text x={PAD.left - 8} y={at + 4} textAnchor="end">
                  {format.axis(v)}
                </text>
              </g>
            );
          })}

          {rows.map((r, i) =>
            i % labelEvery === 0 ? (
              <text key={`lbl-${i}`} x={PAD.left + band * (i + 0.5)} y={HEIGHT - 10} textAnchor="middle">
                {r.label}
              </text>
            ) : null
          )}

          {hitsBehind ? hitNodes : plotNodes}
          {hitsBehind ? plotNodes : hitNodes}
        </svg>

        <div className="chart-tip" hidden={!activeRow} style={{ left: tipLeftPct, top: `${PAD.top}px` }}>
          {activeRow && (
            <>
              <b>{activeRow.label}</b>
              {series.map((s) => (
                <div key={s.key}>
                  <i className={`key ${s.cls}`} />
                  {s.label}: <strong>{format.value(activeRow[s.key])}</strong>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      <details className="table-toggle">
        <summary>Show the numbers as a table</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>When</th>
                {series.map((s) => (
                  <th key={s.key} className="right">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td>{r.label}</td>
                  {series.map((s) => (
                    <td key={s.key} className="right num">
                      {format.value(r[s.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export function LineChart({ rows, series, title, format, whole = false }) {
  const max = Math.max(0, ...rows.flatMap((r) => series.map((s) => r[s.key])));
  return (
    <ChartFrame
      rows={rows}
      max={max}
      title={title}
      format={format}
      whole={whole}
      series={series}
      fallbackWidth={700}
      renderPlot={({ plotH, band, y, activeIdx }) => {
        const x = (i) => PAD.left + band * (i + 0.5);
        return (
          <>
            <line
              className="guide"
              y1={PAD.top}
              y2={PAD.top + plotH}
              x1={activeIdx !== null ? x(activeIdx) : 0}
              x2={activeIdx !== null ? x(activeIdx) : 0}
              visibility={activeIdx !== null ? 'visible' : 'hidden'}
            />
            {[...series].reverse().map((s) => {
              const points = rows.map((r, i) => `${x(i).toFixed(1)},${y(r[s.key]).toFixed(1)}`).join(' ');
              return <polyline key={s.key} className={`line ${s.cls}${s.dashed ? ' dashed' : ''}`} points={points} />;
            })}
            {series.map((s) => (
              <circle
                key={`dot-${s.key}`}
                className={`dot ${s.cls}`}
                r={4}
                cx={activeIdx !== null ? x(activeIdx) : 0}
                cy={activeIdx !== null ? y(rows[activeIdx][s.key]) : 0}
                visibility={activeIdx !== null ? 'visible' : 'hidden'}
              />
            ))}
          </>
        );
      }}
    />
  );
}

export function ColumnChart({ rows, series, title, format, whole = false, stacked = false }) {
  const drawn = stacked ? series : series.slice(0, 1);
  const max = Math.max(0, ...rows.map((r) => drawn.reduce((t, s) => t + r[s.key], 0)));
  return (
    <ChartFrame
      rows={rows}
      max={max}
      title={title}
      format={format}
      whole={whole}
      series={series}
      fallbackWidth={520}
      hitsBehind
      onHoverIndex
      renderPlot={({ band, y }) => {
        const barW = Math.max(2, Math.min(34, band * 0.64));
        return rows.map((r, i) => {
          let base = 0;
          const left = PAD.left + band * (i + 0.5) - barW / 2;
          return drawn.map((s, k) => {
            const v = r[s.key];
            const node =
              v > 0 ? (
                <path
                  key={`${i}-${s.key}`}
                  className={`col ${s.cls}`}
                  d={barPath(
                    left,
                    y(base + v),
                    barW,
                    y(base) - y(base + v),
                    k === drawn.length - 1 || !drawn.slice(k + 1).some((n) => r[n.key] > 0)
                  )}
                />
              ) : null;
            base += v;
            return node;
          });
        });
      }}
    />
  );
}

export function Sparkline({ values = [] }) {
  const w = 120;
  const ht = 32;
  if (values.length < 2) {
    return <svg className="spark" viewBox={`0 0 ${w} ${ht}`} preserveAspectRatio="none" aria-hidden="true" />;
  }
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const pts = values
    .map(
      (v, i) =>
        `${((i / (values.length - 1)) * w).toFixed(1)},${(ht - 3 - ((v - min) / (max - min || 1)) * (ht - 6)).toFixed(1)}`
    )
    .join(' ');
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${ht}`} preserveAspectRatio="none" aria-hidden="true">
      <polygon className="spark-fill" points={`0,${ht} ${pts} ${w},${ht}`} />
      <polyline className="spark-line" points={pts} />
    </svg>
  );
}
