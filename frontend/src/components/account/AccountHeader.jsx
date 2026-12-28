'use client';
import Link from 'next/link';
import AccountMenu from './AccountMenu.jsx';
import BagButton from '../cart/BagButton.jsx';

// Top navigation bar for the Account page (matches Home/Subpage chrome + bag & account dropdown).
export default function AccountHeader() {
  return (
    <header className="nav" id="nav">
      <Link className="brand" href="/#home" aria-label="TranzLife Biosciences home">
        <span className="logo-em" aria-hidden="true" />
        <span className="logo-word" aria-hidden="true" />
      </Link>
      <nav className="nav-pills" aria-label="Main">
        <Link href="/#home">Home</Link>
        <Link href="/#products">Products</Link>
        <Link href="/#shop">Shop</Link>
      </nav>
      <div className="nav-act">
        <AccountMenu />
        <BagButton />
        <Link className="pill" href="/#shop">
          <i aria-hidden="true">↗</i>
          <b>Shop all</b>
        </Link>
      </div>
    </header>
  );
}
