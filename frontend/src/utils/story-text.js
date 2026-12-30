// The article text of a story (written on the admin panel's Stories page), as the Stories page shows it. The text is
// plain, never HTML, so a story cannot put scripts or styles on the website. One thing per line:
//   (empty line)                      starts a new paragraph
//   ## Heading                        a section heading
//   - item                            a bullet list (one item per line)
//   1. item                           a numbered list
//   > text                            a highlighted note
//   => Button text | link             a button (inside the note just above it, if there is one)
//   ![what the photo shows](address)  a photo: one of the website's own (/assets/…), or photo:<id> for one uploaded with
//                                     the admin panel's "Add a photo" button (which writes this line)
//   ^ caption                         a caption: under the photo just above it, or a small line on its own
//   | a | b |                         a table row; the first row is the heading row
//   Q: question  then  A: answer      a question that opens to show its answer
//   ~ text                            small print (a closing disclaimer)
//   \1. text                          a backslash first keeps the line as plain text (here: not a numbered list)
// Inside any line: **bold** and [link text](link).
import { esc } from './html.js';

// links may go to the website's own pages or to https:// addresses
const safeUrl = (u) =>
  /^(https?:\/\/|\/(?!\/)|#|[a-z0-9][\w.-]*\.html)/i.test(u) && !/^javascript:/i.test(u) ? u : null;

function parseInlineTokens(text) {
  const s = String(text ?? '');
  const tokens = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) tokens.push(s.slice(last, m.index));
    if (m[1] !== undefined) {
      tokens.push({ t: 'b', text: m[1] });
    } else {
      const url = safeUrl(m[3]);
      if (url) tokens.push({ t: 'a', label: m[2], href: url, external: /^https?:/i.test(url) });
      else tokens.push(m[0]);
    }
    last = re.lastIndex;
  }
  if (last < s.length) tokens.push(s.slice(last));
  return tokens;
}

function inlineHtml(text) {
  return parseInlineTokens(text)
    .map((tok) => {
      if (typeof tok === 'string') return esc(tok);
      if (tok.t === 'b') return `<b>${esc(tok.text)}</b>`;
      return `<a href="${esc(tok.href)}"${tok.external ? ' target="_blank" rel="noopener"' : ''}>${esc(tok.label)}</a>`;
    })
    .join('');
}

