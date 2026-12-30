-- ==============================================================================
-- AsiaFlix Prime - Complete Supabase PostgreSQL Database Schema
-- Run this script in the Supabase SQL Editor (Dashboard -> SQL Editor -> New Query -> Run)
-- ==============================================================================

-- 1. Enable pgcrypto extension for UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Clean Reset: Safely remove old/conflicting project tables if they exist
DROP TABLE IF EXISTS uploads CASCADE;
DROP TABLE IF EXISTS audio_versions CASCADE;
DROP TABLE IF EXISTS release_notifications CASCADE;
DROP TABLE IF EXISTS titles CASCADE;

-- ------------------------------------------------------------------------------
-- 3. Create 'titles' table (Dramas & Movies Master Catalog)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS titles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'K-Drama' CHECK (content_type IN ('K-Drama', 'C-Drama', 'Other Drama', 'Movie')),
  release_year INTEGER DEFAULT 2026,
  description TEXT,
  poster_url TEXT,
  backdrop_url TEXT,
  status TEXT DEFAULT 'Ongoing' CHECK (status IN ('Ongoing', 'Completed', 'Coming Soon', 'Released')),
  is_featured BOOLEAN DEFAULT FALSE,
  is_trending BOOLEAN DEFAULT FALSE,
  is_published BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast queries
