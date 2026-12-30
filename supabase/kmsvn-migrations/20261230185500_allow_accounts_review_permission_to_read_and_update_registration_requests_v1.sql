DROP POLICY IF EXISTS req_admin_select ON public.account_requests;
CREATE POLICY req_admin_select
ON public.account_requests
FOR SELECT
TO authenticated
USING (
  private.is_admin()
  OR private.has_system_permission('accounts.review')
);

DROP POLICY IF EXISTS req_admin_update ON public.account_requests;
CREATE POLICY req_admin_update
ON public.account_requests
FOR UPDATE
TO authenticated
USING (
  private.is_admin()
  OR private.has_system_permission('accounts.review')
)
WITH CHECK (
  private.is_admin()
  OR private.has_system_permission('accounts.review')
);

DROP POLICY IF EXISTS req_admin_delete ON public.account_requests;
CREATE POLICY req_admin_delete
ON public.account_requests
FOR DELETE
TO authenticated
USING (private.is_admin());
