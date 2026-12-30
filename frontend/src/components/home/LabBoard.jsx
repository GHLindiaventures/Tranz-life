'use client';
import { useEffect, useRef, useState } from 'react';
import { LAB, LAB_GROUPS } from '../../data/lab.js';
import { ScrollTrigger, gsap, hasGsap } from '../../lib/gsap.js';
import { reduce } from '../../utils/media.js';

const GROUPS = LAB_GROUPS.map((group) => {
  const items = LAB.filter((item) => item.g === group.id);
  const etas = [...new Set(items.map((item) => item.eta))];
  return {
    ...group,
    items,
    title: `${group.title}${group.tag ? ` – ${group.tag}` : ''}`,
    maxProgress: Math.max(...items.map((item) => item.p)),
    stage: items[0]?.st || 'Formulation',
    eta: etas.includes('2027–2028') || etas.length > 1 ? '2027–2028' : etas[0] || '2028'
  };
});

export default function LabBoard() {
  const [selectedGroup, setSelectedGroup] = useState(null);
  const boardRef = useRef(null);
  const backRef = useRef(null);
  const groupRefs = useRef(new Map());
  const lastGroup = useRef(null);
  const previousSelection = useRef(selectedGroup);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return undefined;
    const changed = selectedGroup !== previousSelection.current;
    previousSelection.current = selectedGroup;
    const detailTop = board.querySelector('#labDetailTop');
    const visibleRows = board.querySelectorAll(selectedGroup ? '.b-prod:not(.is-hidden)' : '.b-group:not(.is-hidden)');
    const rows = [...visibleRows];
    const bars = rows.map((row) => row.querySelector('.b-bar i')).filter(Boolean);
    const timers = [];
    let animation;

    bars.forEach((bar, index) => {
      bar.style.setProperty('--s', 0);
      const timer = window.setTimeout(() => bar.style.setProperty('--s', 1), index * 55);
      timers.push(timer);
    });

    if (changed && hasGsap && !reduce) {
      if (selectedGroup) {
        animation = gsap.fromTo([detailTop, ...rows], { opacity: 0, y: 12 }, {
          opacity: 1, y: 0, duration: 0.38, stagger: 0.045, ease: 'power2.out', clearProps: 'transform,opacity'
        });
      } else {
        animation = gsap.fromTo(rows, { opacity: 0, y: 10 }, {
          opacity: 1, y: 0, duration: 0.34, stagger: 0.04, ease: 'power2.out', clearProps: 'transform,opacity'
        });
      }
    }

    if (changed && selectedGroup) {
      backRef.current?.focus({ preventScroll: true });
    } else if (changed && lastGroup.current) {
      groupRefs.current.get(lastGroup.current)?.focus({ preventScroll: true });
      lastGroup.current = null;
    }
    ScrollTrigger?.refresh();

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      animation?.kill();
    };
  }, [selectedGroup]);

  const selected = GROUPS.find(({ id }) => id === selectedGroup);

  return (
    <div className="board reveal" id="board" ref={boardRef}>
      <div className={`lab-detail-top${selected ? '' : ' is-hidden'}`} id="labDetailTop">
        <button
          ref={backRef}
          type="button"
          className="lab-back"
          id="labBack"
          onClick={() => {
            lastGroup.current = selectedGroup;
            setSelectedGroup(null);
          }}
        >
          ← All groups
        </button>
        <div className="lab-group-head">
          <b id="labGroupTitle"><span className="b-long">{selected?.title}</span><span className="b-short">{selected?.short}</span></b>
          <small id="labGroupCount">{selected && <>{selected.items.length} <span className="b-long">formulations</span><span className="b-short">products</span></>}</small>
        </div>
      </div>
      <div className="b-row hd">
        <span>Formulation</span>
        <div className="b-cols">
          <span>Research</span>
          <span>Formulation</span>
          <span>Testing</span>
          <span>Launch</span>
        </div>
        <span style={{ textAlign: 'right' }}>Target</span>
      </div>
      {GROUPS.map((group) => (
        <button
          ref={(element) => {
            if (element) groupRefs.current.set(group.id, element);
            else groupRefs.current.delete(group.id);
          }}
          type="button"
          className={`b-row b-group${selectedGroup ? ' is-hidden' : ''}`}
          data-group={group.id}
          aria-expanded={selectedGroup === group.id}
          key={group.id}
          onClick={() => setSelectedGroup(group.id)}
        >
          <div className="b-name">
            <b><span className="b-long">{group.title}</span><span className="b-short">{group.short}</span></b>
            <small>{group.items.length} products<span className="b-long"> · Capsule, gummies, effervescent tablets</span></small>
          </div>
          <div className="b-bar" role="img" aria-label={`${group.title}: ${group.stage}, ${group.maxProgress}% through the pipeline`}>
            <i style={{ '--p': `${group.maxProgress}%` }} data-stage={group.stage} />
          </div>
          <div className="b-eta">
            <b>{group.eta}</b>
            <span className="b-eta-line"><span className="b-long">Details </span><i className="b-chev" aria-hidden="true">›</i></span>
          </div>
        </button>
      ))}
      {LAB.map((item) => (
        <div
          className={`b-row b-prod${selectedGroup === item.g ? '' : ' is-hidden'}`}
          data-parent={item.g}
          key={item.n}
        >
          <div className="b-name">
            <b>{item.n}</b>
            <small>{item.d}</small>
          </div>
          <div className={`b-bar${item.live ? ' live' : ''}`} role="img" aria-label={`${item.n}: ${item.st}, ${item.p}% through the pipeline`}>
            <i style={{ '--p': `${item.p}%` }} data-stage={item.st} />
          </div>
          <div className="b-eta">
            <b>{item.eta}</b>
            {item.live ? 'In stores' : 'Target'}
          </div>
        </div>
      ))}
    </div>
  );
}
