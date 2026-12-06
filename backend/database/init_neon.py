"""
Initialize and seed Neon PostgreSQL database via Neon's HTTPS /sql endpoint (port 443),
which works reliably even on networks that block outbound TCP port 5432.
"""

import json
import os
import urllib.parse
import urllib.request
from pathlib import Path


def load_conn_string() -> str:
    resolved = Path(__file__).resolve()
    candidates = [resolved.parents[i] / ".env" for i in (3, 1, 2) if i < len(resolved.parents)]
    env = {}
    for env_file in candidates:
        if env_file.exists():
            for line in env_file.read_text().splitlines():
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    conn = env.get("DATABASE_URL") or env.get("NEON_CONNECTION_STRING") or os.environ.get("NEON_CONNECTION_STRING", "")
    if not conn:
        raise RuntimeError("Missing NEON_CONNECTION_STRING or DATABASE_URL in .env")
    return conn


def neon_sql(conn: str, query: str, params=None):
    host = urllib.parse.urlparse(conn).hostname
    payload = {"query": query}
    if params is not None:
        payload["params"] = params
    req = urllib.request.Request(
        f"https://{host}/sql",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Neon-Connection-String": conn,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8")
        raise RuntimeError(f"Neon SQL HTTP {e.code}: {detail}") from e


def split_statements(sql_text: str):
    statements = []
    buf = []
    in_dollar_block = False
    for line in sql_text.splitlines():
        stripped = line.strip()
        if stripped.startswith("--") or not stripped:
            continue
        if "$$" in line:
            count = line.count("$$")
            if count % 2 == 1:
                in_dollar_block = not in_dollar_block
        buf.append(line)
        if not in_dollar_block and stripped.endswith(";"):
            statements.append("\n".join(buf))
            buf = []
    if buf:
        statements.append("\n".join(buf))
    return statements


