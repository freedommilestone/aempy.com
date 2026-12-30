-- New private bucket for existing paid-comment attachments. No client policies.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values ('aempy-private-media','aempy-private-media',false,4000000,array['application/octet-stream']);
