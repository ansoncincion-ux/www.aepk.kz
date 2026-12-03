# AEPPK CMS setup

The college website is a static HTML/CSS/JavaScript site. News, specialties, trilingual site text, media metadata, and uploaded images are stored in Supabase so updates are shared with every visitor and device.

## 1. Configure Supabase Auth and schema

1. Create a Supabase project and keep its database password private.
2. In **Authentication → Providers / Sign In**, enable **Google**, add the Google OAuth Client ID and Secret, and configure the authorized redirect URI supplied by Supabase. Disable public email sign-ups if password login will not be used.
3. Set the Auth site URL and redirect URLs for the deployed website.
4. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor. It creates/updates the news, administrator, specialties, site settings, and media tables; RLS policies; indexes; Realtime publication membership; and the public `news-images` and `media-assets` buckets.
5. In **Authentication → Users**, invite an administrator, copy its UUID, and grant the CMS role from the SQL Editor:

```sql
insert into public.admin_allowlist (email)
values ('ansoncincion@gmail.com')
on conflict (email) do nothing;

insert into public.admin_users (user_id)
select id from auth.users where email = 'ansoncincion@gmail.com'
on conflict (user_id) do nothing;
```

The Google email address is not stored or trusted by itself. The Supabase OAuth user is granted access only after the matching UUID is added to `public.admin_users`. Do not add an email or password to `supabase-config.js`; it must contain only the project URL and public anon/publishable key.

Only an authenticated user present in `admin_users` can write CMS content or upload/delete images. The browser never uses a `service_role` or secret key.

## 2. Add public project configuration

[`supabase-config.js`](./supabase-config.js) intentionally contains blank placeholders. Set the project's URL and public **anon** or **publishable** key before testing or deploying:

```js
window.AEPPK_SUPABASE_CONFIG = {
  url: "https://YOUR-PROJECT.supabase.co",
  anonKey: "YOUR-PUBLIC-ANON-OR-PUBLISHABLE-KEY"
};
```

Do not put a `service_role` key in this file or any browser code. RLS protects writes. If either placeholder is blank, the public site keeps its bundled static content and the admin panel displays a configuration notice with login disabled.

## 3. Use the CMS

Sign in at `/admin.html` with an invited, authorized account. The tabs provide:

- **News:** create, edit, publish/unpublish and delete news in Kazakh, Russian and English. New stories require an image; images are uploaded to `news-images`.
- **College information:** edit hero, college and director text in all three languages. Known settings are applied to matching `data-site-setting` elements on the homepage.
- **Specialties:** create, edit, sort, publish/unpublish and delete trilingual specialty cards. Published records replace the homepage's static grid; that grid remains visible as a fallback if no CMS specialties are available.
- **Photos/media:** upload JPG, PNG, WebP or AVIF images up to 5 MB, copy their public URL, or delete them.
- **Sections/settings:** create, edit and delete additional trilingual `site_settings` text values. To display a custom setting on the homepage, bind its key to a `data-site-setting="your_key"` element.

## 4. Publish for Google search

Before Google can index the website, deploy these files at the domain and confirm `https://www.aepk.kz/robots.txt` and `https://www.aepk.kz/sitemap.xml` return successfully.

At the domain/DNS provider, create:

- an `A` or `ALIAS/ANAME` record for the apex `aepk.kz` pointing to the web host;
- a `CNAME` record for `www` pointing to the public host name, or equivalent records supplied by the host;
- a `CAA` record for `letsencrypt.org` only if needed by the certificate issuer;
- redirect `https://aepk.kz/*` to `https://www.aepk.kz/*` and serve the site only over HTTPS.

Then submit the property and sitemap in Google Search Console:

1. Open Search Console and verify `https://www.aepk.kz/` using DNS or HTML verification.
2. Submit `https://www.aepk.kz/sitemap.xml` under **Sitemaps**.
3. Use **URL Inspection** for `https://www.aepk.kz/` and request indexing.
4. Add `aepk.kz` and `www.aepk.kz` as preferred variants only after redirects are confirmed.

Indexing normally takes from several days to several weeks and cannot be forced; do not submit fake DNS or verification data.

## 5. Deploy and verify

Serve the site over HTTPS (or localhost while developing); module scripts do not work from `file://`. Deploy `index.html`, `admin.html`, `admin.js`, `admin.css`, `script.js`, `styles.css`, `supabase-config.js`, and `assets` together. Confirm an invited admin can manage all tabs, public visitors only see published news/specialties, image uploads and deletes work, and the website falls back to its bundled content when the config is blank or public data is unavailable.