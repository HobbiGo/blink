-- Keep the Live room lifecycle states used by the API.
-- Preview schema migration; starting is required before LiveKit connection activates a room.
ALTER TABLE public.blin9_live_rooms
  DROP CONSTRAINT IF EXISTS blin9_live_rooms_status_check;

ALTER TABLE public.blin9_live_rooms
  ADD CONSTRAINT blin9_live_rooms_status_check
  CHECK (status IN ('starting', 'live', 'ended'));
