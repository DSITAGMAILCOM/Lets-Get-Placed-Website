"""
Let's Get Placed — Unified Backend Microservice (Port 8001)
- Real-time Gmail SMTP Offer Letter Email Dispatch (/api/send-offer-email)
- Groq AI Student Diagnostics Engine (/api/ai/student-diagnostics)
- Groq AI Anti-Hallucination Bullet Rewriter (/api/ai/rewrite-bullet)
- Live GitHub Repository & README Auditor (/api/audit-github)
Reads all secrets strictly server-side from ../.env.
"""

import base64
import hashlib
import hmac
import html
import http.client
import io
import json
import math
import os
import re
import secrets
import smtplib
import ssl
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

try:
    import certifi
    CA_FILE = certifi.where()
except ImportError:
    CA_FILE = "/etc/ssl/cert.pem"


_ENV_CACHE = None
_SSL_CONTEXT_CACHE = None


def load_env():
    global _ENV_CACHE
    if _ENV_CACHE is not None:
        return _ENV_CACHE
    env = dict(os.environ)
    root_dir = Path(__file__).resolve()
    candidates = [root_dir.parents[i] / ".env" for i in (3, 1, 2) if i < len(root_dir.parents)]
    for env_path in candidates:
        if env_path.exists():
            for line in env_path.read_text().splitlines():
                s = line.strip()
                if not s or s.startswith("#") or "=" not in s:
                    continue
                k, v = s.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    _ENV_CACHE = env
    return env


def ssl_context():
    global _SSL_CONTEXT_CACHE
    if _SSL_CONTEXT_CACHE is None:
        ctx = ssl.create_default_context()
        if CA_FILE and os.path.exists(CA_FILE):
            ctx.load_verify_locations(cafile=CA_FILE)
        _SSL_CONTEXT_CACHE = ctx
    return _SSL_CONTEXT_CACHE


PASSWORD_HASH_ITERATIONS = 600_000


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PASSWORD_HASH_ITERATIONS
    )
    return "pbkdf2_sha256${}${}${}".format(
        PASSWORD_HASH_ITERATIONS,
        base64.b64encode(salt).decode("ascii"),
        base64.b64encode(digest).decode("ascii"),
    )


def verify_password(stored: str, password: str) -> bool:
    if stored.startswith("pbkdf2_sha256$"):
        try:
            _, rounds, salt, expected = stored.split("$", 3)
            iterations = int(rounds)
            if not 100_000 <= iterations <= PASSWORD_HASH_ITERATIONS:
                return False
            actual = hashlib.pbkdf2_hmac(
                "sha256",
                password.encode("utf-8"),
                base64.b64decode(salt, validate=True),
                iterations,
            )
            return hmac.compare_digest(
                actual, base64.b64decode(expected, validate=True)
            )
        except (ValueError, TypeError):
            return False
    if stored.startswith(("$2a$", "$2b$", "$2y$")) or not stored:
        return False
    return hmac.compare_digest(stored, password)


JWT_COOKIE_NAME = "hiretrack_jwt"
JWT_TTL_SECONDS = 86400


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(val: str) -> bytes:
    pad = "=" * ((4 - len(val) % 4) % 4)
    return base64.urlsafe_b64decode((val + pad).encode("ascii"))


def _jwt_secret() -> bytes:
    env = load_env()
    explicit = (env.get("JWT_SECRET") or os.environ.get("JWT_SECRET") or env.get("SESSION_SECRET") or "").strip()
    if explicit:
        return explicit.encode("utf-8")
    seed = "|".join([
        env.get("NEON_API_KEY") or "",
        env.get("DATABASE_URL") or "",
        env.get("GROQ_API_KEY") or "",
        "hiretrack-jwt-v1",
    ])
    return hashlib.sha256(seed.encode("utf-8")).digest()


def _sign_jwt_segments(header_b64: str, payload_b64: str) -> str:
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(_jwt_secret(), signing_input, hashlib.sha256).digest()
    return _b64url_encode(sig)


def issue_jwt_session(user: dict, ttl_seconds: int = JWT_TTL_SECONDS) -> dict:
    now_ts = int(time.time())
    exp_ts = now_ts + int(ttl_seconds)
    jti = secrets.token_hex(16)
    claims = {
        "sub": str(user.get("id") or ""),
        "email": str(user.get("email") or "").strip().lower(),
        "role": str(user.get("role") or "STUDENT").upper(),
        "jti": jti,
        "iat": now_ts,
        "exp": exp_ts,
    }
    header_b64 = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(claims, separators=(",", ":")).encode("utf-8"))
    sig_b64 = _sign_jwt_segments(header_b64, payload_b64)
    token = f"{header_b64}.{payload_b64}.{sig_b64}"
    expires_iso = datetime.fromtimestamp(exp_ts, tz=timezone.utc).isoformat()
    neon_sql(
        """
        INSERT INTO user_sessions (jti, user_external_id, email, role, expires_at)
        VALUES ($1, $2, $3, $4, $5::timestamptz);
        """,
        [jti, claims["sub"], claims["email"], claims["role"], expires_iso],
    )
    return {"token": token, "jti": jti, "expiresAt": expires_iso}


def decode_and_verify_jwt(token: str) -> dict | None:
    raw = str(token or "").strip()
    if raw.count(".") != 2:
        return None
    header_b64, payload_b64, sig_b64 = raw.split(".", 2)
    try:
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        if header.get("alg") != "HS256" or header.get("typ") != "JWT":
            return None
        expected_sig = _sign_jwt_segments(header_b64, payload_b64)
        if not hmac.compare_digest(expected_sig, sig_b64):
            return None
        claims = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception:
        return None
    if int(claims.get("exp") or 0) <= int(time.time()):
        return None
    if not claims.get("jti") or not claims.get("email"):
        return None
    return claims


def _fetch_user_by_email_role(email: str, role: str) -> dict | None:
    table = "students" if role == "STUDENT" else "companies" if role == "RECRUITER" else "admins"
    cols = "external_id, name, email, status"
    if table == "students":
        cols = "external_id, name, email, phone, status"
    elif table == "companies":
        cols = "external_id, contact_name AS name, email, company_name, status"
    rows = neon_sql(f"SELECT {cols} FROM {table} WHERE LOWER(email) = $1 LIMIT 1;", [email.lower()]).get("rows", [])
    if not rows:
        return None
    row = rows[0]
    if str(row.get("status") or "").upper() == "SUSPENDED":
        return None
    return {
        "id": row.get("external_id"),
        "email": row.get("email"),
        "phone": row.get("phone") or "",
        "role": role,
        "name": row.get("name"),
        "companyName": row.get("company_name"),
        "status": row.get("status"),
    }


def verify_jwt_session(token: str) -> dict | None:
    claims = decode_and_verify_jwt(token)
    if not claims:
        return None
    jti = str(claims["jti"])
    rows = neon_sql(
        """
        SELECT jti, user_external_id, email, role, expires_at, revoked_at
        FROM user_sessions
        WHERE jti = $1 AND revoked_at IS NULL AND expires_at > CURRENT_TIMESTAMP
        LIMIT 1;
        """,
        [jti],
    ).get("rows", [])
    if not rows:
        return None
    row = rows[0]
    user = _fetch_user_by_email_role(str(row.get("email") or ""), str(row.get("role") or ""))
    if not user:
        return None
    return {
        "ok": True,
        "authenticated": True,
        "user": user,
        "session": {"jti": jti, "expiresAt": str(row.get("expires_at") or "")},
    }


def revoke_jwt_session(token: str) -> bool:
    claims = decode_and_verify_jwt(token)
    if not claims:
        # Even if expired, revoke matching valid-signature jti if present
        raw = str(token or "").strip()
        if raw.count(".") == 2:
            h, p, s = raw.split(".", 2)
            try:
                if hmac.compare_digest(_sign_jwt_segments(h, p), s):
                    claims = json.loads(_b64url_decode(p).decode("utf-8"))
            except Exception:
                claims = None
    if not claims or not claims.get("jti"):
        return False
    neon_sql(
        "UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE jti = $1 AND revoked_at IS NULL;",
        [str(claims["jti"])],
    )
    return True


