-- Customer review reporting and moderation workflow.
-- Reports are stored privately and accessed only through the permission-checked anqah-api server.
CREATE TABLE public.review_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('spam','offensive','irrelevant','fake','other')),
  details text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','actioned','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  CONSTRAINT review_reports_details_length CHECK (details IS NULL OR char_length(details) <= 500),
  CONSTRAINT review_reports_one_per_user UNIQUE (review_id, reporter_id)
);

CREATE INDEX review_reports_status_created_at_idx
  ON public.review_reports (status, created_at DESC);

CREATE INDEX review_reports_review_status_idx
  ON public.review_reports (review_id, status);

ALTER TABLE public.review_reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.review_reports FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.review_reports TO service_role;

COMMENT ON TABLE public.review_reports IS
  'Customer reports about product reviews. Private to the application server; no direct Data API access.';
