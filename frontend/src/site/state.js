// Shared, mutable app state. Modules read and write through these objects
// (ES module imports are read-only bindings, so plain `let` exports would not work).

// product shot URLs keyed by product id (filled from features/products/product-images.js)
const thumbs = {};

// bag contents: product id -> quantity
const cart = new Map();


// live handles created during boot
// heroFlight: the hero tub's scroll flight down to the product story (features/hero/hero-jar.js); landed = it has arrived
const fresh = () => ({ heroApi:null, storyApi:null, lenis:null, benefitIdx:0, heroFlight:{ active:false, landed:false, flyingIdx:0 } });
const state = fresh();

// back to the start when the home page is left (site/home-runtime.js stop); the bag (cart) is kept
function resetState(){ Object.assign(state, fresh()); }

export { thumbs, cart, state, resetState };