def call_groq_json(system_prompt: str, user_prompt: str, model: str = "openai/gpt-oss-120b") -> dict:
    env = load_env()
    api_key = env.get("GROQ_API_KEY") or os.environ.get("GROQ_API_KEY", "")
    if not api_key:
        raise RuntimeError("GROQ_API_KEY missing in .env")

    selected_model = env.get("GROQ_MODEL") or os.environ.get("GROQ_MODEL") or model
    body = {
        "model": selected_model,
        "temperature": 0.15,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions",
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
            "User-Agent": "LetsGetPlaced-Backend/1.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, context=ssl_context(), timeout=25) as resp:
        data = json.loads(resp.read().decode("utf-8"))
        content = data["choices"][0]["message"]["content"]
        return json.loads(content)


def audit_github_urls(urls: list) -> list:
    results = []
    ctx = ssl_context()
    for raw in urls[:6]:
        url = str(raw or "").strip()
        if not url:
            continue
        m = re.match(r"^https?://(?:www\.)?github\.com/([^/]+)/([^/?#]+)", url, re.I)
        if not m:
            results.append({
                "url": url,
                "status": "invalid",
                "repoExists": False,
                "hasReadme": False,
                "note": "Use a repository URL like https://github.com/owner/repo",
            })
            continue
        owner, repo = m.group(1), m.group(2).removesuffix(".git")
        api_url = f"https://api.github.com/repos/{owner}/{repo}"
        try:
            req = urllib.request.Request(
                api_url,
                headers={"User-Agent": "LetsGetPlaced-Auditor", "Accept": "application/vnd.github+json"},
            )
            with urllib.request.urlopen(req, context=ctx, timeout=8) as r:
                meta = json.loads(r.read().decode("utf-8"))
            has_readme = False
            try:
                readme_req = urllib.request.Request(
                    f"https://api.github.com/repos/{owner}/{repo}/readme",
                    headers={"User-Agent": "LetsGetPlaced-Auditor"},
                )
                with urllib.request.urlopen(readme_req, context=ctx, timeout=6) as rr:
                    has_readme = rr.status == 200
            except urllib.error.HTTPError:
                has_readme = False
            results.append({
                "url": url,
                "status": "verified" if has_readme else "missing_readme",
                "repoExists": True,
                "hasReadme": has_readme,
                "stars": meta.get("stargazers_count", 0),
                "note": "Repository resolves and README.md verified." if has_readme else "Repository exists but README.md is missing.",
            })
        except urllib.error.HTTPError as e:
            # Fallback to direct web check if api.github.com is rate-limited (403/429)
            if e.code in (403, 429):
                try:
                    web_req = urllib.request.Request(
                        f"https://github.com/{owner}/{repo}",
                        headers={"User-Agent": "Mozilla/5.0"},
                    )
                    with urllib.request.urlopen(web_req, context=ctx, timeout=10) as wr:
                        page_html = wr.read(262144).decode("utf-8", errors="ignore")
                    has_readme = ("markdown-body" in page_html) or ("README" in page_html)
                    results.append({
                        "url": url,
                        "status": "verified" if has_readme else "missing_readme",
                        "repoExists": True,
                        "hasReadme": has_readme,
                        "note": (
                            "Repository resolves and README.md verified via GitHub web check."
                            if has_readme
                            else "Repository resolves, but README.md was not detected."
                        ),
                    })
                    continue
                except urllib.error.HTTPError as we:
                    e = we
                except Exception as wexc:
                    results.append({
                        "url": url,
                        "status": "unchecked",
                        "repoExists": False,
                        "hasReadme": False,
                        "note": f"Could not verify repository: {wexc}",
                    })
                    continue
            results.append({
                "url": url,
                "status": "unreachable",
                "repoExists": False,
                "hasReadme": False,
                "note": f"GitHub returned HTTP {e.code} (private or invalid repo).",
            })
        except Exception as exc:
            results.append({
                "url": url,
                "status": "unchecked",
                "repoExists": False,
                "hasReadme": False,
                "note": f"Could not verify repository: {exc}",
            })
    return results


def build_offer_letter_html(data: dict) -> str:
    student_name = html.escape(data.get("studentName", "Candidate"))
    company_name = html.escape(data.get("companyName", "Partner Company"))
    job_role = html.escape(data.get("jobRole", "Software Engineer"))
    package_lpa = html.escape(data.get("packageLpa", "Competitive"))
    location = html.escape(data.get("location", "Hybrid"))
    fit_score = data.get("fitScore", 85)
    matched_skills = [html.escape(s) for s in (data.get("matchedSkills") or [])]
    cleared_rounds = [html.escape(r) for r in (data.get("clearedRounds") or [
        "Application Submitted",
        "Online Assessment",
        "Round 1 — Technical",
        "Round 2 — System Design",
        "HR / Final Round",
    ])]
    summary = html.escape(data.get("resumeSummary", ""))
    issued_date = datetime.now().strftime("%B %d, %Y")

    skills_badges = "".join(
        f'<span style="display:inline-block;margin:3px 6px 3px 0;padding:5px 12px;border-radius:999px;background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;font-size:13px;font-weight:600;">&#10003; {s}</span>'
        for s in matched_skills
    )
    rounds_rows = "".join(
        f'<tr><td style="padding:8px 0;color:#047857;font-weight:600;width:28px;">&#10003;</td><td style="padding:8px 0;color:#1e293b;font-size:14px;">{r}</td><td style="padding:8px 0;text-align:right;color:#64748b;font-size:13px;">Cleared</td></tr>'
        for r in cleared_rounds
    )

    return f"""<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(15,23,42,0.06);">
    <div style="background:linear-gradient(135deg,#059669,#10b981);padding:28px 32px;color:#ffffff;">
      <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">
        Let's Get Placed &bull; Official Selection Notification
      </div>
      <h1 style="margin:10px 0 4px;font-size:24px;font-weight:700;line-height:1.25;">
        Congratulations, {student_name}!
      </h1>
      <p style="margin:0;font-size:15px;opacity:0.95;">
        <strong>{company_name}</strong> has selected you for the role of <strong>{job_role}</strong>.
      </p>
    </div>

    <div style="padding:28px 32px;">
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">
        Dear {student_name},<br /><br />
        Congratulations! Following the successful completion of all assessment and interview rounds,
        we are pleased to inform you that <strong>{company_name}</strong> has selected you and
        extended an official Offer of Employment.
      </p>

      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:18px 20px;margin-bottom:22px;">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;margin-bottom:10px;">
          Official Offer Summary
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <tr><td style="padding:6px 0;color:#64748b;">Company</td><td style="padding:6px 0;text-align:right;font-weight:600;color:#0f172a;">{company_name}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Position</td><td style="padding:6px 0;text-align:right;font-weight:600;color:#0f172a;">{job_role}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Compensation Package</td><td style="padding:6px 0;text-align:right;font-weight:700;color:#059669;">{package_lpa}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Work Location</td><td style="padding:6px 0;text-align:right;font-weight:600;color:#0f172a;">{location}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Verified Profile Match</td><td style="padding:6px 0;text-align:right;font-weight:700;color:#059669;">{fit_score}%</td></tr>
          <tr><td style="padding:6px 0;color:#64748b;">Offer Issued Date</td><td style="padding:6px 0;text-align:right;color:#0f172a;">{issued_date}</td></tr>
        </table>
      </div>

      <div style="margin-bottom:22px;">
        <div style="font-size:13px;font-weight:700;color:#0f172a;margin-bottom:8px;">
          Selection Timeline Completed
        </div>
        <table style="width:100%;border-collapse:collapse;border-top:1px solid #f1f5f9;">
          {rounds_rows}
        </table>
      </div>

      {f'<div style="margin-bottom:22px;"><div style="font-size:13px;font-weight:700;color:#0f172a;margin-bottom:8px;">Verified Candidate Profile Summary</div><p style="margin:0;font-size:14px;line-height:1.55;color:#475569;background:#f8fafc;padding:12px 14px;border-radius:10px;border-left:3px solid #059669;">{summary}</p></div>' if summary else ''}

      {f'<div style="margin-bottom:24px;"><div style="font-size:13px;font-weight:700;color:#0f172a;margin-bottom:8px;">Matched Competencies</div><div>{skills_badges}</div></div>' if skills_badges else ''}

      <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">
        Please log in to your <strong>Let's Get Placed</strong> Student Portal to review and accept your
        official offer letter (also attached to this email).
      </p>

      <div style="margin-top:24px;padding-top:18px;border-top:1px solid #e2e8f0;font-size:14px;color:#0f172a;">
        Warm regards,<br />
        <strong>Talent Acquisition Team &mdash; {company_name}</strong><br />
        <span style="font-size:12px;color:#64748b;">Sent via Let's Get Placed Placement Automation</span>
      </div>
    </div>
  </div>
</body>
</html>"""


def send_real_email(payload: dict) -> dict:
    env = load_env()
    smtp_email = env.get("SMTP_EMAIL") or os.environ.get("SMTP_EMAIL", "")
    smtp_password = env.get("SMTP_APP_PASSWORD") or os.environ.get("SMTP_APP_PASSWORD", "")

    if not smtp_email or not smtp_password:
        raise RuntimeError("SMTP_EMAIL or SMTP_APP_PASSWORD is missing in .env")

    recipient = str(payload.get("studentEmail", "")).strip()
    if not recipient or "@" not in recipient:
        raise ValueError("Valid studentEmail is required")

    company_name = payload.get("companyName", "Partner Company")
    job_role = payload.get("jobRole", "Software Engineer")
    student_name = payload.get("studentName", "Candidate")
    package_lpa = payload.get("packageLpa", "Competitive")
    location = payload.get("location", "Hybrid")

    msg = MIMEMultipart("mixed")
    msg["Subject"] = f"Congratulations! {company_name} has selected you — Offer Letter ({job_role})"
    msg["From"] = f"Let's Get Placed <{smtp_email}>"
    msg["To"] = recipient

    alt = MIMEMultipart("alternative")
    plain_body = (
        f"Congratulations, {student_name}!\n\n"
        f"{company_name} has selected you for the role of {job_role}.\n\n"
        f"Offer Details:\n"
        f"- Company: {company_name}\n"
        f"- Role: {job_role}\n"
        f"- Package: {package_lpa}\n"
        f"- Location: {location}\n"
        f"- Profile Match: {payload.get('fitScore', 85)}%\n\n"
        f"Please find your official offer letter attached and open your Let's Get Placed Student Portal to accept the offer.\n\n"
        f"Best regards,\nTalent Acquisition Team, {company_name}"
    )
    html_body = build_offer_letter_html(payload)
    alt.attach(MIMEText(plain_body, "plain", "utf-8"))
    alt.attach(MIMEText(html_body, "html", "utf-8"))
    msg.attach(alt)

    safe_company = "".join(c for c in company_name if c.isalnum() or c in ("-", "_")) or "Company"
    attachment = MIMEApplication(html_body.encode("utf-8"), _subtype="html")
    attachment.add_header("Content-Disposition", "attachment", filename=f"Offer_Letter_{safe_company}.html")
    msg.attach(attachment)

    domain = smtp_email.split("@")[-1].lower()
    smtp_host = "smtp.gmail.com" if "gmail" in domain else f"smtp.{domain}"

    with smtplib.SMTP_SSL(smtp_host, 465, context=ssl_context(), timeout=15) as server:
        server.login(smtp_email, smtp_password)
        server.sendmail(smtp_email, [recipient], msg.as_string())

    return {
        "ok": True,
        "sentTo": recipient,
        "sentFrom": smtp_email,
        "timestamp": datetime.now().isoformat(timespec="seconds"),
    }


def send_assessment_email(payload: dict) -> dict:
    env = load_env()
    smtp_email = env.get("SMTP_EMAIL") or os.environ.get("SMTP_EMAIL", "")
    smtp_password = env.get("SMTP_APP_PASSWORD") or os.environ.get("SMTP_APP_PASSWORD", "")

    if not smtp_email or not smtp_password:
        raise RuntimeError("SMTP_EMAIL or SMTP_APP_PASSWORD is missing in .env")

    recipient = str(payload.get("studentEmail", "")).strip()
    if not recipient or "@" not in recipient:
        raise ValueError("Valid studentEmail is required")

    company_name = str(payload.get("companyName", "Partner Company"))
    job_role = str(payload.get("jobRole", "Software Engineer"))
    student_name = str(payload.get("studentName", "Candidate"))
    schedule_category = str(payload.get("scheduleCategory", "Online Assessment")).strip() or "Online Assessment"
    assessment_type = str(payload.get("assessmentType", "Online Technical Assessment"))
    scheduled_at = str(payload.get("scheduledAt", ""))
    duration = str(payload.get("duration", "60 mins"))
    platform = str(payload.get("platform", "Online Assessment Portal"))

    is_interview = schedule_category.lower() == "interview"
    event_heading = "Interview Scheduled" if is_interview else "Online Assessment Scheduled"
    type_label = "Interview Round" if is_interview else "Assessment Type"

    msg = MIMEMultipart("alternative")
    msg["Subject"] = f"{event_heading}: {company_name} — {assessment_type} ({job_role})"
    msg["From"] = f"Let's Get Placed <{smtp_email}>"
    msg["To"] = recipient

    plain_body = (
        f"Hi {student_name},\n\n"
        f"{company_name} has scheduled your {assessment_type} ({schedule_category}) for {job_role}.\n\n"
        f"- {type_label}: {assessment_type}\n"
        f"- Date & Time: {scheduled_at}\n"
        f"- Duration: {duration}\n"
        f"- Platform: {platform}\n\n"
        f"Log in to your Let's Get Placed Student Portal -> Applications to view it on your hiring timeline.\n\n"
        f"Best regards,\n{company_name} Recruiting"
    )
    html_body = (
        f"<!doctype html><html><body style=\"font-family:Inter,Arial,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;\">"
        f"<div style=\"max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;\">"
        f"<p style=\"font-size:12px;font-weight:700;text-transform:uppercase;color:#059669;margin:0 0 8px;\">Let's Get Placed &bull; {html.escape(schedule_category)} Scheduling</p>"
        f"<h2 style=\"margin:0 0 12px;font-size:22px;\">{html.escape(assessment_type)} Scheduled</h2>"
        f"<p style=\"font-size:14px;line-height:1.6;color:#334155;\">Hi <strong>{html.escape(student_name)}</strong>, <strong>{html.escape(company_name)}</strong> has scheduled your upcoming {html.escape(schedule_category.lower())} for <strong>{html.escape(job_role)}</strong>.</p>"
        f"<div style=\"background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:18px 0;\">"
        f"<p style=\"margin:4px 0;font-size:14px;\"><strong>{type_label}:</strong> {html.escape(assessment_type)}</p>"
        f"<p style=\"margin:4px 0;font-size:14px;\"><strong>Date &amp; Time:</strong> {html.escape(scheduled_at)}</p>"
        f"<p style=\"margin:4px 0;font-size:14px;\"><strong>Duration &amp; Mode:</strong> {html.escape(duration)} &bull; {html.escape(platform)}</p>"
        f"</div>"
        f"<p style=\"font-size:13px;color:#64748b;\">You can view this booked slot anytime in your Student Portal under Applications.</p>"
        f"</div></body></html>"
    )
    msg.attach(MIMEText(plain_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    domain = smtp_email.split("@")[-1].lower()
    smtp_host = "smtp.gmail.com" if "gmail" in domain else f"smtp.{domain}"
    with smtplib.SMTP_SSL(smtp_host, 465, context=ssl_context(), timeout=15) as server:
        server.login(smtp_email, smtp_password)
        server.sendmail(smtp_email, [recipient], msg.as_string())

    return {
        "ok": True,
        "sentTo": recipient,
        "message": f"{schedule_category} invite emailed to {recipient}",
    }


TARGET_SPREADSHEET_ID = "1-5g7u8Y1kwRN8QP3T7glKRRym02BicjqsgSwbbYwl5k"
VANNI_API_BASE_URL = "https://portal.vaaniai.io/api/v1"
VANNI_DEFAULT_AGENT_ID = "c5b02a0e-a023-4ae8-8575-0fc7bf6db80d"
GOOGLE_SHEET_HEADERS = [
    "Student Name",
    "Mobile Number",
    "Role",
    "Company",
    "Package",
    "Schedule Category",
    "Interview / Assessment Type",
    "Date & Time",
    "Duration",
    "Platform / Mode",
    "Student Email",
    "Logged At",
    "Voice Call Status",
]


def _run_gsheets_cmd(args: list[str]) -> tuple[int, str, str]:
    proc = subprocess.run(
        ["gsheets", *args],
        capture_output=True,
        text=True,
        timeout=30,
    )
    return proc.returncode, (proc.stdout or "").strip(), (proc.stderr or "").strip()


def _resolve_first_sheet_name(spreadsheet_id: str) -> str:
    rc, out, err = _run_gsheets_cmd(["readonly", "list-sheets", spreadsheet_id, "--json"])
    if rc != 0:
        combined = f"{out}\n{err}".strip()
        if "403" in combined or "permission" in combined.lower() or "forbidden" in combined.lower():
            raise RuntimeError(
                f"Google Sheet permission denied (403). Please share spreadsheet {spreadsheet_id} as Editor with the connected Google account."
            )
        if "needs authentication" in combined.lower():
            raise RuntimeError("Google Sheets plugin needs sign-in before pushing rows.")
        raise RuntimeError(f"Failed to read Google Sheet tabs: {combined}")
    try:
        parsed = json.loads(out)
        if isinstance(parsed, list) and parsed:
            return str(parsed[0].get("title") or parsed[0].get("Title") or "Sheet1")
        if isinstance(parsed, dict):
            sheets = parsed.get("sheets") or []
            if sheets:
                return str(sheets[0].get("title") or sheets[0].get("Title") or "Sheet1")
    except Exception:
        pass
    return "Sheet1"


def _extract_spreadsheet_id(value: str) -> str:
    raw = str(value or "").strip()
    if not raw:
        return ""
    match = re.search(r"/spreadsheets/d/([a-zA-Z0-9_-]+)", raw)
    if match:
        return match.group(1)
    if "/" not in raw:
        return raw
    return ""


def _sheet_text(value: str) -> str:
    text = str(value or "").strip()
    if text and text[0] in ("+", "=", "-", "@"):
        return f"'{text}"
    return text


def push_to_google_sheet(payload: dict) -> dict:
    env = load_env()
    raw_webhook = (
        env.get("GOOGLE_SHEETS_WEBHOOK_URL") or os.environ.get("GOOGLE_SHEETS_WEBHOOK_URL") or ""
    ).strip()
    extracted_from_url = _extract_spreadsheet_id(raw_webhook)
    spreadsheet_id = (
        _extract_spreadsheet_id(str(payload.get("spreadsheetId") or ""))
        or _extract_spreadsheet_id(str(env.get("GOOGLE_SHEET_ID") or ""))
        or extracted_from_url
        or TARGET_SPREADSHEET_ID
    )

    student_name = str(payload.get("studentName") or "").strip()
    mobile_number = str(payload.get("mobileNumber") or payload.get("phone") or "Not provided").strip() or "Not provided"
    job_role = str(payload.get("jobRole") or payload.get("role") or "").strip()
    company_name = str(payload.get("companyName") or payload.get("company") or "").strip()
    package_lpa = str(payload.get("packageLpa") or payload.get("package") or "").strip()
    schedule_category = str(payload.get("scheduleCategory") or "Online Assessment").strip()
    schedule_title = str(payload.get("scheduleTitle") or payload.get("assessmentType") or "").strip()
    scheduled_at = str(payload.get("scheduledAt") or "").strip()
    duration = str(payload.get("duration") or "").strip()
    platform = str(payload.get("platform") or "").strip()
    student_email = str(payload.get("studentEmail") or "").strip()
    logged_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    if not student_name or not job_role or not company_name or not scheduled_at:
        raise ValueError("studentName, jobRole, companyName, and scheduledAt are required")

    row_values = [
        student_name,
        _sheet_text(mobile_number),
        job_role,
        company_name,
        package_lpa,
        schedule_category,
        schedule_title,
        scheduled_at,
        duration,
        platform,
        student_email,
        logged_at,
        "Pending Voice Call" if payload.get("triggerVoiceCall", True) else "Manual Only",
    ]

    # Only POST HTTP if raw_webhook is a real webhook endpoint (e.g., Google Apps Script /exec), not a regular Google Sheet share URL
    is_real_webhook = bool(raw_webhook) and "docs.google.com/spreadsheets" not in raw_webhook.lower()
    if is_real_webhook:
        req = urllib.request.Request(
            raw_webhook,
            data=json.dumps(
                {
                    "spreadsheetId": spreadsheet_id,
                    "headers": GOOGLE_SHEET_HEADERS,
                    "row": row_values,
                    "record": {
                        "studentName": student_name,
                        "mobileNumber": mobile_number,
                        "role": job_role,
                        "company": company_name,
                        "package": package_lpa,
                        "scheduleCategory": schedule_category,
                        "scheduleTitle": schedule_title,
                        "scheduledAt": scheduled_at,
                        "duration": duration,
                        "platform": platform,
                        "studentEmail": student_email,
                        "loggedAt": logged_at,
                    },
                }
            ).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, context=ssl_context(), timeout=15) as resp:
            body_text = resp.read().decode("utf-8", errors="replace")
        return {
            "ok": True,
            "via": "webhook",
            "spreadsheetId": spreadsheet_id,
            "row": row_values,
            "response": body_text[:200],
        }

    tab_name = _resolve_first_sheet_name(spreadsheet_id)
    safe_tab = f"'{tab_name}'" if any(ch in tab_name for ch in (" ", "-", ":")) else tab_name

    # Check whether header row A1:M1 already exists
    rc_read, out_read, err_read = _run_gsheets_cmd(
        ["readonly", "read", spreadsheet_id, f"{safe_tab}!A1:M1", "--json"]
    )
    needs_headers = True
    if rc_read == 0 and out_read:
        try:
            existing = json.loads(out_read)
            rows = existing if isinstance(existing, list) else existing.get("values") or existing.get("rows") or []
            if rows and any(str(cell).strip() for cell in (rows[0] if isinstance(rows[0], list) else [])):
                needs_headers = False
        except Exception:
            pass

    batch_ops = []
    if needs_headers:
        batch_ops.append({"op": "write", "range": f"{safe_tab}!A1:M1", "data": [GOOGLE_SHEET_HEADERS]})
    batch_ops.append({"op": "append", "range": f"{safe_tab}!A1", "data": [row_values]})

    with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False, encoding="utf-8") as tmp:
        json.dump(batch_ops, tmp)
        tmp_path = tmp.name

    try:
        rc_write, out_write, err_write = _run_gsheets_cmd(["mutate", "batch", spreadsheet_id, "-f", tmp_path])
        if rc_write != 0:
            combined = f"{out_write}\n{err_write}".strip()
            raise RuntimeError(f"Failed to push row to Google Sheet: {combined}")
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass

    result = {
        "ok": True,
        "via": "gsheets_cli",
        "spreadsheetId": spreadsheet_id,
        "sheet": tab_name,
        "headersCreated": needs_headers,
        "row": row_values,
    }

    if payload.get("triggerVoiceCall", True):
        try:
            _, _, sheet_rows = read_google_sheet_rows(spreadsheet_id)
            target_row = sheet_rows[-1] if sheet_rows else {
                "rowNumber": 2,
                "studentName": student_name,
                "mobileNumber": mobile_number,
                "role": job_role,
                "company": company_name,
                "package": package_lpa,
                "scheduleCategory": schedule_category,
                "scheduleTitle": schedule_title,
                "dateTime": scheduled_at,
                "duration": duration,
                "platform": platform,
                "studentEmail": student_email,
            }
            call_res = trigger_vanni_call_for_sheet_row(target_row, spreadsheet_id, safe_tab)
            result["voiceCall"] = call_res
        except Exception as exc:
            result["voiceCall"] = {"ok": False, "error": str(exc)}

    return result


def _vanni_credentials() -> tuple[str, str, str, str]:
    env = load_env()
    base_url = (env.get("VANNI_API_URL") or os.environ.get("VANNI_API_URL") or VANNI_API_BASE_URL).rstrip("/")
    api_key = (env.get("VANNI_API_KEY") or os.environ.get("VANNI_API_KEY") or "").strip()
    workspace_key = (env.get("VANNI_WORKSPACE_KEY") or os.environ.get("VANNI_WORKSPACE_KEY") or "").strip()
    agent_id = (env.get("VANNI_AGENT_ID") or os.environ.get("VANNI_AGENT_ID") or VANNI_DEFAULT_AGENT_ID).strip()
    if not api_key or not workspace_key:
        raise RuntimeError("VANNI_API_KEY or VANNI_WORKSPACE_KEY is missing in .env")
    return base_url, api_key, workspace_key, agent_id


def _vanni_request(path: str, method: str = "GET", body: dict | None = None) -> dict:
    base_url, api_key, workspace_key, _ = _vanni_credentials()
    headers = {
        "X-API-Key": api_key,
        "X-Workspace-Key": workspace_key,
        "Content-Type": "application/json",
        "User-Agent": "HireTrack/1.0",
    }
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(f"{base_url}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, context=ssl_context(), timeout=20) as resp:
            raw = resp.read().decode("utf-8", errors="replace").strip()
            return json.loads(raw) if raw else {"ok": True}
    except urllib.error.HTTPError as exc:
        err_raw = exc.read().decode("utf-8", errors="replace")
        try:
            err_json = json.loads(err_raw)
        except Exception:
            err_json = {"message": err_raw}
        msg = (
            (err_json.get("error") or {}).get("message")
            if isinstance(err_json.get("error"), dict)
            else err_json.get("detail") or err_json.get("message") or err_raw
        )
        raise RuntimeError(f"Vaani API HTTP {exc.code}: {msg}")


def _format_vanni_phone(raw_phone: str) -> str:
    digits = re.sub(r"\D", "", str(raw_phone or ""))
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise ValueError(
            f"Candidate mobile number '{raw_phone}' in Google Sheet is not a valid 10-digit Indian mobile number."
        )
    return f"+91{digits}"


def read_google_sheet_rows(spreadsheet_id: str = "") -> tuple[str, str, list[dict]]:
    env = load_env()
    raw_webhook = (
        env.get("GOOGLE_SHEETS_WEBHOOK_URL") or os.environ.get("GOOGLE_SHEETS_WEBHOOK_URL") or ""
    ).strip()
    sid = (
        _extract_spreadsheet_id(spreadsheet_id)
        or _extract_spreadsheet_id(str(env.get("GOOGLE_SHEET_ID") or ""))
        or _extract_spreadsheet_id(raw_webhook)
        or TARGET_SPREADSHEET_ID
    )
    tab_name = _resolve_first_sheet_name(sid)
    safe_tab = f"'{tab_name}'" if any(ch in tab_name for ch in (" ", "-", ":")) else tab_name
    rc, out, err = _run_gsheets_cmd(["readonly", "read", sid, f"{safe_tab}!A1:M500", "--json"])
    if rc != 0:
        raise RuntimeError(f"Failed to read Google Sheet rows: {out or err}")
    parsed = json.loads(out or "[]")
    if isinstance(parsed, dict):
        raw_rows = parsed.get("values") or parsed.get("rows") or []
    else:
        raw_rows = parsed if isinstance(parsed, list) else []

    records = []
    for idx, row in enumerate(raw_rows[1:], start=2):
        if not isinstance(row, list) or not any(str(c).strip() for c in row):
            continue
        def cell(i: int) -> str:
            return str(row[i]).strip() if i < len(row) and row[i] is not None else ""

        records.append({
            "rowNumber": idx,
            "studentName": cell(0),
            "mobileNumber": cell(1),
            "role": cell(2),
            "company": cell(3),
            "package": cell(4),
            "scheduleCategory": cell(5) or "Online Assessment",
            "scheduleTitle": cell(6),
            "dateTime": cell(7),
            "duration": cell(8),
            "platform": cell(9),
            "studentEmail": cell(10),
            "loggedAt": cell(11),
            "voiceCallStatus": cell(12),
        })
    return sid, safe_tab, records


def _update_sheet_call_status(spreadsheet_id: str, safe_tab: str, row_number: int, status_text: str):
    if not row_number or row_number < 2:
        return
    ops = [{"op": "write", "range": f"{safe_tab}!M{row_number}", "data": [[_sheet_text(status_text)]]}]
    with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False, encoding="utf-8") as tmp:
        json.dump(ops, tmp)
        tmp_path = tmp.name
    try:
        _run_gsheets_cmd(["mutate", "batch", spreadsheet_id, "-f", tmp_path])
    finally:
        try:
            os.remove(tmp_path)
        except OSError:
            pass


def _clean_spoken_phrase(text: str) -> str:
    cleaned = str(text or "").strip()
    cleaned = cleaned.replace("&", " and ").replace("–", " to ").replace("—", ", ")
    cleaned = cleaned.replace("/", " or ")
    cleaned = re.sub(r"[()\[\]]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _spoken_package(pkg: str) -> str:
    cleaned = _clean_spoken_phrase(pkg)
    cleaned = re.sub(r"(\d+)\s*-\s*(\d+)", r"\1 to \2", cleaned)
    cleaned = re.sub(r"\bLPA\b", "lakhs per annum", cleaned, flags=re.IGNORECASE)
    return cleaned or "a competitive package"


def _spoken_date_time(dt_str: str) -> str:
    raw = str(dt_str or "").strip()
    for fmt in ("%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M", "%Y-%m-%d %H:%M:%S"):
        try:
            dt = datetime.strptime(raw, fmt)
            return dt.strftime("%d %B %Y at %I:%M %p").lstrip("0").replace(" 0", " ")
        except ValueError:
            pass
    return _clean_spoken_phrase(raw) or "the upcoming slot"


def trigger_vanni_call_for_sheet_row(row_rec: dict, spreadsheet_id: str, safe_tab: str) -> dict:
    _, _, _, default_agent_id = _vanni_credentials()
    student_name = str(row_rec.get("studentName") or "Candidate").strip()
    mobile_raw = str(row_rec.get("mobileNumber") or "").strip()
    role = _clean_spoken_phrase(str(row_rec.get("role") or "Software Engineer"))
    company = _clean_spoken_phrase(str(row_rec.get("company") or "Partner Company"))
    package = _spoken_package(str(row_rec.get("package") or "Competitive Package"))
    schedule_category = _clean_spoken_phrase(str(row_rec.get("scheduleCategory") or "Online Assessment"))
    schedule_title = _clean_spoken_phrase(str(row_rec.get("scheduleTitle") or schedule_category))
    date_time = _spoken_date_time(str(row_rec.get("dateTime") or "Upcoming"))
    duration = _clean_spoken_phrase(str(row_rec.get("duration") or "60 minutes"))
    duration = re.sub(r"\bmins\b", "minutes", duration, flags=re.IGNORECASE)
    platform = _clean_spoken_phrase(str(row_rec.get("platform") or "the online portal"))
    row_number = int(row_rec.get("rowNumber") or 0)

    e164_phone = _format_vanni_phone(mobile_raw)
    spoken_summary = (
        f"Congratulations {student_name}. Your resume has been shortlisted. "
        f"{company} would like to invite you for your {schedule_title} for the role of {role}, "
        f"with a package of {package}. "
        f"It is scheduled on {date_time}, for {duration}, on {platform}. "
        f"We have also sent all the details to your email and updated your Student Portal."
    )

    call_payload = {
        "phone_number": e164_phone,
        "agent_id": default_agent_id,
        "customer_name": student_name,
        "variables": {
            "student_name": student_name,
            "lead_name": student_name,
            "role": role,
            "company": company,
            "package": package,
            "schedule_category": schedule_category,
            "schedule_type": schedule_title,
            "date_time": date_time,
            "duration": duration,
            "platform": platform,
        },
        "metadata": {
            "source": "google_sheet",
            "spreadsheet_id": spreadsheet_id,
            "sheet_row": row_number,
            "student_name": student_name,
            "mobile_number": e164_phone,
            "role": role,
            "company": company,
            "package": package,
            "schedule_category": schedule_category,
            "schedule_type": schedule_title,
            "date_time": date_time,
        },
        "custom_instructions": (
            f"Speak calmly, warmly, and politely without breaks or rushing. Deliver this smoothly: {spoken_summary}"
        ),
        "notes": f"{company} | {role} ({package}) | {schedule_title} on {date_time}",
    }

    try:
        call_res = _vanni_request("/calls", method="POST", body=call_payload)
        call_id = str(call_res.get("call_id") or "")
        status = str(call_res.get("status") or "initiated")
        short_id = call_id[:8] if call_id else ""
        status_note = f"{status} ({short_id}) @ {datetime.now().strftime('%H:%M')}"
        _update_sheet_call_status(spreadsheet_id, safe_tab, row_number, status_note)
        return {
            "ok": True,
            "callId": call_id,
            "callSid": call_res.get("call_sid"),
            "status": status,
            "callerId": call_res.get("caller_id") or "+918064525483",
            "dialedNumber": e164_phone,
            "route": call_res.get("route"),
            "rowNumber": row_number,
            "spokenSummary": spoken_summary,
        }
    except Exception as exc:
        err_msg = str(exc)
        _update_sheet_call_status(spreadsheet_id, safe_tab, row_number, f"Failed: {err_msg[:80]}")
        raise RuntimeError(err_msg)


def handle_voice_call_from_sheet(payload: dict) -> dict:
    sid, safe_tab, records = read_google_sheet_rows(str(payload.get("spreadsheetId") or ""))
    if not records:
        raise ValueError("No candidate rows found in the Google Sheet yet.")

    if payload.get("allPending"):
        pending = [r for r in records if not r.get("voiceCallStatus") or r["voiceCallStatus"].startswith("Pending") or r["voiceCallStatus"].startswith("Failed")]
        if not pending:
            return {"ok": True, "triggered": 0, "results": [], "message": "No pending rows to call in Google Sheet."}
        results = []
        for row_rec in pending:
            try:
                results.append(trigger_vanni_call_for_sheet_row(row_rec, sid, safe_tab))
            except Exception as exc:
                results.append({"ok": False, "rowNumber": row_rec["rowNumber"], "studentName": row_rec["studentName"], "error": str(exc)})
        return {"ok": True, "spreadsheetId": sid, "triggered": len(results), "results": results}

    target = None
    if payload.get("rowNumber"):
        rn = int(payload["rowNumber"])
        target = next((r for r in records if r["rowNumber"] == rn), None)
    if not target:
        email_q = str(payload.get("studentEmail") or "").strip().lower()
        name_q = str(payload.get("studentName") or "").strip().lower()
        role_q = str(payload.get("jobRole") or payload.get("role") or "").strip().lower()
        company_q = str(payload.get("companyName") or payload.get("company") or "").strip().lower()
        for r in reversed(records):
            email_ok = not email_q or r["studentEmail"].lower() == email_q
            name_ok = not name_q or r["studentName"].lower() == name_q
            role_ok = not role_q or r["role"].lower() == role_q
            comp_ok = not company_q or r["company"].lower() == company_q
            if email_ok and name_ok and role_ok and comp_ok:
                target = r
                break
    if not target:
        target = records[-1]

    call_res = trigger_vanni_call_for_sheet_row(target, sid, safe_tab)
    return {
        "ok": True,
        "spreadsheetId": sid,
        "candidate": target,
        "call": call_res,
    }


def handle_voice_agent_calls_list() -> dict:
    _, _, _, agent_id = _vanni_credentials()
    agent = _vanni_request(f"/agents/{agent_id}")
    calls = _vanni_request("/calls?limit=15")
    return {
        "ok": True,
        "agent": {
            "id": agent.get("id"),
            "name": agent.get("name"),
            "status": agent.get("status"),
            "assignedDid": agent.get("assigned_did"),
            "voice": agent.get("voice"),
            "language": agent.get("language"),
        },
        "calls": calls.get("data") or [],
    }


def run_groq_student_diagnostics(payload: dict) -> dict:
    student = payload.get("student", {})
    jd = payload.get("jd", {})

    system_prompt = (
        "You are a strict, accurate AI Career & Resume Diagnostics Engine. "
        "Analyze the candidate's Master Profile strictly against the Target Company Job Description. "
        "NEVER invent fake metrics, fake jobs, or unverified skills. "
        "Return ONLY valid JSON matching this exact schema:\n"
        "{\n"
        '  "overallScore": number (0-100),\n'
        '  "subScores": {\n'
        '    "hardSkills": number (0-100),\n'
        '    "projectRelevance": number (0-100),\n'
        '    "experienceAlignment": number (0-100),\n'
        '    "atsClarity": number (0-100)\n'
        '  },\n'
        '  "missingKeywords": {\n'
        '    "mustHave": string[],\n'
        '    "niceToHave": string[]\n'
        '  },\n'
        '  "redFlags": [\n'
        '    { "id": string, "category": "weak_verb" | "unquantified" | "formatting", "sourceText": string, "issue": string, "suggestion": string }\n'
        '  ],\n'
        '  "microRoadmap": {\n'
        '    "focusSkills": string[],\n'
        '    "checklist": [{ "day": string, "task": string }],\n'
        '    "projectMiniFeature": { "targetProject": string, "featureTitle": string, "description": string }\n'
        '  },\n'
        '  "interviewQuestions": [\n'
        '    { "type": "Technical" | "Behavioral", "topic": string, "question": string, "whyAsked": string }\n'
        '  ]\n'
        "}"
    )

    user_prompt = (
        f"<CANDIDATE_PROFILE>\n{json.dumps(student, indent=2)}\n</CANDIDATE_PROFILE>\n\n"
        f"<TARGET_JD>\n{json.dumps(jd, indent=2)}\n</TARGET_JD>\n\n"
        "Provide 4-6 microRoadmap checklist items, 1 concrete projectMiniFeature, and exactly 10 tailored interviewQuestions (7 Technical, 3 Behavioral)."
    )

    result = call_groq_json(system_prompt, user_prompt)
    return {"ok": True, "provider": "groq", "diagnostics": result}


def run_groq_bullet_rewrite(payload: dict) -> dict:
    bullet = str(payload.get("bullet", "")).strip()
    jd = payload.get("jd", {})
    if not bullet:
        raise ValueError("bullet text is required")

    system_prompt = (
        "You are an Anti-Hallucination Resume Bullet Rewriter. "
        "Rewrite the given student resume bullet into 3 stronger, metric-oriented variations aligned with the target JD keywords. "
        "STRICT RULE: Never invent fake percentages, user counts, or technologies the student did not use. "
        "Where metrics are missing, insert explicit placeholders like [X%], [N ms], or [N users]. "
        'Return ONLY JSON: { "rewrites": [ { "angle": string, "text": string } ] } with exactly 3 items.'
    )
    user_prompt = (
        f"<ORIGINAL_BULLET>{bullet}</ORIGINAL_BULLET>\n"
        f"<TARGET_COMPANY>{jd.get('companyName', '')} - {jd.get('jobRole', '')}</TARGET_COMPANY>\n"
        f"<JD_SKILLS>{', '.join(jd.get('requiredSkills', []))}</JD_SKILLS>"
    )
    result = call_groq_json(system_prompt, user_prompt)
    return {"ok": True, "provider": "groq", "rewrites": result.get("rewrites", [])}


def neon_sql(query: str, params: list | None = None) -> dict:
    env = load_env()
    dsn = (
        env.get("DATABASE_URL")
        or env.get("NEON_CONNECTION_STRING")
        or os.environ.get("DATABASE_URL")
        or os.environ.get("NEON_CONNECTION_STRING", "")
    )
    if not dsn:
        raise RuntimeError("DATABASE_URL or NEON_CONNECTION_STRING missing in .env")
    parsed = urllib.parse.urlparse(dsn)
    endpoint = f"https://{parsed.hostname}/sql"
    body = {"query": query}
    if params is not None:
        body["params"] = params
    encoded_body = json.dumps(body).encode("utf-8")

    last_exc: Exception | None = None
    for attempt in range(3):
        req = urllib.request.Request(
            endpoint,
            data=encoded_body,
            headers={
                "Content-Type": "application/json",
                "Neon-Connection-String": dsn,
                "Connection": "close",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, context=ssl_context(), timeout=12) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="ignore")
            last_exc = RuntimeError(f"Neon SQL HTTP {exc.code}: {detail}")
            if exc.code in (502, 503, 504, 429) and attempt < 2:
                time.sleep(0.2 * (2 ** attempt))
                continue
            raise last_exc from exc
        except (urllib.error.URLError, http.client.HTTPException, TimeoutError, OSError) as exc:
            last_exc = RuntimeError(f"Neon SQL connection error: {exc}")
            if attempt < 2:
                time.sleep(0.2 * (2 ** attempt))
                continue
            raise last_exc from exc

    raise last_exc or RuntimeError("Neon SQL request failed")


def ensure_neon_portal_table():
    pass  # Tables admins, companies, students, company_jobs, student_applications exist in Neon


def upsert_neon_admin(a: dict):
    ext_id = str(a.get("id") or f"adm-{a.get('email', '')}")
    email = str(a.get("email", "")).strip().lower()
    if not email:
        return
    name = str(a.get("name") or email.split("@")[0]).strip()
    raw_password = str(a.get("password") or "")
    pw = hash_password(raw_password) if raw_password else ""
    status = str(a.get("status") or "ACTIVE").upper()
    neon_sql(
        """
        INSERT INTO admins (external_id, name, email, password_hash, status, last_login_at)
        VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
        ON CONFLICT (email) DO UPDATE SET
          name = EXCLUDED.name,
          password_hash = COALESCE(NULLIF($4, ''), admins.password_hash),
          status = EXCLUDED.status,
          last_login_at = CURRENT_TIMESTAMP;
        """,
        [ext_id, name, email, pw, status],
    )


def upsert_neon_company(c: dict):
    ext_id = str(c.get("id") or f"rec-{c.get('email', '')}")
    email = str(c.get("email", "")).strip().lower()
    if not email:
        return
    name = str(c.get("name") or email.split("@")[0]).strip()
    raw_password = str(c.get("password") or "")
    pw = hash_password(raw_password) if raw_password else ""
    company_name = str(c.get("companyName") or "Partner Corp").strip()
    status = str(c.get("status") or "ACTIVE").upper()
    neon_sql(
        """
        INSERT INTO companies (external_id, contact_name, email, password_hash, company_name, status, last_login_at)
        VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
        ON CONFLICT (email) DO UPDATE SET
          contact_name = EXCLUDED.contact_name,
          password_hash = COALESCE(NULLIF($4, ''), companies.password_hash),
          company_name = EXCLUDED.company_name,
          status = EXCLUDED.status,
          last_login_at = CURRENT_TIMESTAMP;
        """,
        [ext_id, name, email, pw, company_name, status],
    )


def normalize_indian_phone(raw_phone: str) -> str:
    digits = re.sub(r"\D", "", str(raw_phone or ""))
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise ValueError("Please enter a valid 10-digit Indian mobile number starting with 6-9 (e.g. +91 98765 43210).")
    return f"+91 {digits[:5]} {digits[5:]}"


def upsert_neon_student(s: dict):
    ext_id = str(s.get("id") or f"stu-{s.get('email', '')}")
    email = str(s.get("email", "")).strip().lower()
    if not email:
        return
    name = str(s.get("name") or email.split("@")[0]).strip()
    anon = str(s.get("anonymizedId") or "CAND-0000")
    raw_phone = str(s.get("phone") or "").strip()
    phone = ""
    if raw_phone:
        try:
            phone = normalize_indian_phone(raw_phone)
        except ValueError:
            phone = raw_phone
    raw_password = str(s.get("password") or "")
    pw = hash_password(raw_password) if raw_password else ""
    branch = str(s.get("branch") or "B.Tech Engineering")
    branch_code = str(s.get("branchCode") or "CSE")
    batch = str(s.get("batch") or "2027")
    cgpa = str(s.get("cgpa") or "8.50")
    backlogs = int(s.get("backlogs") or 0)
    github_url = str(s.get("githubUrl") or "")
    portfolio_url = str(s.get("portfolioUrl") or "")
    resume_verified = bool(s.get("resumeVerified", False))
    indexed_in_faiss = bool(s.get("indexedInFaiss", False))
    status = str(s.get("status") or ("ACTIVE" if resume_verified else "PENDING_RESUME")).upper()
    resume_pdf_name = str(s.get("resumePdfName") or "")
    resume_pdf_base64 = str(s.get("resumePdfBase64") or "")
    neon_sql(
        """
        INSERT INTO students (
          external_id, name, anonymized_id, email, phone, password_hash, branch, branch_code, batch,
          cgpa, backlogs, github_url, portfolio_url, resume_verified, indexed_in_faiss, status,
          verified_skills, education, experiences, projects, resume_chunks, chunk_embeddings,
          raw_resume_text, resume_pdf_name, resume_pdf_base64, last_login_at
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9,
          $10, $11, $12, $13, $14, $15, $16,
          $17::jsonb, $18::jsonb, $19::jsonb, $20::jsonb, $21::jsonb, $22::jsonb,
          $23, $24, $25, CURRENT_TIMESTAMP
        )
        ON CONFLICT (email) DO UPDATE SET
          name = EXCLUDED.name,
          phone = CASE WHEN $5 <> '' THEN $5 ELSE students.phone END,
          password_hash = COALESCE(NULLIF($6, ''), students.password_hash),
          branch = EXCLUDED.branch,
          branch_code = EXCLUDED.branch_code,
          batch = EXCLUDED.batch,
          cgpa = EXCLUDED.cgpa,
          backlogs = EXCLUDED.backlogs,
          github_url = EXCLUDED.github_url,
          portfolio_url = EXCLUDED.portfolio_url,
          resume_verified = EXCLUDED.resume_verified,
          indexed_in_faiss = EXCLUDED.indexed_in_faiss,
          status = EXCLUDED.status,
          verified_skills = EXCLUDED.verified_skills,
          education = EXCLUDED.education,
          experiences = EXCLUDED.experiences,
          projects = EXCLUDED.projects,
          resume_chunks = EXCLUDED.resume_chunks,
          chunk_embeddings = EXCLUDED.chunk_embeddings,
          raw_resume_text = EXCLUDED.raw_resume_text,
          resume_pdf_name = CASE WHEN $24 <> '' THEN $24 ELSE students.resume_pdf_name END,
          resume_pdf_base64 = CASE WHEN $25 <> '' THEN $25 ELSE students.resume_pdf_base64 END,
          last_login_at = CURRENT_TIMESTAMP;
        """,
        [
            ext_id, name, anon, email, phone, pw, branch, branch_code, batch,
            cgpa, backlogs, github_url, portfolio_url, resume_verified, indexed_in_faiss, status,
            json.dumps(s.get("verifiedSkills") or []),
            json.dumps(s.get("education") or []),
            json.dumps(s.get("experiences") or []),
            json.dumps(s.get("projects") or []),
            json.dumps(s.get("resumeChunks") or []),
            json.dumps(s.get("chunkEmbeddings") or []),
            str(s.get("rawResumeText") or ""),
            resume_pdf_name,
            resume_pdf_base64,
        ],
    )


def upsert_neon_job(j: dict):
    ext_id = str(j.get("id") or "")
    if not ext_id:
        return
    neon_sql(
        """
        INSERT INTO company_jobs (
          external_id, company_external_id, company_name, job_role, package_lpa, work_mode, city,
          location, jd_full_text, required_skills, nice_to_have_skills, min_cgpa,
          eligible_branches, batch, max_backlogs, is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13::jsonb, $14, $15, $16)
        ON CONFLICT (external_id) DO UPDATE SET
          company_name = EXCLUDED.company_name,
          job_role = EXCLUDED.job_role,
          package_lpa = EXCLUDED.package_lpa,
          location = EXCLUDED.location,
          jd_full_text = EXCLUDED.jd_full_text,
          required_skills = EXCLUDED.required_skills,
          nice_to_have_skills = EXCLUDED.nice_to_have_skills,
          min_cgpa = EXCLUDED.min_cgpa,
          eligible_branches = EXCLUDED.eligible_branches,
          batch = EXCLUDED.batch,
          max_backlogs = EXCLUDED.max_backlogs,
          is_active = EXCLUDED.is_active;
        """,
        [
            ext_id,
            str(j.get("recruiterId") or ""),
            str(j.get("companyName") or ""),
            str(j.get("jobRole") or ""),
            str(j.get("packageLpa") or ""),
            str(j.get("workMode") or "Hybrid"),
            str(j.get("city") or "Bangalore"),
            str(j.get("location") or ""),
            str(j.get("jdFullText") or ""),
            json.dumps(j.get("requiredSkills") or []),
            json.dumps(j.get("niceToHaveSkills") or []),
            float(j.get("minCgpa") or 7.0),
            json.dumps(j.get("eligibleBranches") or []),
            int(j.get("batch") or 2027),
            int(j.get("maxBacklogs") or 0),
            bool(j.get("isActive", True)),
        ],
    )


def upsert_neon_application(app: dict):
    ext_id = str(app.get("id") or "")
    if not ext_id:
        return
    neon_sql(
        """
        INSERT INTO student_applications (
          external_id, student_external_id, job_external_id, stage, feedback, notes, timeline,
          offer_accepted, scheduled_assessment, scheduled_interview, applied_date, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9::jsonb, $10::jsonb, $11, $12)
        ON CONFLICT (external_id) DO UPDATE SET
          stage = EXCLUDED.stage,
          feedback = EXCLUDED.feedback,
          notes = EXCLUDED.notes,
          timeline = EXCLUDED.timeline,
          offer_accepted = EXCLUDED.offer_accepted,
          scheduled_assessment = COALESCE(EXCLUDED.scheduled_assessment, student_applications.scheduled_assessment),
          scheduled_interview = COALESCE(EXCLUDED.scheduled_interview, student_applications.scheduled_interview),
          updated_at = EXCLUDED.updated_at;
        """,
        [
            ext_id,
            str(app.get("studentId") or ""),
            str(app.get("jdId") or ""),
            str(app.get("stage") or "Wishlist"),
            str(app.get("feedback") or ""),
            str(app.get("notes") or ""),
            json.dumps(app.get("timeline") or []),
            bool(app.get("offerAccepted", False)),
            json.dumps(app["scheduledAssessment"]) if app.get("scheduledAssessment") else None,
            json.dumps(app["scheduledInterview"]) if app.get("scheduledInterview") else None,
            str(app.get("appliedDate") or ""),
            str(app.get("updatedAt") or ""),
        ],
    )


def handle_db_state_get(include_pdf: bool = False) -> dict:
    pdf_col = ", resume_pdf_base64" if include_pdf else ""
    queries = {
        "adms": "SELECT external_id, name, email, status, last_login_at, created_at FROM admins ORDER BY id ASC;",
        "comps": "SELECT external_id, contact_name, email, company_name, status, last_login_at, created_at FROM companies ORDER BY id ASC;",
        "studs": (
            "SELECT external_id, name, anonymized_id, email, phone, branch, branch_code, batch, cgpa, backlogs, "
            "github_url, portfolio_url, resume_verified, indexed_in_faiss, status, "
            "verified_skills, education, experiences, projects, resume_chunks, chunk_embeddings, "
            f"raw_resume_text, resume_pdf_name{pdf_col}, last_login_at, created_at "
            "FROM students ORDER BY id ASC;"
        ),
        "jobs": "SELECT * FROM company_jobs ORDER BY id ASC;",
        "apps": "SELECT * FROM student_applications ORDER BY id ASC;",
    }
    with ThreadPoolExecutor(max_workers=5) as pool:
        futures = {k: pool.submit(neon_sql, q) for k, q in queries.items()}
        adms = futures["adms"].result().get("rows", [])
        comps = futures["comps"].result().get("rows", [])
        studs = futures["studs"].result().get("rows", [])
        jobs = futures["jobs"].result().get("rows", [])
        apps = futures["apps"].result().get("rows", [])

    if not adms and not comps and not studs:
        return {"ok": True, "state": None}

    state = {
        "admins": [
            {
                "id": r["external_id"],
                "name": r["name"],
                "email": r["email"],
                "role": "ADMIN",
                "status": r["status"],
                "lastLoginAt": r.get("last_login_at"),
                "createdAt": r.get("created_at"),
            }
            for r in adms
        ],
        "recruiters": [
            {
                "id": r["external_id"],
                "name": r["contact_name"],
                "email": r["email"],
                "role": "RECRUITER",
                "companyName": r["company_name"],
                "status": r["status"],
                "lastLoginAt": r.get("last_login_at"),
                "createdAt": r.get("created_at"),
            }
            for r in comps
        ],
        "students": [
            {
                "id": r["external_id"],
                "name": r["name"],
                "anonymizedId": r["anonymized_id"],
                "email": r["email"],
                "phone": r.get("phone") or "",
                "role": "STUDENT",
                "branch": r["branch"],
                "branchCode": r["branch_code"],
                "batch": r["batch"],
                "cgpa": r["cgpa"],
                "backlogs": r["backlogs"],
                "githubUrl": r["github_url"],
                "portfolioUrl": r["portfolio_url"],
                "resumeVerified": r["resume_verified"],
                "indexedInFaiss": r["indexed_in_faiss"],
                "status": r["status"],
                "verifiedSkills": r.get("verified_skills") or [],
                "education": r.get("education") or [],
                "experiences": r.get("experiences") or [],
                "projects": r.get("projects") or [],
                "resumeChunks": r.get("resume_chunks") or [],
                "chunkEmbeddings": r.get("chunk_embeddings") or [],
                "rawResumeText": r.get("raw_resume_text") or "",
                "resumePdfName": r.get("resume_pdf_name") or "",
                "resumePdfBase64": r.get("resume_pdf_base64") or "",
                "lastLoginAt": r.get("last_login_at"),
                "createdAt": r.get("created_at"),
            }
            for r in studs
        ],
        "jobs": [
            {
                "id": j["external_id"],
                "recruiterId": j["company_external_id"],
                "companyName": j["company_name"],
                "jobRole": j["job_role"],
                "packageLpa": j["package_lpa"],
                "workMode": j["work_mode"],
                "city": j["city"],
                "location": j["location"],
                "jdFullText": j["jd_full_text"],
                "requiredSkills": j.get("required_skills") or [],
                "niceToHaveSkills": j.get("nice_to_have_skills") or [],
                "minCgpa": j["min_cgpa"],
                "eligibleBranches": j.get("eligible_branches") or [],
                "batch": j["batch"],
                "maxBacklogs": j["max_backlogs"],
                "isActive": j["is_active"],
            }
            for j in jobs
        ],
        "applications": [
            {
                "id": ap["external_id"],
                "studentId": ap["student_external_id"],
                "jdId": ap["job_external_id"],
                "stage": ap["stage"],
                "feedback": ap.get("feedback") or "",
                "notes": ap.get("notes") or "",
                "timeline": ap.get("timeline") or [],
                "offerAccepted": bool(ap.get("offer_accepted")),
                "scheduledAssessment": ap.get("scheduled_assessment"),
                "scheduledInterview": ap.get("scheduled_interview"),
                "appliedDate": ap.get("applied_date") or "",
                "updatedAt": ap.get("updated_at") or "",
            }
            for ap in apps
        ],
    }
    return {"ok": True, "state": state}


def handle_db_sync(payload: dict) -> dict:
    state = payload.get("state") or {}
    errors = []
    tasks = []
    for a in state.get("admins") or []:
        tasks.append((f"admin:{a.get('email')}", upsert_neon_admin, a))
    for c in state.get("recruiters") or []:
        tasks.append((f"company:{c.get('email')}", upsert_neon_company, c))
    for s in state.get("students") or []:
        tasks.append((f"student:{s.get('email')}", upsert_neon_student, s))
    for j in state.get("jobs") or []:
        tasks.append((f"job:{j.get('id')}", upsert_neon_job, j))
    for ap in state.get("applications") or []:
        tasks.append((f"app:{ap.get('id')}", upsert_neon_application, ap))

    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [(label, pool.submit(fn, item)) for label, fn, item in tasks]
        for label, fut in futs:
            try:
                fut.result()
            except Exception as exc:
                errors.append(f"{label}:{exc}")
    if errors:
        return {"ok": False, "errors": errors}
    return {"ok": True}


def handle_db_login(payload: dict) -> dict:
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    specs = (
        ("students", "STUDENT", "external_id, name, email, phone, password_hash, status"),
        ("companies", "RECRUITER", "external_id, contact_name AS name, email, password_hash, company_name, status"),
        ("admins", "ADMIN", "external_id, name, email, password_hash, status"),
    )
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = [
            (table, role, pool.submit(neon_sql, f"SELECT {cols} FROM {table} WHERE LOWER(email) = $1 LIMIT 1;", [email]))
            for table, role, cols in specs
        ]
        results = [(table, role, fut.result().get("rows", [])) for table, role, fut in futures]
    for table, role, rows in results:
        if rows:
            row = rows[0]
            stored_password = str(row.get("password_hash") or "")
            if not verify_password(stored_password, password):
                return {"ok": False, "error": "Invalid credentials"}
            if not stored_password.startswith("pbkdf2_sha256$"):
                neon_sql(
                    f"UPDATE {table} SET password_hash = $1 WHERE LOWER(email) = $2;",
                    [hash_password(password), email],
                )
            neon_sql(f"UPDATE {table} SET last_login_at = CURRENT_TIMESTAMP WHERE LOWER(email) = $1;", [email])
            user_obj = {
                "id": row.get("external_id"),
                "email": row.get("email"),
                "phone": row.get("phone") or "",
                "role": role,
                "name": row.get("name"),
                "companyName": row.get("company_name"),
                "status": row.get("status"),
            }
            session_info = issue_jwt_session(user_obj)
            return {
                "ok": True,
                "table": table,
                "user": user_obj,
                "token": session_info["token"],
                "session": {"jti": session_info["jti"], "expiresAt": session_info["expiresAt"]},
            }
    return {"ok": False, "error": "User not found in Neon PostgreSQL"}


def handle_db_register(payload: dict) -> dict:
    user = payload.get("user") or {}
    role = str(user.get("role", "STUDENT")).upper()
    email = str(user.get("email") or "").strip().lower()
    password = str(user.get("password") or "")
    name = str(user.get("name") or "").strip()
    if not name or not email or not password:
        raise ValueError("Name, email, and password are required")
    if role not in {"STUDENT", "RECRUITER", "ADMIN"}:
        raise ValueError("Unsupported account role")
    if role == "RECRUITER" and not str(user.get("companyName") or "").strip():
        raise ValueError("Company name is required")
    if role == "STUDENT":
        user = {**user, "phone": normalize_indian_phone(str(user.get("phone") or ""))}
    existing = neon_sql(
        """
        SELECT email FROM students WHERE LOWER(email) = $1
        UNION ALL
        SELECT email FROM companies WHERE LOWER(email) = $1
        UNION ALL
        SELECT email FROM admins WHERE LOWER(email) = $1
        LIMIT 1;
        """,
        [email],
    ).get("rows", [])
    if existing:
        raise ValueError("An account with this email already exists")
    if role == "ADMIN":
        upsert_neon_admin(user)
    elif role == "RECRUITER":
        upsert_neon_company(user)
    else:
        upsert_neon_student(user)
    session_user = {
        "id": user.get("id") or "",
        "email": email,
        "phone": user.get("phone", ""),
        "role": role,
        "name": name,
        "companyName": user.get("companyName") or "",
        "status": user.get("status") or ("PENDING_RESUME" if role == "STUDENT" else "ACTIVE"),
    }
    session_info = issue_jwt_session(session_user)
    return {
        "ok": True,
        "table": "admins" if role == "ADMIN" else "companies" if role == "RECRUITER" else "students",
        "phone": user.get("phone", ""),
        "token": session_info["token"],
        "session": {"jti": session_info["jti"], "expiresAt": session_info["expiresAt"]},
    }


def _normalize_multiline_text(text: str) -> str:
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in str(text or "").splitlines()]
    return "\n".join(ln for ln in lines if ln).strip()


def extract_resume_text(file_name: str, raw_bytes: bytes) -> str:
    lower = file_name.lower()
    if lower.endswith(".docx"):
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
            xml_bytes = zf.read("word/document.xml")
        root = ET.fromstring(xml_bytes)
        texts = [el.text for el in root.iter() if el.tag.endswith("}t") and el.text]
        return _normalize_multiline_text("\n".join(texts))

    if lower.endswith(".pdf"):
        # 1. Primary: pypdf
        try:
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(raw_bytes))
            pages = [_normalize_multiline_text(p.extract_text() or "") for p in reader.pages]
            joined = "\n".join(p for p in pages if p).strip()
            if joined:
                return joined
        except Exception:
            pass

        # 2. Secondary: pdfminer.high_level
        try:
            from pdfminer.high_level import extract_text as pdfminer_extract_text
            extracted = _normalize_multiline_text(pdfminer_extract_text(io.BytesIO(raw_bytes)) or "")
            if extracted:
                return extracted
        except Exception:
            pass

        # 3. Fallback: pdfplumber
        try:
            import pdfplumber
            with pdfplumber.open(io.BytesIO(raw_bytes)) as pdf:
                pages = [_normalize_multiline_text(p.extract_text() or "") for p in pdf.pages]
                joined = "\n".join(p for p in pages if p).strip()
                if joined:
                    return joined
        except Exception:
            pass

        # 4. Pure-Python PDF stream fallback
        chunks = []
        for m in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", raw_bytes, re.S):
            stream_data = m.group(1)
            try:
                decompressed = zlib.decompress(stream_data)
            except Exception:
                decompressed = stream_data
            for tm in re.finditer(rb"\(([^()\\]*(?:\\.[^()\\]*)*)\)", decompressed):
                try:
                    chunks.append(tm.group(1).decode("latin-1", errors="ignore"))
                except Exception:
                    pass
        if chunks:
            return _normalize_multiline_text("\n".join(chunks))

    return _normalize_multiline_text(raw_bytes.decode("utf-8", errors="ignore"))


def chunk_preserved_text(text: str, chunk_size: int = 750, overlap: int = 120) -> list[str]:
    try:
        from langchain_text_splitters import RecursiveCharacterTextSplitter
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=chunk_size,
            chunk_overlap=overlap,
            separators=["\n\n", "\n", ". ", " ", ""],
        )
        chunks = [c.strip() for c in splitter.split_text(text) if c.strip()]
        if chunks:
            return chunks
    except Exception:
        pass

    words = text.split()
    if not words:
        return []
    chunks = []
    step = max(1, 160 - 25)
    for start in range(0, len(words), step):
        part = " ".join(words[start : start + 160]).strip()
        if part:
            chunks.append(part)
        if start + 160 >= len(words):
            break
    return chunks


