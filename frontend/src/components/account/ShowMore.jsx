'use client';
import { useState } from 'react';

// Long lists on the account pages (My Orders, Notifications): ten at a time, and "Show more" adds the next ten.
const STEP = 10;
const opened = {}; // how far each list was opened, so coming back from an order finds the list as it was left

export function useShown(key) {
  const [shown, setShown] = useState(opened[key] || STEP);
  const set = (n) => {
    opened[key] = n;
    setShown(n);
  };
  return { shown, more: () => set(shown + STEP), reset: () => set(STEP) };
}

export function ShowMore({ shown, total, onMore, what }) {
  if (total <= shown) return null;
  return (
    <div className="ac-showmore">
      <span>
        Showing {shown} of {total} {what}
      </span>
      <button className="ac-btn ghost" type="button" onClick={onMore}>
        Show more
      </button>
    </div>
  );
}
