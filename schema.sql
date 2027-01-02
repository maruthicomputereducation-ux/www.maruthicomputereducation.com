-- Additional tables referenced by app.js for full ERP sync
CREATE TABLE IF NOT EXISTS app_settings (
  id TEXT PRIMARY KEY,
  admin_user TEXT NOT NULL DEFAULT 'admin',
  admin_pass TEXT NOT NULL DEFAULT 'admin123',
  staff_user TEXT NOT NULL DEFAULT 'staff',
  staff_pass TEXT NOT NULL DEFAULT 'staff123',
  student_default_pass TEXT NOT NULL DEFAULT '1234',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO app_settings (id, admin_user, admin_pass, staff_user, staff_pass, student_default_pass)
VALUES ('main', 'admin', 'admin123', 'staff', 'staff123', '1234')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS students (
  reg_no TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  father_name TEXT,
  course TEXT,
  phone TEXT,
  total_fee NUMERIC DEFAULT 0,
  paid_fee NUMERIC DEFAULT 0,
  exam_status TEXT DEFAULT 'Not Appeared',
  course_status TEXT DEFAULT 'Pursuing',
  marks_card_status TEXT DEFAULT 'Not Issued',
  data_json JSONB,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exam_results (
  id BIGSERIAL PRIMARY KEY,
  reg_no TEXT NOT NULL,
  exam_date DATE,
  score NUMERIC DEFAULT 0,
  max_score NUMERIC DEFAULT 0,
  is_timeout BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exam_locks (
  id TEXT PRIMARY KEY,
  reg_no TEXT NOT NULL,
  exam_date DATE,
  status TEXT DEFAULT 'COMPLETED',
  attempt_count INTEGER DEFAULT 1,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_locks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon access for app_settings" ON app_settings;
CREATE POLICY "Allow anon access for app_settings" ON app_settings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon access for students" ON students;
CREATE POLICY "Allow anon access for students" ON students FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon access for exam_results" ON exam_results;
CREATE POLICY "Allow anon access for exam_results" ON exam_results FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon access for exam_locks" ON exam_locks;
CREATE POLICY "Allow anon access for exam_locks" ON exam_locks FOR ALL USING (true) WITH CHECK (true);

-- Maruthi Computer Education Center v6 - Supabase Schema
CREATE TABLE IF NOT EXISTS branch_teachers (
  id TEXT PRIMARY KEY,
  branch_code TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  subject TEXT,
  username TEXT NOT NULL,
  password TEXT NOT NULL,
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gps_attendance_logs (
  id TEXT PRIMARY KEY,
  att_date DATE NOT NULL,
  time_str TEXT,
  role TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  branch_code TEXT NOT NULL,
  status TEXT DEFAULT 'Present',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  accuracy_m DOUBLE PRECISION,
  address_note TEXT,
  photo_data_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS site_settings (
  id TEXT PRIMARY KEY,
  logo_url TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portal_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE branch_teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE gps_attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anon access for branch_teachers" ON branch_teachers;
CREATE POLICY "Allow anon access for branch_teachers" ON branch_teachers FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow anon access for gps_attendance_logs" ON gps_attendance_logs;
CREATE POLICY "Allow anon access for gps_attendance_logs" ON gps_attendance_logs FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public read site settings" ON site_settings;
CREATE POLICY "Public read site settings" ON site_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin upsert site settings" ON site_settings;
CREATE POLICY "Admin upsert site settings" ON site_settings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public read portal settings" ON portal_settings;
CREATE POLICY "Public read portal settings" ON portal_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin upsert portal settings" ON portal_settings;
CREATE POLICY "Admin upsert portal settings" ON portal_settings FOR ALL USING (true) WITH CHECK (true);


-- Enable Supabase Realtime for live sync between Branch & Admin logins
ALTER PUBLICATION supabase_realtime ADD TABLE students;
ALTER PUBLICATION supabase_realtime ADD TABLE portal_settings;
ALTER PUBLICATION supabase_realtime ADD TABLE branch_teachers;
ALTER PUBLICATION supabase_realtime ADD TABLE gps_attendance_logs;