CREATE INDEX IF NOT EXISTS idx_titles_published ON titles (is_published, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_titles_slug ON titles (slug);

-- ------------------------------------------------------------------------------
-- 4. Create 'audio_versions' table (Hindi Dubbed, Original / Eng Sub, etc.)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audio_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_id UUID NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  audio_type TEXT NOT NULL DEFAULT 'Hindi Dubbed',
  language_label TEXT,
  quality_label TEXT DEFAULT '1080p FHD',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audio_versions_title_id ON audio_versions (title_id);

-- ------------------------------------------------------------------------------
-- 5. Create 'uploads' table (Telegram Stream & Download Links / Episodes)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_id UUID NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
  audio_version_id UUID REFERENCES audio_versions(id) ON DELETE SET NULL,
  upload_format TEXT DEFAULT 'complete_series' CHECK (upload_format IN ('complete_series', 'single_episode', 'merged_episodes')),
  display_label TEXT,
  telegram_url TEXT NOT NULL,
  episode_number INTEGER,
  episode_start INTEGER,
  episode_end INTEGER,
  sort_order INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_uploads_title_id ON uploads (title_id);

-- ------------------------------------------------------------------------------
-- 6. Create 'release_notifications' table (Alerts & Announcements)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS release_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_id UUID REFERENCES titles(id) ON DELETE SET NULL,
  heading TEXT NOT NULL,
  message TEXT,
  is_published BOOLEAN DEFAULT TRUE,
  published_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_published ON release_notifications (is_published, created_at DESC);

-- ------------------------------------------------------------------------------
-- 6B. Create 'app_install_events' table (PWA / Standalone Install Analytics)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_install_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_install_id TEXT UNIQUE NOT NULL,
  platform TEXT,
  user_agent TEXT,
  installed_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_install_events_installed_at ON app_install_events (installed_at DESC);

-- ------------------------------------------------------------------------------
-- 6C. Create 'poster_mirror_cache' table (Permanent ImgBB-Proof Poster Mirror Vault)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS poster_mirror_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_url TEXT UNIQUE NOT NULL,
  permanent_url TEXT NOT NULL,
  content_type TEXT DEFAULT 'image/jpeg',
  byte_size INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_poster_mirror_cache_source ON poster_mirror_cache (source_url);

-- ------------------------------------------------------------------------------
-- 7. Configure Row Level Security (RLS) & Access Policies
-- ------------------------------------------------------------------------------
ALTER TABLE titles ENABLE ROW LEVEL SECURITY;
ALTER TABLE audio_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE release_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_install_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE poster_mirror_cache ENABLE ROW LEVEL SECURITY;

-- Allow everyone (anon and authenticated users) to read published titles
DROP POLICY IF EXISTS "Public read titles" ON titles;
CREATE POLICY "Public read titles" ON titles
  FOR SELECT USING (is_published = TRUE);

-- Allow Admin & Seeder to insert/update titles
DROP POLICY IF EXISTS "Allow write titles" ON titles;
CREATE POLICY "Allow write titles" ON titles
  FOR ALL USING (TRUE) WITH CHECK (TRUE);

-- Audio versions policies
DROP POLICY IF EXISTS "Public read audio_versions" ON audio_versions;
CREATE POLICY "Public read audio_versions" ON audio_versions
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Allow write audio_versions" ON audio_versions;
CREATE POLICY "Allow write audio_versions" ON audio_versions
  FOR ALL USING (TRUE) WITH CHECK (TRUE);

-- Uploads policies
DROP POLICY IF EXISTS "Public read uploads" ON uploads;
CREATE POLICY "Public read uploads" ON uploads
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Allow write uploads" ON uploads;
CREATE POLICY "Allow write uploads" ON uploads
  FOR ALL USING (TRUE) WITH CHECK (TRUE);

-- Notifications policies
DROP POLICY IF EXISTS "Public read release_notifications" ON release_notifications;
CREATE POLICY "Public read release_notifications" ON release_notifications
  FOR SELECT USING (is_published = TRUE);

DROP POLICY IF EXISTS "Allow write release_notifications" ON release_notifications;
CREATE POLICY "Allow write release_notifications" ON release_notifications
  FOR ALL USING (TRUE) WITH CHECK (TRUE);

-- App install analytics policies
DROP POLICY IF EXISTS "Allow read app_install_events" ON app_install_events;
CREATE POLICY "Allow read app_install_events" ON app_install_events
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Allow write app_install_events" ON app_install_events;
CREATE POLICY "Allow write app_install_events" ON app_install_events
  FOR ALL USING (TRUE) WITH CHECK (TRUE);

-- Poster mirror cache policies
DROP POLICY IF EXISTS "Public read poster_mirror_cache" ON poster_mirror_cache;
CREATE POLICY "Public read poster_mirror_cache" ON poster_mirror_cache
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Allow write poster_mirror_cache" ON poster_mirror_cache;
CREATE POLICY "Allow write poster_mirror_cache" ON poster_mirror_cache
  FOR ALL USING (TRUE) WITH CHECK (TRUE);

-- ------------------------------------------------------------------------------
-- 7B. Supabase Storage Bucket ('media-posters') for Permanent Poster & Banner Vault
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('media-posters', 'media-posters', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DROP POLICY IF EXISTS "Public read media-posters" ON storage.objects;
CREATE POLICY "Public read media-posters" ON storage.objects
  FOR SELECT USING (bucket_id = 'media-posters');

DROP POLICY IF EXISTS "Allow upload media-posters" ON storage.objects;
CREATE POLICY "Allow upload media-posters" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'media-posters');

DROP POLICY IF EXISTS "Allow update media-posters" ON storage.objects;
CREATE POLICY "Allow update media-posters" ON storage.objects
  FOR UPDATE USING (bucket_id = 'media-posters') WITH CHECK (bucket_id = 'media-posters');

-- ------------------------------------------------------------------------------
-- 8. Explicit Role Privileges (CRITICAL: Grants API access to anon and authenticated roles)
-- ------------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.titles TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.audio_versions TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.uploads TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.release_notifications TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.app_install_events TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.poster_mirror_cache TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 6D. Create 'app_users' table (Registered Users & Real Device Directory)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT UNIQUE NOT NULL,
  device_install_id TEXT,
  email TEXT,
  username TEXT,
  first_name TEXT,
  last_name TEXT,
  name TEXT,
  dob TEXT,
  avatar TEXT,
  platform TEXT,
  is_installed BOOLEAN DEFAULT FALSE,
  total_watch_minutes INTEGER DEFAULT 0,
  last_active_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_users_last_active ON app_users (last_active_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_users_email ON app_users (email);
CREATE INDEX IF NOT EXISTS idx_app_users_device_id ON app_users (device_install_id);

ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read app_users" ON app_users;
CREATE POLICY "Allow read app_users" ON app_users
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Allow write app_users" ON app_users;
CREATE POLICY "Allow write app_users" ON app_users
  FOR ALL USING (TRUE) WITH CHECK (TRUE);

-- ------------------------------------------------------------------------------
-- 6E. Create 'user_activity_logs' table (Activity & Policy Violations Audit Log)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS user_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT,
  device_install_id TEXT,
  activity_type TEXT NOT NULL,
  severity TEXT DEFAULT 'info',
  device_name TEXT,
  user_name TEXT,
  email TEXT,
  title TEXT,
  episode_label TEXT,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_activity_logs_user ON user_activity_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_logs_device ON user_activity_logs (device_install_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_logs_type ON user_activity_logs (activity_type, created_at DESC);

ALTER TABLE user_activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read user_activity_logs" ON user_activity_logs;
CREATE POLICY "Allow read user_activity_logs" ON user_activity_logs
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Allow write user_activity_logs" ON user_activity_logs;
CREATE POLICY "Allow write user_activity_logs" ON user_activity_logs
  FOR ALL USING (TRUE) WITH CHECK (TRUE);

GRANT ALL ON TABLE public.app_users TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.user_activity_logs TO anon, authenticated, service_role;

-- ==============================================================================
-- DONE! Your Supabase database & Storage Vault are now 100% ready for AsiaFlix Prime!
-- Next step: Open Admin Studio -> Database Sync -> Click "Sync Master Catalog"
-- ==============================================================================
