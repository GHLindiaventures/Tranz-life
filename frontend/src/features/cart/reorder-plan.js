// Pure planner for Buy Again: collects active, in-stock order items into cart up to per-product stock/order limits.
function planReorder(items = [], { findProduct, isSoldOut, canBuy, existingQty = () => 0 }){
  const adds = [], skipped = [];
  let capped = false, alreadyMaxed = false;
  for (const item of items){
    const id = String(item?.id ?? ''), want = Math.max(1, Number(item?.qty) || 1);
    const p = findProduct(id);
    if (!p || isSoldOut(id)){ skipped.push(item?.name || id); continue; }
    const max = canBuy(id), current = existingQty(id);
    const next = Math.min(max, current + want);
    if (next > current){
      adds.push({ id, name:p.name, qty:next });
      if (next < current + want) capped = true;
    } else {
      alreadyMaxed = true;
    }
  }
  return { adds, skipped, capped, alreadyMaxed };
}

export { planReorder };
