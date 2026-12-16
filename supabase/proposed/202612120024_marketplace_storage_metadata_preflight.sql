-- Apply only after marketplace Storage access migration 202612120023.
-- Managed Storage runs a read-only object metadata check before serving bytes.
-- Both operations retain the exact bucket, object and entitlement predicate.
alter policy market_read_fence on storage.objects
  using (bucket_id <> 'lessonlatch-marketplace' or
    (storage.allow_any_operation(array[
      'storage.object.get_authenticated',
      'object.get_authenticated_info'
    ]) and lessonlatch.market_storage_read(name)));
