import datetime
import html
import json
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

# Configuration
API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash").strip()

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "www" / "data"
DAILY_DIR = DATA_DIR / "daily"
INDEX_FILE = DATA_DIR / "index.json"

# Daily Subject Schedule (10 Qs per subject = 40 fresh bilingual Qs every morning)
DAILY_SUBJECTS = [
    {
        "slug": "history-inm",
        "exam": "WBPSC / SSC",
        "subject": "History & Indian National Movement",
        "count": 10,
        "negativeMark": 0.25,
    },
    {
        "slug": "general-science",
        "exam": "Rail / SSC / PSC",
        "subject": "General Science (Physics, Chemistry, Biology)",
        "count": 10,
        "negativeMark": 0.33,
    },
    {
        "slug": "polity-gk",
        "exam": "WBCS / SSC",
        "subject": "Indian Polity, Geography & Static GK",
        "count": 10,
        "negativeMark": 0.25,
    },
    {
        "slug": "tet-pedagogy-evs",
        "exam": "WB TET",
        "subject": "Child Development, Pedagogy & Environmental Studies",
        "count": 10,
        "negativeMark": 0,
    },
]


def clean_text(val: str) -> str:
    if not val:
        return ""
    text = html.unescape(str(val))
    return re.sub(r"\s+", " ", text).strip()


def load_recent_questions(days: int = 7) -> list[str]:
    """Collect recent English question stems to prevent duplicates."""
    seen = []
    if not DAILY_DIR.exists():
        return seen
    files = sorted(DAILY_DIR.glob("*.json"), reverse=True)[:days]
    for f in files:
        try:
            payload = json.loads(f.read_text(encoding="utf-8"))
            for s in payload.get("sets", []):
                for q in s.get("questions", []):
                    if q.get("q_en"):
                        seen.append(q["q_en"])
        except Exception:
            continue
    return seen[-40:]


def call_gemini(exam: str, subject: str, count: int, avoid_list: list[str]) -> list[dict]:
    if not API_KEY:
        raise RuntimeError("GEMINI_API_KEY environment variable is missing.")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
    avoid_block = ""
    if avoid_list:
        avoid_block = "\nAvoid repeating these recent questions:\n- " + "\n- ".join(avoid_list[-20:])

    prompt = f"""
You are an expert competitive exam question setter for Indian government exams (WBPSC, WBCS, SSC, Railway RRB, WB Primary TET).

Generate EXACTLY {count} factually accurate, exam-standard Multiple Choice Questions (MCQs).
- Target Exam: {exam}
- Subject: {subject}
{avoid_block}

STRICT RULES:
1. Return ONLY a valid JSON array of {count} objects. No markdown fences or extra commentary.
2. Every question MUST be bilingual: accurate English AND natural, grammatically correct Bengali (বাংলা).
3. Use plain UTF-8 characters only. NEVER use HTML entities like &#39; or &quot;.
4. Exact schema for each object:
{{
  "section": "{subject}",
  "q_en": "Question in English",
  "q_bn": "Question in Bengali",
  "options_en": ["Option A", "Option B", "Option C", "Option D"],
  "options_bn": ["বিকল্প ক", "বিকল্প খ", "বিকল্প গ", "বিকল্প ঘ"],
  "answer": 0,
  "exp_en": "Concise explanation in English",
  "exp_bn": "সংক্ষিপ্ত ও স্পষ্ট ব্যাখ্যা বাংলায়"
}}
5. "answer" must be an integer 0, 1, 2, or 3.
"""

    body = json.dumps({
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.5,
            "responseMimeType": "application/json",
        },
    }).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": API_KEY,
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"Gemini API HTTP {e.code}: {err_body}") from e

    raw_text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
    raw_text = re.sub(r"^```json\s*", "", raw_text, flags=re.IGNORECASE)
    raw_text = re.sub(r"```$", "", raw_text).strip()

    parsed = json.loads(raw_text)
    if not isinstance(parsed, list) or not parsed:
        raise RuntimeError("Gemini returned empty or non-list JSON.")

    cleaned = []
    for q in parsed:
        opts_en = q.get("options_en", [])
        opts_bn = q.get("options_bn", [])
        ans = q.get("answer", 0)
        cleaned.append({
            "section": clean_text(q.get("section") or subject),
            "q_en": clean_text(q.get("q_en", "")),
            "q_bn": clean_text(q.get("q_bn", "")),
            "options_en": [clean_text(o) for o in opts_en[:4]] if len(opts_en) == 4 else ["A", "B", "C", "D"],
            "options_bn": [clean_text(o) for o in opts_bn[:4]] if len(opts_bn) == 4 else ["ক", "খ", "গ", "ঘ"],
            "answer": ans if isinstance(ans, int) and 0 <= ans <= 3 else 0,
            "exp_en": clean_text(q.get("exp_en", "")),
            "exp_bn": clean_text(q.get("exp_bn", "")),
        })
    return cleaned


def main():
    DAILY_DIR.mkdir(parents=True, exist_ok=True)

    # Current date in IST (UTC+5:30)
    ist = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
    today_str = datetime.datetime.now(ist).strftime("%Y-%m-%d")
    out_file = DAILY_DIR / f"{today_str}.json"

    avoid_list = load_recent_questions(days=7)
    generated_sets = []

    for idx, cfg in enumerate(DAILY_SUBJECTS):
        print(f"[{idx + 1}/{len(DAILY_SUBJECTS)}] Generating {cfg['subject']} ({cfg['count']} Qs)...")
        questions = call_gemini(cfg["exam"], cfg["subject"], cfg["count"], avoid_list)
        avoid_list.extend(q["q_en"] for q in questions)

        generated_sets.append({
            "id": f"daily-{today_str}-{cfg['slug']}",
            "type": "daily",
            "date": today_str,
            "exam": cfg["exam"],
            "subject": cfg["subject"],
            "title": f"Daily {cfg['subject']} ({today_str})",
            "durationMin": cfg["count"],
            "marksPerQ": 1,
            "negativeMark": cfg["negativeMark"],
            "questions": questions,
        })

        # Pause between calls to stay well within free-tier rate limits
        if idx < len(DAILY_SUBJECTS) - 1:
            time.sleep(5)

    daily_payload = {
        "date": today_str,
        "generated_at_ist": datetime.datetime.now(ist).isoformat(),
        "sets": generated_sets,
    }
    out_file.write_text(json.dumps(daily_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved {out_file}")

    # Update master index.json (keep latest 30 days listed)
    all_dates = sorted([f.stem for f in DAILY_DIR.glob("*.json")], reverse=True)[:30]
    index_payload = {
        "updated_at": today_str,
        "daily_dates": all_dates,
    }
    INDEX_FILE.write_text(json.dumps(index_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Updated {INDEX_FILE} with {len(all_dates)} daily archives.")


if __name__ == "__main__":
    main()
