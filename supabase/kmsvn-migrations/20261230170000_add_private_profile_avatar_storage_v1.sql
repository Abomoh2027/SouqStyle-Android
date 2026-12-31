-- KMSVN production database migration
-- Private user avatar storage under <auth.uid()>/<random-file-name>.
-- Profile image reads are available only to the owner or authorized platform staff.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  false,
  3145728,
  ARRAY['image/jpeg','image/png','image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 3145728,
    allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];

DROP POLICY IF EXISTS avatars_read_owner_or_admin ON storage.objects;
CREATE POLICY avatars_read_owner_or_admin
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'avatars'
  AND array_length(storage.foldername(name), 1) = 1
  AND EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id::text = (storage.foldername(name))[1]
      AND NOT p.is_deleted
      AND (
        p.id = (SELECT auth.uid())
        OR private.is_admin()
        OR private.has_system_permission('accounts.view')
      )
  )
);

DROP POLICY IF EXISTS avatars_insert_owner ON storage.objects;
CREATE POLICY avatars_insert_owner
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars'
  AND array_length(storage.foldername(name), 1) = 1
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND NOT p.is_deleted
  )
);

DROP POLICY IF EXISTS avatars_update_owner ON storage.objects;
CREATE POLICY avatars_update_owner
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND array_length(storage.foldername(name), 1) = 1
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND NOT p.is_deleted
  )
)
WITH CHECK (
  bucket_id = 'avatars'
  AND array_length(storage.foldername(name), 1) = 1
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND NOT p.is_deleted
  )
);

DROP POLICY IF EXISTS avatars_delete_owner ON storage.objects;
CREATE POLICY avatars_delete_owner
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND array_length(storage.foldername(name), 1) = 1
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND NOT p.is_deleted
  )
);
