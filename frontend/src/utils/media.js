// User preferences read once at start (reduced motion).
// (false on the server build, which loads this file too)
const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export { reduce };
