'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { policyRouteFromHash } from '../../utils/routes.js';

// /policies: opens Terms & Conditions, or the policy an old /policies#<key> link names
export default function PoliciesIndex() {
  const router = useRouter();
  useEffect(() => {
    router.replace(policyRouteFromHash(window.location.hash));
  }, [router]);
  return null;
}
