'use client';
import dynamic from 'next/dynamic';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { getLoginServerSnapshot, getLoginSnapshot, subscribeLogin } from '../../features/account/login-dialog.js';
import { getCartServerSnapshot, getCartSnapshot, subscribeCart } from '../../features/cart/cart.js';
import {
  getCheckoutServerSnapshot,
  getCheckoutSnapshot,
  subscribeCheckout
} from '../../features/checkout/checkout-store.js';
import {
  getLightboxServerSnapshot,
  getLightboxSnapshot,
  subscribeLightbox
} from './lightbox-store.js';
import CartDrawer from '../cart/CartDrawer.jsx';
import MiniBag from '../cart/MiniBag.jsx';
import ToastHost from './ToastHost.jsx';

const LoginDialog = dynamic(() => import('../account/LoginDialog.jsx'), { ssr: false });
const CheckoutDialog = dynamic(() => import('../checkout/CheckoutDialog.jsx'), { ssr: false });
const LightboxModal = dynamic(() => import('./LightboxModal.jsx'), { ssr: false });

// Shared React commerce chrome: slide-out bag drawer, mini-bag bar, lazy-loaded login/checkout/lightbox modals, and toast.
export default function BagDrawerShell() {
  const loginOpen = useSyncExternalStore(subscribeLogin, getLoginSnapshot, getLoginServerSnapshot).isOpen;
  const coOpen = useSyncExternalStore(subscribeCheckout, getCheckoutSnapshot, getCheckoutServerSnapshot).isOpen;
  const lbOpen = useSyncExternalStore(subscribeLightbox, getLightboxSnapshot, getLightboxServerSnapshot).isOpen;
  const bagOpen = useSyncExternalStore(subscribeCart, getCartSnapshot, getCartServerSnapshot).bagOpen;

  const [mountLogin, setMountLogin] = useState(false);
  const [mountCheckout, setMountCheckout] = useState(false);
  const [mountLightbox, setMountLightbox] = useState(false);

  useEffect(() => {
    if (loginOpen) setMountLogin(true);
  }, [loginOpen]);

  useEffect(() => {
    if (coOpen) setMountCheckout(true);
  }, [coOpen]);

  useEffect(() => {
    if (lbOpen) setMountLightbox(true);
  }, [lbOpen]);

  useEffect(() => {
    if (bagOpen && !mountCheckout) import('../checkout/CheckoutDialog.jsx').catch(() => {});
  }, [bagOpen, mountCheckout]);

  return (
    <>
      <CartDrawer />
      <MiniBag />
      {mountLogin && <LoginDialog />}
      {mountCheckout && <CheckoutDialog />}
      {mountLightbox && <LightboxModal />}
      <ToastHost />
    </>
  );
}
