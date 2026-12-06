-- HireTrack AI / Let's Get Placed — Neon Serverless PostgreSQL Schema (Separate Role Tables)

-- 1. Separate Admin Accounts Table (strict 2-Admin cap enforced)
CREATE TABLE IF NOT EXISTS admins (
  id SERIAL PRIMARY KEY,
  external_id VARCHAR(64) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  last_login_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE OR REPLACE FUNCTION enforce_two_admin_accounts_cap()
RETURNS TRIGGER AS $$
BEGIN
  IF (SELECT COUNT(*) FROM admins WHERE id <> COALESCE(NEW.id, -1)) >= 2 THEN
    RAISE EXCEPTION 'HTTP 403 Forbidden: Strict 2-Admin account cap enforced.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_two_admin_accounts_cap ON admins;
CREATE TRIGGER trg_enforce_two_admin_accounts_cap
  BEFORE INSERT OR UPDATE ON admins
  FOR EACH ROW
  EXECUTE FUNCTION enforce_two_admin_accounts_cap();

-- 2. Separate Company / Recruiter Accounts Table
CREATE TABLE IF NOT EXISTS companies (
  id SERIAL PRIMARY KEY,
  external_id VARCHAR(64) UNIQUE NOT NULL,
  contact_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL DEFAULT '',
  company_name VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  last_login_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Separate Student Accounts & Master Resume Chunks/Embeddings Table
CREATE TABLE IF NOT EXISTS students (
  id SERIAL PRIMARY KEY,
  external_id VARCHAR(64) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  anonymized_id VARCHAR(64) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL DEFAULT '',
  branch VARCHAR(255) DEFAULT 'B.Tech Engineering',
  branch_code VARCHAR(32) DEFAULT 'CSE',
  batch VARCHAR(16) DEFAULT '2027',
  cgpa VARCHAR(16) DEFAULT '8.50',
  backlogs INTEGER DEFAULT 0,
  github_url TEXT DEFAULT '',
  portfolio_url TEXT DEFAULT '',
  resume_verified BOOLEAN DEFAULT FALSE,
  indexed_in_faiss BOOLEAN DEFAULT FALSE,
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING_RESUME',
  verified_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  education JSONB NOT NULL DEFAULT '[]'::jsonb,
  experiences JSONB NOT NULL DEFAULT '[]'::jsonb,
  projects JSONB NOT NULL DEFAULT '[]'::jsonb,
  resume_chunks JSONB NOT NULL DEFAULT '[]'::jsonb,
  chunk_embeddings JSONB NOT NULL DEFAULT '[]'::jsonb,
  raw_resume_text TEXT DEFAULT '',
  last_login_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE students
  ADD COLUMN IF NOT EXISTS resume_pdf_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS resume_pdf_base64 TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS company_jobs (
  id SERIAL PRIMARY KEY,
  external_id VARCHAR(64) UNIQUE NOT NULL,
  company_external_id VARCHAR(64) NOT NULL,
  company_name VARCHAR(255) NOT NULL,
  job_role VARCHAR(255) NOT NULL,
  package_lpa VARCHAR(64) NOT NULL DEFAULT '',
  work_mode VARCHAR(64) NOT NULL DEFAULT 'Hybrid',
  city VARCHAR(255) NOT NULL DEFAULT '',
  location VARCHAR(255) NOT NULL DEFAULT '',
  jd_full_text TEXT NOT NULL DEFAULT '',
  required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  nice_to_have_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  min_cgpa DOUBLE PRECISION NOT NULL DEFAULT 7.0,
  eligible_branches JSONB NOT NULL DEFAULT '[]'::jsonb,
  batch INTEGER NOT NULL DEFAULT 2027,
  max_backlogs INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS student_applications (
  id SERIAL PRIMARY KEY,
  external_id VARCHAR(64) UNIQUE NOT NULL,
  student_external_id VARCHAR(64) NOT NULL,
  job_external_id VARCHAR(64) NOT NULL,
  stage VARCHAR(32) NOT NULL DEFAULT 'Wishlist',
  feedback TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  timeline JSONB NOT NULL DEFAULT '[]'::jsonb,
  offer_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  applied_date TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT ''
);

-- Legacy unified table retained only for backward compatibility with older scripts
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (role IN ('STUDENT', 'RECRUITER', 'ADMIN')),
  company_name VARCHAR(255),
  last_login_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- Enforce strict 2-Admin account cap (FR-AUTH-02)
CREATE OR REPLACE FUNCTION enforce_two_admin_cap()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role = 'ADMIN' THEN
    IF (SELECT COUNT(*) FROM users WHERE role = 'ADMIN' AND id <> COALESCE(NEW.id, -1)) >= 2 THEN
      RAISE EXCEPTION 'HTTP 403 Forbidden: Strict 2-Admin account cap enforced.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_two_admin_cap ON users;
CREATE TRIGGER trg_enforce_two_admin_cap
  BEFORE INSERT OR UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION enforce_two_admin_cap();

CREATE TABLE IF NOT EXISTS resumes (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  raw_text TEXT NOT NULL,
  parsed_skills JSONB NOT NULL,
  parsed_education JSONB NOT NULL,
  parsed_experience JSONB NOT NULL,
  parsed_projects JSONB DEFAULT '[]'::jsonb,
  parsed_achievements JSONB DEFAULT '[]'::jsonb,
  branch_code VARCHAR(32),
  batch INTEGER,
  backlogs INTEGER DEFAULT 0,
  github_url TEXT,
  portfolio_url TEXT,
  embedding_vector JSONB NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_resumes_user_id ON resumes(user_id);

CREATE TABLE IF NOT EXISTS job_descriptions (
  id SERIAL PRIMARY KEY,
  recruiter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_name VARCHAR(255) NOT NULL,
  job_role VARCHAR(255) NOT NULL,
  package_lpa VARCHAR(64) NOT NULL,
  location VARCHAR(255) NOT NULL,
  jd_full_text TEXT NOT NULL,
  required_skills JSONB NOT NULL,
  nice_to_have_skills JSONB DEFAULT '[]'::jsonb,
  min_cgpa DOUBLE PRECISION DEFAULT 0,
  eligible_branches JSONB DEFAULT '[]'::jsonb,
  batch INTEGER,
  max_backlogs INTEGER DEFAULT 0,
  embedding_vector JSONB NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_jds_recruiter_id ON job_descriptions(recruiter_id);

CREATE TABLE IF NOT EXISTS matches (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_id INTEGER NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
  jd_id INTEGER NOT NULL REFERENCES job_descriptions(id) ON DELETE CASCADE,
  fit_score DOUBLE PRECISION NOT NULL,
  matching_skills JSONB NOT NULL,
  missing_skills JSONB NOT NULL,
  student_recommendations TEXT,
  recruiter_agent_summary TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (resume_id, jd_id)
);

CREATE TABLE IF NOT EXISTS applications (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  jd_id INTEGER NOT NULL REFERENCES job_descriptions(id) ON DELETE CASCADE,
  match_id INTEGER REFERENCES matches(id) ON DELETE SET NULL,
  stage VARCHAR(32) NOT NULL DEFAULT 'Wishlist'
    CHECK (stage IN ('Wishlist', 'Applied', 'Interview', 'Offer', 'Rejected')),
  applied_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  notes TEXT,
  feedback TEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tailored_resumes (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  jd_id INTEGER NOT NULL REFERENCES job_descriptions(id) ON DELETE CASCADE,
  selected_project_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  tailored_summary TEXT,
  tailored_bullets JSONB NOT NULL DEFAULT '[]'::jsonb,
  overall_score DOUBLE PRECISION NOT NULL,
  sub_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  red_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (student_id, jd_id)
);

CREATE TABLE IF NOT EXISTS interviews (
  id SERIAL PRIMARY KEY,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMP NOT NULL,
  round VARCHAR(64) NOT NULL,
  notes TEXT
);
