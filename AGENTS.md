X-Manhwa membership is stored as a library classification flag because admins select titles individually and the premium page derives its catalog from that selection.
Route-specific social metadata uses a shared page-head helper to keep all content pages consistent without overriding leaf images.
- Admin-added scan sites live in a custom_sources table and use one generic Madara-style connector (custom-source.server.ts), so new sites need no code changes.
- Poseidon Scans parsing reads the serialized Next.js data (chapter list, ordered `images`/JSON-LD positions) rather than visible links or first-seen URLs, because the HTML lists only ~50 chapters and preloads pages out of order.
