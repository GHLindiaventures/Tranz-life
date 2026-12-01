-- Version 4: stores the highest order_events id each customer has marked as read.
ALTER TABLE customers ADD COLUMN notifications_read_id bigint NOT NULL DEFAULT 0;
