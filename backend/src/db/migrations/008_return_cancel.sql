-- Version 8: allow customers to cancel a pending or approved return / replacement request before pickup or shipment.
ALTER TABLE return_requests DROP CONSTRAINT IF EXISTS return_requests_status_check;
ALTER TABLE return_requests ADD CONSTRAINT return_requests_status_check
  CHECK (status IN ('requested', 'approved', 'rejected', 'shipped', 'completed', 'cancelled'));

