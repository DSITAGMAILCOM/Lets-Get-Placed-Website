"""
Resume-Upload-First Workflow (Python)
Enforces that a student must upload a resume before performing any other portal action,
then chunks the resume, generates embeddings per chunk, and populates structured fields.
"""

from functools import wraps
import hashlib
import io
import math
from pathlib import Path
import re
from typing import Callable, Dict, List, Optional, Union
import xml.etree.ElementTree as ET
import zipfile
import zlib


def require_resume_uploaded(func: Callable) -> Callable:
    """Guard decorator: blocks any portal action until a resume has been uploaded."""
    @wraps(func)
    def wrapper(self, *args, **kwargs):
        if not self.resume_uploaded:
            raise PermissionError(
                "Action blocked: Please upload your resume (PDF or DOCX) before using other portal features."
            )
        return func(self, *args, **kwargs)
    return wrapper


def extract_text_from_resume(
    file_input: Union[str, Path, bytes],
    file_name: Optional[str] = None,
) -> str:
    """Extract plain text from a resume file path or raw bytes (PDF or DOCX)."""
    if isinstance(file_input, (str, Path)):
        path = Path(file_input)
        if not path.exists():
            raise FileNotFoundError(f"Resume file not found: {path}")
        raw_bytes = path.read_bytes()
        resolved_name = file_name or path.name
    else:
        raw_bytes = file_input
        resolved_name = file_name or "resume.pdf"

    lower = resolved_name.lower()

    # 1. DOCX extraction via built-in zipfile + XML parser
    if lower.endswith(".docx"):
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
            xml_bytes = zf.read("word/document.xml")
        root = ET.fromstring(xml_bytes)
        texts = [el.text for el in root.iter() if el.tag.endswith("}t") and el.text]
        return re.sub(r"\s+", " ", " ".join(texts)).strip()

    # 2. PDF extraction (uses PyPDF2 if installed, otherwise built-in stream decompression)
    if lower.endswith(".pdf"):
        try:
            import PyPDF2  # type: ignore
            reader = PyPDF2.PdfReader(io.BytesIO(raw_bytes))
            pages = [page.extract_text() or "" for page in reader.pages]
            joined = re.sub(r"\s+", " ", " ".join(pages)).strip()
            if joined:
                return joined
        except Exception:
            pass

        chunks: List[str] = []
        for match in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", raw_bytes, re.S):
            stream_data = match.group(1)
            try:
                decompressed = zlib.decompress(stream_data)
            except Exception:
                decompressed = stream_data
            for text_match in re.finditer(rb"\(([^()\\]*(?:\\.[^()\\]*)*)\)", decompressed):
                chunks.append(text_match.group(1).decode("latin-1", errors="ignore"))
        if chunks:
            return re.sub(r"\s+", " ", " ".join(chunks)).strip()

    return raw_bytes.decode("utf-8", errors="ignore").strip()


def chunk_text(text: str, chunk_size: int = 350, overlap: int = 50) -> List[str]:
    """Split resume text into overlapping word-based chunks for embedding and retrieval."""
    words = text.split()
    if not words:
        return []
    chunks: List[str] = []
    step = max(1, chunk_size - overlap)
    for start in range(0, len(words), step):
        chunk = " ".join(words[start : start + chunk_size]).strip()
        if chunk:
            chunks.append(chunk)
        if start + chunk_size >= len(words):
            break
    return chunks


def generate_embeddings(
    chunks: List[str],
    model_name: str = "[EMBEDDING_MODEL]",
    dim: int = 16,
) -> List[Dict[str, object]]:
    """
    Generate vector embeddings for each chunk.
    Replace the deterministic hash projection with `[EMBEDDING_MODEL]` inference in production.
    """
    results: List[Dict[str, object]] = []
    for idx, chunk in enumerate(chunks):
        # Deterministic normalized vector placeholder for [EMBEDDING_MODEL]
        digest = hashlib.sha256(f"{model_name}:{chunk}".encode("utf-8")).digest()
        raw_vec = [((b / 255.0) * 2.0 - 1.0) for b in digest[:dim]]
        norm = math.sqrt(sum(v * v for v in raw_vec)) or 1.0
        vector = [round(v / norm, 4) for v in raw_vec]
        results.append({
            "chunk_index": idx,
            "model": model_name,
            "text": chunk,
            "embedding": vector,
        })
    return results


