'use client';
import AccountMenu from './AccountMenu.jsx';
import BagButton from '../cart/BagButton.jsx';

// Top navigation bar for the Account page (matches Home/Subpage chrome + bag & account dropdown).
export default function AccountHeader() {
  return (
    <header className="nav" id="nav">
      <a className="brand" href="index.html#home" aria-label="TranzLife Biosciences home">
        <span className="logo-em" aria-hidden="true" />
        <span className="logo-word" aria-hidden="true" />
      </a>
      <nav className="nav-pills" aria-label="Main">
        <a href="index.html#home">Home</a>
        <a href="index.html#products">Products</a>
        <a href="index.html#shop">Shop</a>
      </nav>
      <div className="nav-act">
        <AccountMenu />
        <BagButton />
        <a className="pill" href="index.html#shop">
          <i aria-hidden="true">↗</i>
          <b>Shop all</b>
        </a>
      </div>
    </header>
  );
}
