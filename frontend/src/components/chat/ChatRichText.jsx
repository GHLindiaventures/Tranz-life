'use client';
import { Fragment } from 'react';
import { parseRichBlocks } from '../../features/chat/chat-helpers.js';
import SiteLink from '../ui/SiteLink.jsx';

function InlineTokens({ tokens }) {
  return tokens.map((tok, idx) => {
    if (tok.kind === 'link') {
      const external = !tok.href.startsWith('mailto:') && !tok.href.startsWith('tel:');
      return (
        <SiteLink
          key={idx}
          href={tok.href}
          target={external ? '_blank' : undefined}
          rel={external ? 'noopener' : undefined}
        >
          {tok.text}
        </SiteLink>
      );
    }
    if (tok.kind === 'strong') {
      return (
        <strong key={idx}>
          {tok.children ? <InlineTokens tokens={tok.children} /> : tok.text}
        </strong>
      );
    }
    if (tok.kind === 'em') {
      return (
        <em key={idx}>
          {tok.children ? <InlineTokens tokens={tok.children} /> : tok.text}
        </em>
      );
    }
    return <Fragment key={idx}>{tok.text}</Fragment>;
  });
}

export default function ChatRichText({ text }) {
  const blocks = parseRichBlocks(text);
  return blocks.map((block, bIdx) => {
    if (block.type === 'p') {
      return (
        <p key={bIdx}>
          {block.lines.map((lineTokens, lIdx) => (
            <Fragment key={lIdx}>
              {lIdx > 0 && <br />}
              <InlineTokens tokens={lineTokens} />
            </Fragment>
          ))}
        </p>
      );
    }
    const ListTag = block.type === 'ol' ? 'ol' : 'ul';
    return (
      <ListTag key={bIdx}>
        {block.items.map((itemTokens, iIdx) => (
          <li key={iIdx}>
            <InlineTokens tokens={itemTokens} />
          </li>
        ))}
      </ListTag>
    );
  });
}
