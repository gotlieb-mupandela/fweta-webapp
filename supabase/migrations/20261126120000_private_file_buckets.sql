-- Approved by Gotlieb and applied to the live Fweta project on 2026-11-26.
--
-- Private Storage buckets for files the app used to write to the server disk.
-- On Vercel that disk is wiped between requests, so view-proof screenshots and
-- UGC deliveries were lost. Nothing here changes app data.
--
-- The Next.js server uploads and downloads with the service role, which bypasses
-- Storage RLS. There is no policy for anon or authenticated, so those roles cannot
-- read or write these objects. Users see a file only through /api/view-screenshots/[name]
-- or /api/ugc/[name] after a session check.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'view-screenshots',
    'view-screenshots',
    false,
    2097152,
    array['image/png', 'image/jpeg', 'image/webp']::text[]
  ),
  (
    'ugc-files',
    'ugc-files',
    false,
    41943040,
    array['video/mp4', 'video/webm', 'video/quicktime', 'image/png', 'image/jpeg', 'image/webp']::text[]
  )
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
