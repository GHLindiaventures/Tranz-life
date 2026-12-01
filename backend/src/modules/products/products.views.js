// What each audience sees of a product (products.repo.js gives whole products).

// how the stock looks on the admin panel: untracked (not counted yet), oversold (below 0), out, low or ok
function stockStatus(p){
  if (!p.trackStock) return 'untracked';
  if (p.stock < 0) return 'oversold';
  if (p.available <= 0) return 'out';
  if (p.available <= p.lowStockAt) return 'low';
  return 'ok';
}

// the website: what is on sale, at what price, and how many can be bought. The exact stock stays private: available
// never goes above the most a customer may order of one product (maxQty).
function shopView(p, maxQty){
  const available = p.trackStock ? Math.max(0, Math.min(p.available, maxQty)) : maxQty;
  return {
    id:p.id, name:p.name, short:p.shortName, category:p.category, tag:p.tag, price:p.price, size:p.size,
    description:p.description, ingredients:p.ingredients, directions:p.directions, builtIn:p.builtIn,
    imageVersion:p.imageVersion, available, soldOut:available === 0
  };
}

// the admin panel: everything
function adminProductView(p){
  return { ...p, stockStatus:stockStatus(p), hasImage:p.imageVersion !== null };
}

export { shopView, adminProductView, stockStatus };