def run_groq_recruiter_agent(payload: dict) -> dict:
    question = str(payload.get("question", "")).strip()
    if not question:
        raise ValueError("question is required")
    student = payload.get("student")
    students = payload.get("students") or ([student] if student else [])
    jd = payload.get("jd")

    try:
        from langchain_core.documents import Document
    except ImportError:
        Document = None  # type: ignore

    docs = []
    for s in students:
        anon_id = s.get("anonymizedId") or "Candidate"
        profile_summary = (
            f"Candidate {anon_id} | Branch: {s.get('branch', '')} ({s.get('branchCode', '')}) | "
            f"Batch: {s.get('batch', '')} | CGPA: {s.get('cgpa', '')} | Backlogs: {s.get('backlogs', 0)} | "
            f"Skills: {', '.join(s.get('verifiedSkills') or [])} | "
            f"GitHub: {s.get('githubUrl', '')}"
        )
        docs.append((anon_id, "profile", profile_summary))
        for ex in s.get("experiences") or []:
            docs.append((anon_id, "experience", f"{ex.get('role', '')} at {ex.get('org', '')} ({ex.get('duration', '')}): {ex.get('highlights', '')}"))
        for pr in s.get("projects") or []:
            docs.append((anon_id, "project", f"{pr.get('title', '')} [{', '.join(pr.get('tech') or [])}]: {pr.get('description', '')}"))
        for idx, ch in enumerate(s.get("resumeChunks") or []):
            docs.append((anon_id, f"pdf_chunk_{idx + 1}", ch))

    q_tokens = set(re.findall(r"[a-z0-9]+", question.lower()))
    scored = []
    for anon_id, kind, content in docs:
        c_tokens = set(re.findall(r"[a-z0-9]+", content.lower()))
        overlap = len(q_tokens & c_tokens)
        base_boost = 1 if kind == "profile" else 0
        if Document is not None:
            doc_obj = Document(page_content=content, metadata={"candidate": anon_id, "source": kind})
            scored.append((overlap + base_boost, doc_obj))
        else:
            scored.append((overlap + base_boost, {"page_content": content, "metadata": {"candidate": anon_id, "source": kind}}))

    scored.sort(key=lambda item: item[0], reverse=True)
    top_docs = scored[:8]
    context_lines = []
    retrieved = []
    for _, doc in top_docs:
        meta = doc.metadata if hasattr(doc, "metadata") else doc["metadata"]
        txt = doc.page_content if hasattr(doc, "page_content") else doc["page_content"]
        context_lines.append(f"[{meta['candidate']} • {meta['source']}] {txt}")
        retrieved.append({"candidate": meta["candidate"], "source": meta["source"], "excerpt": txt[:180]})

    jd_ctx = ""
    if jd:
        jd_ctx = f"\n<TARGET_JOB>{jd.get('companyName', '')} - {jd.get('jobRole', '')} | Required: {', '.join(jd.get('requiredSkills') or [])}</TARGET_JOB>"

    system_prompt = (
        "You are HireTrack Recruiter AI Agent powered by Groq + LangChain document retrieval. "
        "Answer the recruiter's question in a clean, easy-to-read TABULAR format strictly using ONLY the retrieved student records and PDF chunks. "
        "Refer to candidates by their anonymized ID (e.g., CAND-4821). Never invent skills, metrics, or facts not in the context. "
        "Return ONLY valid JSON matching:\n"
        "{\n"
        '  "answer": "One crisp summary sentence.",\n'
        '  "table": {\n'
        '    "columns": ["Candidate", "Attribute", "Details", "Source"],\n'
        '    "rows": [["CAND-4821", "CGPA & Branch", "9.12 • B.Tech CSE", "Profile"]]\n'
        "  }\n"
        "}"
    )
    user_prompt = (
        f"<RETRIEVED_CHUNKS>\n" + "\n".join(context_lines) + f"\n</RETRIEVED_CHUNKS>{jd_ctx}\n"
        f"<QUESTION>{question}</QUESTION>"
    )
    result = call_groq_json(system_prompt, user_prompt)
    table = result.get("table")
    if not isinstance(table, dict) or not isinstance(table.get("columns"), list) or not isinstance(table.get("rows"), list):
        table = {
            "columns": ["Candidate", "Source", "Extracted Details"],
            "rows": [[r["candidate"], r["source"], r["excerpt"]] for r in retrieved[:5]],
        }
    return {
        "ok": True,
        "provider": "groq+langchain",
        "answer": result.get("answer", "Tabular breakdown generated from verified records."),
        "table": table,
        "retrievedChunks": retrieved,
    }


