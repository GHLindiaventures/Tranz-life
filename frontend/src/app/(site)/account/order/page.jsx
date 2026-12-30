import { Suspense } from 'react';
import { OrderPage } from '../../../../components/account/AccountViews.jsx';

export const metadata = { title: 'Order details | TranzLife Biosciences' };

// /account/order?ref=<order ref> (the order is read from the address, so the page waits for it in the browser)
export default function Page() {
  return (
    <Suspense fallback={<p className="ac-loading" role="status">Loading the order…</p>}>
      <OrderPage />
    </Suspense>
  );
}