// photoUrl: the address of a photo uploaded on the admin panel, written in the text as ![alt](photo:<id>)
function parseStoryBlocks(text, { photoUrl = (id) => `/api/stories/photos/${id}` } = {}) {
  const blocks = [];
  let para = [];
  let list = null;
  let table = null;
  let faq = null;

  const flushPara = () => {
    if (para.length) {
      blocks.push({ t: 'p', text: para.join(' ') });
      para = [];
    }
  };
  const flushList = () => {
    if (list) {
      blocks.push({ t: list.tag, items: list.items });
      list = null;
    }
  };
  const flushTable = () => {
    if (!table) return;
    const [head, ...rows] = table;
    blocks.push({ t: 'table', head, rows });
    table = null;
  };
  const flushFaq = () => {
    if (faq) {
      blocks.push({ t: 'faq', q: faq.q, a: faq.a.join(' ') });
      faq = null;
    }
  };
  const flush = () => {
    flushPara();
    flushList();
    flushTable();
    flushFaq();
  };

  for (const raw of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    let m;
    if (!line) {
      flush();
      continue;
    }
    if (faq && (m = /^A:\s*(.*)$/.exec(line))) {
      faq.a.push(m[1]);
      continue;
    }
    if ((m = /^Q:\s*(.+)$/.exec(line))) {
      flush();
      faq = { q: m[1], a: [] };
      continue;
    }
    if (faq && faq.a.length) {
      faq.a.push(line);
      continue;
    }
    if ((m = /^#{2,3}\s+(.+)$/.exec(line))) {
      flush();
      blocks.push({ t: 'h2', text: m[1] });
    } else if ((m = /^=>\s*(.+?)\s*\|\s*(\S+)$/.exec(line))) {
      flush();
      const u = safeUrl(m[2]);
      if (u) {
        const last = blocks[blocks.length - 1];
        if (last?.t === 'callout') last.btn = { label: m[1], href: u };
        else blocks.push({ t: 'btn', label: m[1], href: u });
      }
    } else if ((m = /^>\s?(.*)$/.exec(line))) {
      flush();
      blocks.push({ t: 'callout', text: m[1] });
    } else if ((m = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(line))) {
      flush();
      const p = /^photo:(\d+)$/.exec(m[2]);
      const u = p ? photoUrl(p[1]) : safeUrl(m[2]);
      if (u) blocks.push({ t: 'photo', src: u, alt: m[1] });
    } else if ((m = /^\^\s*(.+)$/.exec(line))) {
      flush();
      const last = blocks[blocks.length - 1];
      if (last?.t === 'photo' && last.caption === undefined) last.caption = m[1];
      else blocks.push({ t: 'cap', text: m[1] });
    } else if (/^\|.*\|$/.test(line)) {
      flushPara();
      flushList();
      flushFaq();
      if (/^\|[\s|:-]+\|$/.test(line)) continue; // a |---|---| line under the heading row
      (table ||= []).push(
        line
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim())
      );
    } else if ((m = /^~\s*(.+)$/.exec(line))) {
      flush();
      blocks.push({ t: 'fine', text: m[1] });
    } else if ((m = /^[-*•]\s+(.+)$/.exec(line)) || (m = /^\d+[.)]\s+(.+)$/.exec(line))) {
      flushPara();
      flushTable();
      flushFaq();
      const tag = /^\d/.test(line) ? 'ol' : 'ul';
      if (list?.tag !== tag) {
        flushList();
        list = { tag, items: [] };
      }
      list.items.push(m[1]);
    } else {
      flushList();
      flushTable();
      para.push(line.replace(/^\\/, ''));
    }
  }
  flush();
  return blocks;
}

function storyHtml(text, opts) {
  return parseStoryBlocks(text, opts)
    .map((b) => {
      if (b.t === 'p') return `<p>${inlineHtml(b.text)}</p>`;
      if (b.t === 'h2') return `<h2>${inlineHtml(b.text)}</h2>`;
      if (b.t === 'ul' || b.t === 'ol') {
        return `<${b.t} class="st-list${b.t === 'ol' ? ' st-ol' : ''}">${b.items.map((i) => `<li>${inlineHtml(i)}</li>`).join('')}</${b.t}>`;
      }
      if (b.t === 'callout') {
        const btn = b.btn ? `<a class="pill" href="${esc(b.btn.href)}"><i aria-hidden="true">↗</i><b>${inlineHtml(b.btn.label)}</b></a>` : '';
        return `<aside class="st-callout"><p>${inlineHtml(b.text)}</p>${btn}</aside>`;
      }
      if (b.t === 'btn') return `<p><a class="pill" href="${esc(b.href)}"><i aria-hidden="true">↗</i><b>${inlineHtml(b.label)}</b></a></p>`;
      if (b.t === 'photo') {
        const cap = b.caption !== undefined ? `<figcaption>${inlineHtml(b.caption)}</figcaption>` : '';
        return `<figure class="st-photo"><img src="${esc(b.src)}" alt="${esc(b.alt)}" loading="lazy" decoding="async">${cap}</figure>`;
      }
      if (b.t === 'cap') return `<p class="st-cap">${inlineHtml(b.text)}</p>`;
      if (b.t === 'table') {
        return `<div class="st-table"><table><thead><tr>${b.head.map((c) => `<th>${inlineHtml(c)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${inlineHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      }
      if (b.t === 'faq') return `<details class="st-faq"><summary>${inlineHtml(b.q)}</summary><p>${inlineHtml(b.a)}</p></details>`;
      if (b.t === 'fine') return `<p class="st-fine">${inlineHtml(b.text)}</p>`;
      return '';
    })
    .join('');
}

// about 200 words a minute, at least 1
const readingMinutes = (text) => Math.max(1, Math.round(String(text ?? '').split(/\s+/).filter(Boolean).length / 200));

export { parseStoryBlocks, parseInlineTokens, storyHtml, readingMinutes };
