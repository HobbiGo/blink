-- BLIN9 interactive Live, creator discovery, and account activity.
-- Additive Preview migration; does not alter existing gift ledger/events.
CREATE TABLE IF NOT EXISTS public.blin9_live_polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.blin9_live_rooms(id) ON DELETE CASCADE,
  host_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  question varchar(240) NOT NULL,
  options jsonb NOT NULL CHECK (jsonb_typeof(options) = 'array' AND jsonb_array_length(options) BETWEEN 2 AND 6),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE INDEX IF NOT EXISTS blin9_live_polls_room_active_idx ON public.blin9_live_polls(room_id, is_active, created_at DESC);
CREATE TABLE IF NOT EXISTS public.blin9_live_poll_votes (
  poll_id uuid NOT NULL REFERENCES public.blin9_live_polls(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  option_index smallint NOT NULL CHECK (option_index BETWEEN 0 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id)
);
CREATE TABLE IF NOT EXISTS public.blin9_live_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.blin9_live_rooms(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  question varchar(500) NOT NULL,
  is_answered boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS blin9_live_questions_room_created_idx ON public.blin9_live_questions(room_id, created_at DESC);

ALTER TABLE public.blin9_live_rooms ADD COLUMN IF NOT EXISTS gift_goal_points integer NOT NULL DEFAULT 1000 CHECK (gift_goal_points BETWEEN 100 AND 10000000);
