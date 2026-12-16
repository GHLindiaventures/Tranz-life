'use client';
import { Fragment } from 'react';
import { parseInlineTokens, parseStoryBlocks } from '../../utils/story-text.js';
import { markQuickHome } from '../../utils/quick-home.js';

function InlineText({ text }) {
  return parseInlineTokens(text).map((tok, i) => {
    if (typeof tok === 'string') return <Fragment key={i}>{tok}</Fragment>;
    if (tok.t === 'b') return <b key={i}>{tok.text}</b>;
    return (
      <a
        key={i}
        href={tok.href}
        target={tok.external ? '_blank' : undefined}
        rel={tok.external ? 'noopener noreferrer' : undefined}
        onClick={tok.href.startsWith('index.html') ? markQuickHome : undefined}
      >
        {tok.label}
      </a>
    );
  });
}

function PillLink({ label, href }) {
  return (
    <a className="pill" href={href} onClick={href.startsWith('index.html') ? markQuickHome : undefined}>
      <i aria-hidden="true">↗</i>
      <b>
        <InlineText text={label} />
      </b>
    </a>
  );
}

// Renders structured TranzLife story article text safely in React without HTML string injection.
export default function StoryBody({ body, photoUrl }) {
  const blocks = parseStoryBlocks(body, { photoUrl });

  return (
    <div className="st-body bl-body">
      {blocks.map((b, idx) => {
        if (b.t === 'p') return <p key={idx}><InlineText text={b.text} /></p>;
        if (b.t === 'h2') return <h2 key={idx}><InlineText text={b.text} /></h2>;
        if (b.t === 'ul' || b.t === 'ol') {
          const Tag = b.t;
          return (
            <Tag key={idx} className={b.t === 'ol' ? 'st-list st-ol' : 'st-list'}>
              {b.items.map((item, j) => (
                <li key={j}>
                  <InlineText text={item} />
                </li>
              ))}
            </Tag>
          );
        }
        if (b.t === 'callout') {
          return (
            <aside key={idx} className="st-callout">
              <p><InlineText text={b.text} /></p>
              {b.btn && <PillLink label={b.btn.label} href={b.btn.href} />}
            </aside>
          );
        }
        if (b.t === 'btn') return <p key={idx}><PillLink label={b.label} href={b.href} /></p>;
        if (b.t === 'photo') {
          return (
            <figure key={idx} className="st-photo">
              <img src={b.src} alt={b.alt} loading="lazy" decoding="async" />
              {b.caption !== undefined && (
                <figcaption>
                  <InlineText text={b.caption} />
                </figcaption>
              )}
            </figure>
          );
        }
        if (b.t === 'cap') return <p key={idx} className="st-cap"><InlineText text={b.text} /></p>;
        if (b.t === 'table') {
          return (
            <div key={idx} className="st-table">
              <table>
                <thead>
                  <tr>
                    {b.head.map((c, j) => (
                      <th key={j}><InlineText text={c} /></th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((row, r) => (
                    <tr key={r}>
                      {row.map((c, j) => (
                        <td key={j}><InlineText text={c} /></td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (b.t === 'faq') {
          return (
            <details key={idx} className="st-faq">
              <summary><InlineText text={b.q} /></summary>
              <p><InlineText text={b.a} /></p>
            </details>
          );
        }
        if (b.t === 'fine') return <p key={idx} className="st-fine"><InlineText text={b.text} /></p>;
        return null;
      })}
    </div>
  );
}
