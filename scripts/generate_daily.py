import json
import os
import re
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
if not API_KEY:
    raise RuntimeError("Missing GEMINI_API_KEY environment variable.")

# Current Gemini API models with automatic fallback
MODEL_CANDIDATES = [
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-4-hydrogen",
    "gemini-flash-latest"
]

SUBJECTS = [
    {
        "id_prefix": "daily-ca",
        "exam": "Current Affairs",
        "subject": "Daily Current Affairs (India, World & West Bengal)",
        "title_prefix": "Daily Current Affairs",
        "negativeMark": 0.25,
        "count": 10
    },
    {
        "id_prefix": "daily-history",
        "exam": "WBPSC / SSC",
        "subject": "History & Indian National Movement",
        "title_prefix": "Daily History & Indian National Movement",
        "negativeMark": 0.25,
        "count": 10
    },
    {
        "id_prefix": "daily-science",
        "exam": "Rail / SSC / PSC",
        "subject": "General Science (Physics, Chemistry, Biology)",
        "title_prefix": "Daily General Science (Physics, Chemistry, Biology)",
        "negativeMark": 0.33,
        "count": 10
    },
    {
        "id_prefix": "daily-polity-geo",
        "exam": "WBCS / SSC",
        "subject": "Indian Polity, Geography & Static GK",
        "title_prefix": "Daily Indian Polity, Geography & Static GK",
        "negativeMark": 0.25,
        "count": 10
    },
    {
        "id_prefix": "daily-tet",
        "exam": "WB TET",
        "subject": "Child Development, Pedagogy & Environmental Studies",
        "title_prefix": "Daily Child Development, Pedagogy & Environmental Studies",
        "negativeMark": 0,
        "count": 10
    }
]


def get_ist_date_str():
    ist = timezone(timedelta(hours=5, minutes=30))
    return datetime.now(ist).strftime("%Y-%m-%d")


def call_gemini(prompt: str) -> str:
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.7,
            "responseMimeType": "application/json"
        }
    }
    data = json.dumps(payload).encode("utf-8")
    last_err = None

    for model in MODEL_CANDIDATES:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={API_KEY}"
        req = urllib.request.Request(
            url,
            data=data,
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                body = json.loads(resp.read().decode("utf-8"))
                return body["candidates"][0]["content"]["parts"][0]["text"]
        except (urllib.error.HTTPError, urllib.error.URLError, KeyError, IndexError) as exc:
            last_err = f"{model}: {exc}"
            print(f"[WARN] Model {model} failed ({exc}), trying fallback...")
            time.sleep(2)

    raise RuntimeError(f"All Gemini models failed. Last error: {last_err}")


def extract_json_array(raw_text: str):
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text.strip(), flags=re.IGNORECASE)
    parsed = json.loads(cleaned)
    if isinstance(parsed, dict) and "questions" in parsed:
        parsed = parsed["questions"]
    if not isinstance(parsed, list):
        raise ValueError("Model output is not a JSON array.")
    return parsed


def generate_subject_set(cfg: dict, date_str: str) -> dict:
    prompt = f"""
Generate {cfg['count']} high-quality, exam-oriented bilingual (English + Bengali) multiple-choice questions for Indian competitive exams ({cfg['exam']}).
Subject: {cfg['subject']}
Date: {date_str}

Return ONLY a valid JSON array of {cfg['count']} objects with this exact schema:
[
  {{
    "section": "{cfg['subject']}",
    "q_en": "Question in English",
    "q_bn": "বাংলায় প্রশ্ন",
    "options_en": ["Option A", "Option B", "Option C", "Option D"],
    "options_bn": ["বিকল্প A", "বিকল্প B", "বিকল্প C", "বিকল্প D"],
    "answer": 0,
    "exp_en": "Short clear explanation in English",
    "exp_bn": "বাংলায় সংক্ষিপ্ত ব্যাখ্যা"
  }}
]
Rules:
- "answer" must be an integer 0, 1, 2, or 3.
- Ensure accurate facts and natural Bengali (বাংলা) translations.
- No markdown, no extra text outside the JSON array.
""".strip()

    raw = call_gemini(prompt)
    questions = extract_json_array(raw)

    valid_qs = []
    for q in questions:
        if (
            isinstance(q, dict)
            and q.get("q_en")
            and isinstance(q.get("options_en"), list)
            and len(q["options_en"]) == 4
            and isinstance(q.get("answer"), int)
            and 0 <= q["answer"] <= 3
        ):
            valid_qs.append({
                "section": q.get("section") or cfg["subject"],
                "q_en": str(q["q_en"]).strip(),
                "q_bn": str(q.get("q_bn") or q["q_en"]).strip(),
                "options_en": [str(x).strip() for x in q["options_en"]],
                "options_bn": [str(x).strip() for x in (q.get("options_bn") or q["options_en"])][:4],
                "answer": int(q["answer"]),
                "exp_en": str(q.get("exp_en") or "").strip(),
                "exp_bn": str(q.get("exp_bn") or q.get("exp_en") or "").strip()
            })

    if not valid_qs:
        raise ValueError(f"No valid questions generated for {cfg['subject']}")

    return {
        "id": f"{cfg['id_prefix']}-{date_str}",
        "type": "daily",
        "date": date_str,
        "exam": cfg["exam"],
        "subject": cfg["subject"],
        "title": f"{cfg['title_prefix']} ({date_str})",
        "durationMin": len(valid_qs),
        "marksPerQ": 1,
        "negativeMark": cfg["negativeMark"],
        "questions": valid_qs
    }


def main():
    date_str = get_ist_date_str()
    data_dir = Path("www/data")
    daily_dir = data_dir / "daily"
    daily_dir.mkdir(parents=True, exist_ok=True)

    sets = []
    for cfg in SUBJECTS:
        print(f"Generating: {cfg['subject']}...")
        sets.append(generate_subject_set(cfg, date_str))
        time.sleep(3)

    daily_file = daily_dir / f"{date_str}.json"
    daily_payload = {
        "date": date_str,
        "updated_at": date_str,
        "sets": sets
    }
    daily_file.write_text(json.dumps(daily_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    # Update index.json with newest dates first (keep last 30 days)
    all_dates = sorted(
        [p.stem for p in daily_dir.glob("*.json")],
        reverse=True
    )[:30]

    index_file = data_dir / "index.json"
    index_payload = {
        "updated_at": date_str,
        "daily_dates": all_dates
    }
    index_file.write_text(json.dumps(index_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved {len(sets)} sets to {daily_file} and updated {index_file}.")


if __name__ == "__main__":
    main()