def compute_chunk_vectors(chunks: list[str], dim: int = 16) -> list[list[float]]:
    vectors = []
    for chunk in chunks:
        digest = hashlib.sha256(chunk.encode("utf-8")).digest()
        raw_vec = [((b / 255.0) * 2.0 - 1.0) for b in digest[:dim]]
        norm = math.sqrt(sum(v * v for v in raw_vec)) or 1.0
        vectors.append([round(v / norm, 4) for v in raw_vec])
    return vectors


def run_groq_parse_resume(payload: dict) -> dict:
    # Enforce "first-login only" rule unless explicitly requested by user re-upload
    existing_chunks = int(payload.get("existingChunksCount") or 0)
    is_first_login = payload.get("isFirstLogin", True)
    explicit_reprocess = bool(payload.get("explicitReprocess", False))
    if (existing_chunks > 0 or not is_first_login) and not explicit_reprocess:
        return {
            "ok": True,
            "skipped": True,
            "reason": "Chunks and embeddings already exist for this student after first login.",
        }

    file_name = str(payload.get("fileName", "resume.pdf"))
    if not file_name.lower().endswith(".pdf"):
        raise ValueError("Only PDF resumes (.pdf) are accepted.")
    file_b64 = str(payload.get("fileBase64", ""))
    if not file_b64:
        raise ValueError("fileBase64 is required")
    if "," in file_b64:
        file_b64 = file_b64.split(",", 1)[1]
    raw_bytes = base64.b64decode(file_b64)
    extracted_text = extract_resume_text(file_name, raw_bytes)
    if len(extracted_text) < 20:
        raise ValueError("Could not extract readable text from this file. Try a text-based PDF or DOCX.")

    chunks = chunk_preserved_text(extracted_text)
    embeddings = compute_chunk_vectors(chunks)

    system_prompt = (
        "You are an expert ATS Resume Parser. Extract structured JSON strictly from the given resume text.\n"
        "Preserve facts accurately without inventing details. Return ONLY valid JSON matching:\n"
        "{\n"
        '  "cgpa": string,\n'
        '  "branchCode": string,\n'
        '  "batch": string,\n'
        '  "githubUrl": string,\n'
        '  "portfolioUrl": string,\n'
        '  "skills": string[],\n'
        '  "education": [{ "id": string, "degree": string, "institution": string, "period": string }],\n'
        '  "experiences": [{ "id": string, "role": string, "org": string, "duration": string, "highlights": string }],\n'
        '  "projects": [{ "id": string, "title": string, "tech": string[], "description": string }]\n'
        "}"
    )
    parsed = call_groq_json(system_prompt, f"<RESUME_TEXT>\n{extracted_text[:12000]}\n</RESUME_TEXT>")
    parsed["rawText"] = extracted_text[:12000]
    ai_plagiarism = detect_ai_plagiarism(extracted_text, chunks)
    return {
        "ok": True,
        "provider": "groq",
        "extracted_details": parsed,
        "parsed": parsed,
        "chunks": chunks,
        "embeddings": embeddings,
        "aiPlagiarism": ai_plagiarism,
    }


