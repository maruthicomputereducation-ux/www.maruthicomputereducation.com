# Maruthi Computer Education Center - ERP (GitHub Pages + Supabase)

## Folder Structure
- `index.html`, `style.css`, `app.js`, `config.js` - Frontend files (GitHub Pages ready)
- `.nojekyll` - Ensures GitHub Pages serves all files cleanly
- `assets/` - Default placeholder SVG images for Home Page CMS
- `supabase/schema.sql` & `schema.sql` - Complete Supabase backend SQL schema (tables + RLS policies + Realtime)

## 1. Supabase Setup (Backend)
1. Open your Supabase project -> **SQL Editor**.
2. Copy and run `schema.sql` (or `supabase/schema.sql`).
3. Go to **Storage** and create a **Public** bucket named `branding` (for logo and Home Page CMS uploads).
4. Check `config.js` and verify `SUPABASE_URL` and `SUPABASE_ANON_KEY` match your project.

## 2. GitHub Pages Setup (Frontend)
1. Upload all files from this ZIP to your GitHub repository root.
2. Go to **Settings -> Pages -> Build and deployment -> Source: Deploy from a branch**.
3. Select branch `main` and folder `/ (root)`, then click **Save**.
4. Your website will be live at `https://<username>.github.io/<repo-name>/`.
