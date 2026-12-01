-- =====================================================================
-- 08. SMALLER PHOTO LIMIT
-- The app now compresses every photo to WebP before uploading: at most
-- about 250 KB for a product photo and 200 KB for a chat photo. The
-- storage limit drops to 1 MB to match, so nobody can bypass the app and
-- fill the storage with large files.
-- =====================================================================
update storage.buckets set file_size_limit = 1048576
where id in ('product-images', 'chat-images');