AI_PLAGIARISM_BOILERPLATE_PHRASES = [
    "results-driven professional",
    "passionate about leveraging",
    "proven track record of",
    "spearheaded cross-functional",
    "dynamic and detail-oriented",
    "facilitated seamless integration",
    "orchestrated end-to-end",
    "demonstrated expertise in",
    "cutting-edge technologies",
    "fast-paced environment",
    "synergistic",
    "leveraged advanced",
    "streamlined workflows to drive",
    "hardworking individual seeking",
    "innovative solutions to complex problems",
    "highly motivated self-starter",
    "detail-oriented team player",
    "committed to continuous learning and growth",
]


def detect_ai_plagiarism(raw_text: str, chunks: list[str] | None = None) -> dict:
    text = str(raw_text or "").strip()
    if not text:
        return {"ok": True, "flaggedSegments": [], "flaggedCount": 0, "plagiarismPercent": 0, "provider": "deterministic"}

    lower_text = text.lower()
    seen_lower: set[str] = set()
    flagged: list[dict] = []

    for phrase in AI_PLAGIARISM_BOILERPLATE_PHRASES:
        start = 0
        while True:
            idx = lower_text.find(phrase, start)
            if idx == -1:
                break
            verbatim = text[idx : idx + len(phrase)]
            key = verbatim.lower()
            if key not in seen_lower:
                seen_lower.add(key)
                flagged.append({
                    "text": verbatim,
                    "reason": "Generic AI-generated resume template phrasing",
                })
            start = idx + len(phrase)

    env = load_env()
    provider = "deterministic"
    if env.get("GROQ_API_KEY") or os.environ.get("GROQ_API_KEY"):
        try:
            sys_prompt = (
                "You are an AI-Plagiarism Detector for uploaded student resumes. "
                "Inspect the resume text and identify ONLY sentences or clauses that look directly copied from generic LLM/ChatGPT resume templates or repetitive AI boilerplate. "
                "CRITICAL: Each flagged 'text' MUST be an EXACT verbatim substring copied character-for-character from the input resume text. Never alter punctuation or invent text. "
                'Return ONLY JSON: { "flaggedSegments": [ { "text": string, "reason": string } ] }.'
            )
            user_prompt = f"<RESUME_TEXT>\n{text[:9000]}\n</RESUME_TEXT>"
            ai_res = call_groq_json(sys_prompt, user_prompt)
            provider = "groq+deterministic"
            for seg in ai_res.get("flaggedSegments") or []:
                candidate = str(seg.get("text") or "").strip()
                if len(candidate) < 8:
                    continue
                pos = lower_text.find(candidate.lower())
                if pos != -1:
                    verbatim = text[pos : pos + len(candidate)]
                    key = verbatim.lower()
                    if key not in seen_lower:
                        seen_lower.add(key)
                        flagged.append({
                            "text": verbatim,
                            "reason": str(seg.get("reason") or "AI-generated template phrasing"),
                        })
        except Exception:
            pass

    flagged_chars = sum(len(item["text"]) for item in flagged)
    plagiarism_pct = min(100, round((flagged_chars / max(1, len(text))) * 100)) if flagged else 0
    return {
        "ok": True,
        "flaggedSegments": flagged,
        "flaggedCount": len(flagged),
        "plagiarismPercent": plagiarism_pct,
        "chunkCount": len(chunks) if isinstance(chunks, list) else len(chunk_preserved_text(text)),
        "provider": provider,
    }


