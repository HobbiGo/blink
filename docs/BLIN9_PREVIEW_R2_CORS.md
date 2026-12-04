# BLIN9 Preview — Cloudflare R2 CORS

The Feed uploads directly from the browser to a presigned Cloudflare R2 URL. The Next.js API prepares the upload and verifies the object, but the browser's PUT request is subject to the bucket's CORS policy.

In Cloudflare Dashboard, open R2 Object Storage, select the BLIN9 Preview bucket, then Settings → CORS Policy. Add this policy:

```json
[
  {
    "AllowedOrigins": ["https://blink-git-feature-finalize-blin9-modules-orbiss.vercel.app"],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

Save, wait briefly, then test JPG/PNG and MP4 uploads from the Preview URL. Keep the bucket private. Do not use broad wildcard origins. If the Preview alias changes, add its exact HTTPS origin. Text-only posts do not require this policy; if those still fail, inspect the /api/feed response and Preview database account settings.