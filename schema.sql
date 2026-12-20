-- Maruthi Computer Education Center v4 - Supabase Schema
CREATE TABLE IF NOT EXISTS students (
  reg_no TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  father_name TEXT,
  course TEXT NOT NULL,
  phone TEXT,
  total_fee INT DEFAULT 0,
  paid_fee INT DEFAULT 0,
  exam_status TEXT DEFAULT 'Not Appeared',
  course_status TEXT DEFAULT 'Pursuing',
  marks_card_status TEXT DEFAULT 'Not Issued',
  data_json JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance (
  id BIGSERIAL PRIMARY KEY,
  att_date DATE NOT NULL,
  reg_no TEXT NOT NULL REFERENCES students(reg_no) ON DELETE CASCADE,
  status TEXT CHECK (status IN ('P', 'A')) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exam_results (
  id BIGSERIAL PRIMARY KEY,
  reg_no TEXT NOT NULL,
  exam_date DATE,
  score INT NOT NULL,
  max_score INT NOT NULL,
  is_timeout BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exam_locks (
  id TEXT PRIMARY KEY,
  reg_no TEXT NOT NULL,
  exam_date DATE NOT NULL,
  status TEXT DEFAULT 'COMPLETED',
  attempt_count INT DEFAULT 1,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portal_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read for students" ON students FOR SELECT USING (true);
CREATE POLICY "Allow anon write for ERP" ON students FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon access for attendance" ON attendance FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon access for exam_results" ON exam_results FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon access for exam_locks" ON exam_locks FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon access for portal_settings" ON portal_settings FOR ALL USING (true) WITH CHECK (true);