def handle_detect_plagiarism(payload: dict) -> dict:
    raw_text = str(payload.get("rawText") or "")
    chunks = payload.get("chunks") if isinstance(payload.get("chunks"), list) else None
    if not raw_text.strip() and chunks:
        raw_text = "\n".join(str(c) for c in chunks)
    return detect_ai_plagiarism(raw_text, chunks)


class ApiHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, body: dict, cookies: list[str] | None = None):
        data = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Connection", "close")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        for cookie_val in cookies or []:
            self.send_header("Set-Cookie", cookie_val)
        self.end_headers()
        self.wfile.write(data)

    def _extract_session_token(self, payload: dict | None = None) -> str:
        auth_hdr = str(self.headers.get("Authorization") or "").strip()
        if auth_hdr.lower().startswith("bearer "):
            bearer = auth_hdr[7:].strip()
            if bearer.count(".") == 2:
                return bearer
        cookie_hdr = str(self.headers.get("Cookie") or "")
        for part in cookie_hdr.split(";"):
            if "=" in part:
                k, v = part.strip().split("=", 1)
                if k == JWT_COOKIE_NAME and v.strip().count(".") == 2:
                    return v.strip()
        if isinstance(payload, dict) and str(payload.get("token") or "").strip().count(".") == 2:
            return str(payload.get("token") or "").strip()
        return ""

    def do_OPTIONS(self):
        self._send_json(204, {})

    def do_HEAD(self):
        path = self.path.split("?", 1)[0]
        if path in ("/", "/api/health"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self.send_response(404)
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/":
            self._send_json(200, {"ok": True, "service": "Let's Get Placed API Server"})
            return
        if path == "/api/health":
            env = load_env()
            self._send_json(200, {
                "ok": True,
                "smtpConfigured": bool(env.get("SMTP_EMAIL") and env.get("SMTP_APP_PASSWORD")),
                "groqConfigured": bool(env.get("GROQ_API_KEY")),
                "neonConfigured": bool(env.get("DATABASE_URL") or env.get("NEON_CONNECTION_STRING")),
                "neonApiConfigured": bool(env.get("NEON_API_KEY")),
                "vanniConfigured": bool(env.get("VANNI_API_KEY") and env.get("VANNI_WORKSPACE_KEY")),
                "jwtEnabled": True,
            })
            return
        if path == "/api/auth/session":
            try:
                token = self._extract_session_token()
                session_res = verify_jwt_session(token) if token else None
                if not session_res:
                    clear_cookie = f"{JWT_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0"
                    self._send_json(401, {"ok": False, "authenticated": False, "error": "Invalid or terminated session"}, cookies=[clear_cookie])
                    return
                self._send_json(200, session_res)
            except Exception as exc:
                self._send_json(500, {"ok": False, "authenticated": False, "error": str(exc)})
            return
        if path == "/api/voice-agent/calls":
            try:
                self._send_json(200, handle_voice_agent_calls_list())
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return
        if path == "/api/db/state":
            try:
                include_pdf = "includePdf=1" in self.path
                self._send_json(200, handle_db_state_get(include_pdf=include_pdf))
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return
        self._send_json(404, {"ok": False, "error": "Not found"})

    def do_POST(self):
        try:
            path = self.path.split("?", 1)[0]
            length = int(self.headers.get("Content-Length", 0))
            raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
            payload = json.loads(raw)

            if path == "/api/send-offer-email":
                self._send_json(200, send_real_email(payload))
            elif path == "/api/send-assessment-email":
                self._send_json(200, send_assessment_email(payload))
            elif path == "/api/google-sheet/push":
                self._send_json(200, push_to_google_sheet(payload))
            elif path == "/api/voice-agent/call-from-sheet":
                self._send_json(200, handle_voice_call_from_sheet(payload))
            elif path == "/api/ai/student-diagnostics":
                self._send_json(200, run_groq_student_diagnostics(payload))
            elif path == "/api/ai/rewrite-bullet":
                self._send_json(200, run_groq_bullet_rewrite(payload))
            elif path == "/api/ai/parse-resume":
                self._send_json(200, run_groq_parse_resume(payload))
            elif path == "/api/ai/detect-plagiarism":
                self._send_json(200, handle_detect_plagiarism(payload))
            elif path == "/api/ai/recruiter-agent":
                self._send_json(200, run_groq_recruiter_agent(payload))
            elif path == "/api/audit-github":
                self._send_json(200, {"ok": True, "results": audit_github_urls(payload.get("urls", []))})
            elif path == "/api/db/sync":
                self._send_json(200, handle_db_sync(payload))
            elif path == "/api/db/login":
                res = handle_db_login(payload)
                if res.get("ok") and res.get("token"):
                    cookie = f"{JWT_COOKIE_NAME}={res['token']}; HttpOnly; Path=/; SameSite=Lax; Max-Age={JWT_TTL_SECONDS}"
                    self._send_json(200, res, cookies=[cookie])
                else:
                    self._send_json(401, res)
            elif path == "/api/db/register":
                res = handle_db_register(payload)
                cookie = f"{JWT_COOKIE_NAME}={res['token']}; HttpOnly; Path=/; SameSite=Lax; Max-Age={JWT_TTL_SECONDS}"
                self._send_json(201, res, cookies=[cookie])
            elif path == "/api/auth/logout":
                token = self._extract_session_token(payload)
                revoked = revoke_jwt_session(token) if token else False
                clear_cookie = f"{JWT_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0"
                self._send_json(
                    200,
                    {"ok": True, "terminated": True, "revoked": revoked},
                    cookies=[clear_cookie],
                )
            else:
                self._send_json(404, {"ok": False, "error": "Not found"})
        except ValueError as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": str(exc)})

    def log_message(self, format, *args):
        print(f"[api_server] {format % args}", flush=True)


class ApiServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 64


if __name__ == "__main__":
    host = os.environ.get("HOST") or os.environ.get("EMAIL_SERVER_HOST") or "0.0.0.0"
    port = int(os.environ.get("PORT") or os.environ.get("EMAIL_SERVER_PORT") or "8001")
    server = ApiServer((host, port), ApiHandler)
    print(f"Let's Get Placed API Server listening on http://{host}:{port}", flush=True)
    server.serve_forever()
