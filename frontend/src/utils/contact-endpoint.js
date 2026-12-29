// Where contact messages go: NEXT_PUBLIC_CONTACT_ENDPOINT, or the backend's /api/enquiries (used by the home page
// contact form and the account Contact us page). '' when neither is set.
export function contactEndpoint() {
  const custom = process.env.NEXT_PUBLIC_CONTACT_ENDPOINT;
  if (custom) return custom;
  const api = String(process.env.NEXT_PUBLIC_PAYMENT_API || '').trim().replace(/\/+$/, '');
  if (!api) return '';
  return `${/\/api$/.test(api) ? api : `${api}/api`}/enquiries`;
}
