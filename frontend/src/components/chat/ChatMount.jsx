'use client';
import dynamic from 'next/dynamic';

// Lazy client-only mount so customer pages statically export cleanly and hydrate fast without SSR storage mismatch.
const ChatWidget = dynamic(() => import('./ChatWidget.jsx'), { ssr: false });

export default function ChatMount() {
  return <ChatWidget />;
}
