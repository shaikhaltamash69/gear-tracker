-- One offline client event may contain several item scans. Deduplicate a retry
-- per item within that event, instead of rejecting the second item outright.
ALTER TABLE scan_log
  DROP CONSTRAINT scan_log_client_event_id_key;
--> statement-breakpoint
CREATE UNIQUE INDEX scan_log_client_event_item_key
  ON scan_log (client_event_id, item_id);
