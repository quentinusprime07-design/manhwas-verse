X-Manhwa membership is stored as a library classification flag because admins select titles individually and the premium page derives its catalog from that selection.
Route-specific social metadata uses a shared page-head helper to keep all content pages consistent without overriding leaf images.
- Admin-added scan sites live in a custom_sources table and use one generic Madara-style connector (custom-source.server.ts), so new sites need no code changes.
