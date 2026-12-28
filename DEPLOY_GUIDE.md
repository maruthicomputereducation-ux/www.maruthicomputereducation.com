# Maruthi Computer Education Center ERP v5 — Supabase Setup & Deployment Guide

## 1. Security Warning
- **DO NOT** put your `sb_secret_...` key inside `config.js`, `app.js`, or any frontend HTML/JS file. Anyone visiting your website can view it.
- Only use the **Publishable Key** (`sb_publishable_mYqZzidaeQaIA43fpHgxDA_1qadT0dZ`), which is already pre-configured in `config.js`.

## 2. Supabase Backend Setup
1. Open your Supabase project dashboard.
2. Go to **SQL Editor** -> **New Query**.
3. Copy and paste the contents of `schema.sql` and click **Run**.
4. Go to **Project Settings** -> **API** and copy your **Project URL** (`https://xxxxxxxx.supabase.co`).

## 3. Connect Frontend to Backend
Option A (Permanent in code):
- Open `config.js` in Notepad and paste your Project URL inside `SUPABASE_URL: "https://xxxxxxxx.supabase.co"`.

Option B (From Admin ERP Dashboard):
- Login as Admin (`admin` / `admin123`).
- Click **Supabase / Cloud Sync** in the left sidebar (`data-tab="settings"`).
- Enter your **Supabase Project URL** (`#sbUrl`) and confirm your **Anon Public Key** (`#sbKey`).
- Click **Save & Connect Supabase**.
- Click **Pull Data from Supabase** to sync existing student records from the cloud.

## 4. Files Included
- `index.html` — Main ERP & Public Verification Portal (includes Supabase CDN script in `<head>`).
- `style.css` — Styling for ERP, ID Card, Marks Card & Certificate.
- `config.js` — Supabase URL & Publishable Key configuration.
- `app.js` — Complete ERP logic with localStorage + Supabase Cloud Sync.
- `schema.sql` — Database tables and RLS policies for Supabase.
- `DEPLOY_GUIDE.md` — This guide.
