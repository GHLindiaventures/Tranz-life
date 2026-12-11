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
const safeUrl = u => /^(https?:\/\/|\/(?!\/)|#|[a-z0-9][\w.-]*\.html)/i.test(u) && !/^javascript:/i.test(u) ? u : null;

function inline(t){
  return esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
      const u = safeUrl(url.replace(/&amp;/g, '&'));
      return u ? `<a href="${esc(u)}"${/^https?:/i.test(u) ? ' target="_blank" rel="noopener"' : ''}>${label}</a>` : m;
    });
}

// photoUrl: the address of a photo uploaded on the admin panel, written in the text as ![alt](photo:<id>)
function storyHtml(text, { photoUrl = id => `/api/stories/photos/${id}` } = {}){
  const out = [];
  let para = [], list = null, table = null, faq = null;
  const flushPara = () => { if (para.length){ out.push(`<p>${inline(para.join(' '))}</p>`); para = []; } };
  const flushList = () => {
    if (list){ out.push(`<${list.tag} class="st-list${list.tag === 'ol' ? ' st-ol' : ''}">${list.items.map(i => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`); list = null; }
  };
  const flushTable = () => {
    if (!table) return;
    const [head, ...rows] = table;
    out.push(`<div class="st-table"><table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    table = null;
  };
  const flushFaq = () => { if (faq){ out.push(`<details class="st-faq"><summary>${inline(faq.q)}</summary><p>${inline(faq.a.join(' '))}</p></details>`); faq = null; } };
  const flush = () => { flushPara(); flushList(); flushTable(); flushFaq(); };

  for (const raw of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')){
    const line = raw.trim();
    let m;
    if (!line){ flush(); continue; }
    if (faq && (m = /^A:\s*(.*)$/.exec(line))){ faq.a.push(m[1]); continue; }
    if ((m = /^Q:\s*(.+)$/.exec(line))){ flush(); faq = { q:m[1], a:[] }; continue; }
    if (faq && faq.a.length){ faq.a.push(line); continue; }
    if ((m = /^#{2,3}\s+(.+)$/.exec(line))){ flush(); out.push(`<h2>${inline(m[1])}</h2>`); }
    else if ((m = /^=>\s*(.+?)\s*\|\s*(\S+)$/.exec(line))){
      flush();
      const u = safeUrl(m[2]);
      const btn = u ? `<a class="pill" href="${esc(u)}"><i aria-hidden="true">↗</i><b>${inline(m[1])}</b></a>` : '';
      const last = out.length - 1;
      if (btn && last >= 0 && out[last].startsWith('<aside class="st-callout">')) out[last] = out[last].replace(/<\/aside>$/, `${btn}</aside>`);
      else if (btn) out.push(`<p>${btn}</p>`);
    }
    else if ((m = /^>\s?(.*)$/.exec(line))){ flush(); out.push(`<aside class="st-callout"><p>${inline(m[1])}</p></aside>`); }
    else if ((m = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(line))){
      flush();
      const p = /^photo:(\d+)$/.exec(m[2]);
      const u = p ? photoUrl(p[1]) : safeUrl(m[2]);
      if (u) out.push(`<figure class="st-photo"><img src="${esc(u)}" alt="${esc(m[1])}" loading="lazy" decoding="async"></figure>`);
    }
    else if ((m = /^\^\s*(.+)$/.exec(line))){
      flush();
      const last = out.length - 1;
      if (last >= 0 && /^<figure class="st-photo">.*<\/figure>$/.test(out[last]) && !out[last].includes('<figcaption>')) out[last] = out[last].replace(/<\/figure>$/, `<figcaption>${inline(m[1])}</figcaption></figure>`);
      else out.push(`<p class="st-cap">${inline(m[1])}</p>`);
    }
    else if (/^\|.*\|$/.test(line)){
      flushPara(); flushList(); flushFaq();
      if (/^\|[\s|:-]+\|$/.test(line)) continue;   // a |---|---| line under the heading row
      (table ||= []).push(line.slice(1, -1).split('|').map(c => c.trim()));
    }
    else if ((m = /^~\s*(.+)$/.exec(line))){ flush(); out.push(`<p class="st-fine">${inline(m[1])}</p>`); }
    else if ((m = /^[-*•]\s+(.+)$/.exec(line)) || (m = /^\d+[.)]\s+(.+)$/.exec(line))){
      flushPara(); flushTable(); flushFaq();
      const tag = /^\d/.test(line) ? 'ol' : 'ul';
      if (list?.tag !== tag){ flushList(); list = { tag, items:[] }; }
      list.items.push(m[1]);
    }
    else { flushList(); flushTable(); para.push(line.replace(/^\\/, '')); }
  }
  flush();
  return out.join('');
}

// about 200 words a minute, at least 1
const readingMinutes = text => Math.max(1, Math.round(String(text ?? '').split(/\s+/).filter(Boolean).length / 200));

export { storyHtml, readingMinutes };