def populate_student_details(text: str) -> Dict[str, object]:
    """Extract structured student profile fields from the uploaded resume text."""
    cgpa_match = re.search(r"CGPA\s*[:\-]?\s*(\d+(?:\.\d+)?)", text, re.I)
    batch_match = re.search(r"\b(202[4-9]|2030)\b", text)
    branch_match = re.search(r"\b(CSE|IT|ECE|EEE|MECH|AIML|DS)\b", text, re.I)
    github_match = re.search(r"(https?://(?:www\.)?github\.com/[^\s|,]+|github\.com/[^\s|,]+)", text, re.I)

    known_skills = [
        "Python", "FastAPI", "React", "TypeScript", "Docker", "Kubernetes",
        "PostgreSQL", "PyTorch", "LangChain", "Hugging Face", "Faiss", "Redis",
    ]
    found_skills = [s for s in known_skills if re.search(rf"\b{re.escape(s)}\b", text, re.I)]

    return {
        "cgpa": cgpa_match.group(1) if cgpa_match else "",
        "branchCode": branch_match.group(1).upper() if branch_match else "",
        "batch": batch_match.group(1) if batch_match else "",
        "githubUrl": github_match.group(1) if github_match else "",
        "skills": found_skills,
        "rawTextLength": len(text),
    }


class StudentPortalSession:
    """Enforces resume-upload-first state for a student portal session."""

    def __init__(self, student_id: str) -> None:
        self.student_id = student_id
        self.resume_uploaded = False
        self.raw_text = ""
        self.chunks: List[str] = []
        self.chunk_embeddings: List[Dict[str, object]] = []
        self.profile_details: Dict[str, object] = {}

    def upload_resume(
        self,
        file_input: Union[str, Path, bytes],
        file_name: Optional[str] = None,
        embedding_model: str = "[EMBEDDING_MODEL]",
        is_first_login: bool = True,
        explicit_reprocess: bool = False,
    ) -> Dict[str, object]:
        """Step 1 (First-Login Only unless explicitly requested): Extract, chunk, embed, and populate details."""
        if (self.chunks or not is_first_login) and not explicit_reprocess:
            return {
                "skipped": True,
                "reason": "Chunks already exist or not first login; skipping duplicate processing.",
            }

        text = extract_text_from_resume(file_input, file_name=file_name)
        if len(text) < 20:
            raise ValueError("Uploaded resume contains insufficient readable text.")

        self.raw_text = text
        self.chunks = chunk_text(text)
        self.chunk_embeddings = generate_embeddings(self.chunks, model_name=embedding_model)
        self.profile_details = populate_student_details(text)
        self.resume_uploaded = True

        return {
            "extracted_details": self.profile_details,
            "chunks": self.chunks,
            "embeddings": [item["embedding"] for item in self.chunk_embeddings],
        }

    @require_resume_uploaded
    def analyze_job_fit(self, required_skills: List[str]) -> Dict[str, object]:
        """Blocked until resume is uploaded."""
        student_skills = {s.lower() for s in self.profile_details.get("skills", [])}
        matched = [s for s in required_skills if s.lower() in student_skills]
        score = round((len(matched) / max(1, len(required_skills))) * 100)
        return {"fit_score": score, "matched_skills": matched}


if __name__ == "__main__":
    session = StudentPortalSession(student_id="stu-1")

    # 1. Verify other actions are blocked before resume upload
    try:
        session.analyze_job_fit(["Python", "FastAPI"])
    except PermissionError as err:
        print("Blocked before upload:", err)

    # 2. Build a sample in-memory DOCX resume and upload it
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr(
            "word/document.xml",
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/main">'
            "<w:body><w:p><w:r><w:t>"
            "Aarav Sharma | B.Tech CSE 2026 | CGPA 9.15 | https://github.com/aarav/ai-ops | "
            "Skills: Python, FastAPI, PyTorch, Docker, PostgreSQL"
            "</w:t></w:r></w:p></w:body></w:document>",
        )

    upload_result = session.upload_resume(buf.getvalue(), file_name="aarav_resume.docx")
    print("Upload & processing result:", upload_result)

    # 3. Verify portal action succeeds after upload
    print("Job fit after upload:", session.analyze_job_fit(["Python", "FastAPI", "Docker"]))
