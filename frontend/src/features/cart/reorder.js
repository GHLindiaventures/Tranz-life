// Reorders an existing order's active, in-stock items via a temporary checkout without modifying the saved bag.
import { toast } from '../../components/ui/toast.js';
import { canBuy, findProduct, isSoldOut, loadCatalogue } from '../products/catalogue.js';
import { beginCheckout } from './cart.js';
import { planReorder } from './reorder-plan.js';

async function buyAgain(items = []){
  await loadCatalogue();
  const plan = planReorder(items, { findProduct, isSoldOut, canBuy });
  if (!plan.adds.length){
    toast('These products are currently unavailable or sold out');
    return false;
  }

  const lines = plan.adds.map(({ id, qty }) => ({ id, qty }));
  const opened = await beginCheckout(lines, { temporary:true });
  if (!opened) return false;

  if (plan.skipped.length) toast('Checkout opened with available items. Unavailable or sold-out items were skipped.');
  else if (plan.capped) toast('Checkout quantities were adjusted to available stock limits');
  return true;
}

export { buyAgain };