def main():
    conn = load_conn_string()
    schema_path = Path(__file__).resolve().parent / "schema.sql"
    for stmt in split_statements(schema_path.read_text()):
        neon_sql(conn, stmt)

    # Check if already seeded
    existing = neon_sql(conn, "SELECT COUNT(*)::int AS cnt FROM users;")
    if existing["rows"][0]["cnt"] == 0:
        # Seed 2 Admins, 4 Active/Dormant Students, 3 Recruiters
        neon_sql(
            conn,
            """
            INSERT INTO users (id, name, email, password_hash, role, company_name, last_login_at) VALUES
            (1, 'Dr. Meera Iyer', 'meera.iyer@hiretrack.ai', '$2b$12$demo.admin.hash.1', 'ADMIN', NULL, '2026-12-05 11:42:00'),
            (2, 'Vikramaditya Rao', 'vikram.rao@hiretrack.ai', '$2b$12$demo.admin.hash.2', 'ADMIN', NULL, '2026-12-05 10:15:00'),
            (3, 'Aarav Sharma', 'aarav.sharma@iitb.ac.in', '$2b$12$demo.student.hash.1', 'STUDENT', NULL, '2026-12-05 11:50:00'),
            (4, 'Priya Nair', 'priya.nair@nitk.edu.in', '$2b$12$demo.student.hash.2', 'STUDENT', NULL, '2026-12-05 09:30:00'),
            (5, 'Rohan Kulkarni', 'rohan.k@bits-pilani.ac.in', '$2b$12$demo.student.hash.3', 'STUDENT', NULL, '2026-12-04 21:10:00'),
            (6, 'Ishaan Verma', 'ishaan.verma@dtu.ac.in', '$2b$12$demo.student.hash.4', 'STUDENT', NULL, NULL),
            (7, 'Ananya Krishnan', 'ananya.k@razorpay.com', '$2b$12$demo.recruiter.hash.1', 'RECRUITER', 'Razorpay', '2026-12-05 11:20:00'),
            (8, 'Siddharth Menon', 'siddharth.m@atlassian.com', '$2b$12$demo.recruiter.hash.2', 'RECRUITER', 'Atlassian India', '2026-12-05 10:05:00'),
            (9, 'Kavya Subramanian', 'kavya@credflow.ai', '$2b$12$demo.recruiter.hash.3', 'RECRUITER', 'CredFlow AI', '2026-12-04 19:45:00')
            ON CONFLICT (email) DO NOTHING;
            """,
        )

        neon_sql(
            conn,
            """
            INSERT INTO resumes (id, user_id, raw_text, parsed_skills, parsed_education, parsed_experience, embedding_vector, is_active) VALUES
            (1, 3, 'Final-year CS undergraduate focused on FastAPI, NLP pipelines, vector search, and React interfaces.',
             '["Python","FastAPI","React","PostgreSQL","spaCy","Scikit-learn","Hugging Face","Faiss","LangChain","Tailwind CSS","Docker","Redis"]'::jsonb,
             '[{"degree":"B.Tech Computer Science","period":"2023-2027","score":"9.12/10"}]'::jsonb,
             '[{"role":"Backend & AI Intern","org":"FinPulse Technologies","duration":"May-Jul 2026"}]'::jsonb,
             '[0.12, -0.04, 0.31, 0.08]'::jsonb, TRUE),
            (2, 4, 'Full-stack and distributed systems engineer experienced in Go, TypeScript, React, Kubernetes, and Kafka.',
             '["Go","TypeScript","React","PostgreSQL","Docker","Kubernetes","Kafka","Redis","CI/CD","System Design","AWS"]'::jsonb,
             '[{"degree":"B.Tech Information Technology","period":"2023-2027","score":"8.94/10"}]'::jsonb,
             '[{"role":"Platform Infrastructure Intern","org":"CloudScale Systems","duration":"May-Aug 2026"}]'::jsonb,
             '[0.09, 0.22, -0.11, 0.19]'::jsonb, TRUE),
            (3, 5, 'Applied ML engineer specializing in NLP, PyTorch, Hugging Face, Faiss, and Scikit-learn.',
             '["Python","PyTorch","Hugging Face","Faiss","LangChain","spaCy","NLTK","Scikit-learn","FastAPI","PostgreSQL","Docker"]'::jsonb,
             '[{"degree":"B.E. Computer Science","period":"2023-2027","score":"8.76/10"}]'::jsonb,
             '[{"role":"NLP Research Intern","org":"LingoAI Labs","duration":"May-Jul 2026"}]'::jsonb,
             '[0.18, -0.07, 0.28, 0.14]'::jsonb, TRUE)
            ON CONFLICT DO NOTHING;
            """,
        )

        neon_sql(
            conn,
            """
            INSERT INTO job_descriptions (id, recruiter_id, company_name, job_role, package_lpa, location, jd_full_text, required_skills, embedding_vector, is_active) VALUES
            (1, 7, 'Razorpay', 'Backend & AI Platform Engineer', '22-26 LPA', 'Hybrid - Bangalore',
             'Design high-throughput payment risk and intelligent routing microservices using Python, FastAPI, PostgreSQL, Redis, and Kafka.',
             '["Python","FastAPI","PostgreSQL","Docker","Redis","Kafka","System Design","Kubernetes"]'::jsonb,
             '[0.14, 0.02, 0.25, 0.11]'::jsonb, TRUE),
            (2, 9, 'CredFlow AI', 'Applied NLP & LLM Systems Engineer', '18-22 LPA', 'On-site - Bangalore',
             'Build deterministic NLP extraction pipelines (spaCy, Scikit-learn TF-IDF), Faiss semantic search, and LangChain + Groq agent workflows.',
             '["Python","FastAPI","spaCy","Scikit-learn","Hugging Face","Faiss","LangChain","PyTorch","Docker"]'::jsonb,
             '[0.16, -0.05, 0.30, 0.10]'::jsonb, TRUE),
            (3, 8, 'Atlassian India', 'Full-Stack Software Engineer (SDE-1)', '24-28 LPA', 'Hybrid - Bangalore',
             'Craft responsive collaboration workspaces in React, TypeScript, Tailwind CSS, GraphQL, PostgreSQL, Docker, CI/CD, and AWS.',
             '["React","TypeScript","Tailwind CSS","GraphQL","PostgreSQL","Docker","CI/CD","AWS"]'::jsonb,
             '[0.05, 0.18, -0.09, 0.21]'::jsonb, TRUE)
            ON CONFLICT DO NOTHING;
            """,
        )

        neon_sql(
            conn,
            """
            INSERT INTO matches (id, student_id, resume_id, jd_id, fit_score, matching_skills, missing_skills, student_recommendations, recruiter_agent_summary) VALUES
            (1, 3, 1, 2, 90.0,
             '["Python","FastAPI","spaCy","Scikit-learn","Hugging Face","Faiss","LangChain","Docker"]'::jsonb,
             '["PyTorch"]'::jsonb,
             'Brush up on PyTorch custom Dataset loaders and attention fine-tuning.',
             'Strong Immediate Fit: satisfies 8/9 core NLP and retrieval competencies with direct Faiss IndexFlatIP project evidence.'),
            (2, 3, 1, 1, 74.5,
             '["Python","FastAPI","PostgreSQL","Docker","Redis"]'::jsonb,
             '["Kafka","System Design","Kubernetes"]'::jsonb,
             'Focus on Kafka consumer groups, Kubernetes deployments, and distributed system design.',
             'Promising Contender: strong FastAPI + PostgreSQL + Redis backend alignment; probe distributed streaming experience.'),
            (3, 4, 2, 1, 86.2,
             '["PostgreSQL","Docker","Redis","Kafka","System Design","Kubernetes"]'::jsonb,
             '["Python","FastAPI"]'::jsonb,
             'Complete a FastAPI async service project to pair with existing Go microservices experience.',
             'Strong Distributed Systems Fit: strong Kubernetes + Kafka + Redis background.')
            ON CONFLICT DO NOTHING;
            """,
        )

        neon_sql(
            conn,
            """
            INSERT INTO applications (id, student_id, jd_id, match_id, stage, notes) VALUES
            (1, 3, 2, 1, 'Interview', 'Technical round focuses on Faiss IndexFlatIP chunking & PII redaction.'),
            (2, 3, 1, 2, 'Applied', 'Reviewing Kafka consumer groups before online assessment.'),
            (3, 3, 3, NULL, 'Wishlist', 'Need to add TypeScript & GraphQL mini-project before applying.')
            ON CONFLICT DO NOTHING;
            """,
        )

        neon_sql(
            conn,
            """
            INSERT INTO interviews (id, application_id, scheduled_at, round, notes) VALUES
            (1, 1, '2026-12-07 15:00:00', 'Technical Round 1 - NLP & Retrieval', 'Prepare 500-char overlap rationale and TF-IDF n-gram examples.')
            ON CONFLICT DO NOTHING;
            """,
        )

        # Advance serial sequences past seeded IDs
        for tbl in ("users", "resumes", "job_descriptions", "matches", "applications", "interviews"):
            neon_sql(
                conn,
                f"SELECT setval(pg_get_serial_sequence('{tbl}', 'id'), COALESCE((SELECT MAX(id) FROM {tbl}), 1));",
            )

    summary = neon_sql(
        conn,
        """
        SELECT 'users' AS tbl, COUNT(*)::int AS rows FROM users
        UNION ALL SELECT 'resumes', COUNT(*)::int FROM resumes
        UNION ALL SELECT 'job_descriptions', COUNT(*)::int FROM job_descriptions
        UNION ALL SELECT 'matches', COUNT(*)::int FROM matches
        UNION ALL SELECT 'applications', COUNT(*)::int FROM applications
        UNION ALL SELECT 'interviews', COUNT(*)::int FROM interviews;
        """,
    )
    print("Neon schema & seed verified:")
    for row in summary["rows"]:
        print(f"  {row['tbl']}: {row['rows']} row(s)")


if __name__ == "__main__":
    main()
