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
PRIMARY_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()

# Fastest / highest-availability models first, then heavier models as fallback
FALLBACK_MODELS = [
    PRIMARY_MODEL,
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-3.8-flash",
    "gemini-4-hydrogen",
]
MODELS_TO_TRY = list(dict.fromkeys(m for m in FALLBACK_MODELS if m))

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "www" / "data"
DAILY_DIR = DATA_DIR / "daily"
INDEX_FILE = DATA_DIR / "index.json"

DAILY_SUBJECTS = [
    {
        "slug": "wbp-police-2027",
        "exam": "WB Police / Jail Warder 2027",
        "subject": "WB GK, Reasoning & General Awareness (WBP 2027)",
        "count": 10,
        "negativeMark": 0.25,
    },
    {
        "slug": "history-inm",
        "exam": "WBPSC Clerkship / WBCS 2027",
        "subject": "History & Indian National Movement",
        "count": 10,
        "negativeMark": 0.25,
    },
    {
        "slug": "general-science",
        "exam": "Rail / SSC GD 2027",
        "subject": "General Science (Physics, Chemistry, Biology)",
        "count": 10,
        "negativeMark": 0.33,
    },
    {
        "slug": "polity-gk",
        "exam": "WBCS / SSC 2027",
        "subject": "Indian Polity, WB Geography & Static GK",
        "count": 10,
        "negativeMark": 0.25,
    },
    {
        "slug": "tet-pedagogy-evs",
        "exam": "WB TET 2027",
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


def call_gemini_batch(exam: str, subject: str, count: int, avoid_list: list[str]) -> list[dict]:
    if not API_KEY:
        raise RuntimeError("GEMINI_API_KEY environment variable is missing.")

    avoid_block = ""
    if avoid_list:
        avoid_block = "\nAvoid repeating these recent questions:\n- " + "\n- ".join(avoid_list[-20:])

    prompt = f"""
You are an expert competitive exam question setter for Indian government exams (WB Police, WBPSC, WBCS, SSC, Railway RRB, WB Primary TET).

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

    last_error = None

    for model in MODELS_TO_TRY:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        for attempt in range(1, 3):  # 2 fast attempts per model before switching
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
                with urllib.request.urlopen(req, timeout=120) as resp:
                    data = json.loads(resp.read().decode("utf-8"))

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
                print(f"    -> Success using {model} (attempt {attempt}, {len(cleaned)} Qs)")
                return cleaned

            except urllib.error.HTTPError as e:
                err_body = e.read().decode("utf-8", errors="ignore")
                last_error = f"{model} HTTP {e.code}: {err_body[:200]}"
                if e.code in (429, 500, 503):
                    wait_sec = 8 * attempt
                    print(f"    -> {model} busy (HTTP {e.code}), attempt {attempt}/2. Waiting {wait_sec}s...")
                    time.sleep(wait_sec)
                else:
                    print(f"    -> {model} returned HTTP {e.code}, skipping model.")
                    break
            except Exception as e:
                last_error = f"{model} error: {e}"
                print(f"    -> {last_error} (attempt {attempt}/2)")
                time.sleep(5)

    raise RuntimeError(f"All models failed for batch. Last error: {last_error}")


def generate_subject_chunked(exam: str, subject: str, total_count: int, avoid_list: list[str]) -> list[dict]:
    """Generate in 5-question mini-batches to avoid timeouts."""
    collected = []
    batch_size = 5
    while len(collected) < total_count:
        needed = min(batch_size, total_count - len(collected))
        print(f"  Requesting {needed} Qs ({len(collected)}/{total_count} done)...")
        batch = call_gemini_batch(exam, subject, needed, avoid_list)
        collected.extend(batch)
        avoid_list.extend(q["q_en"] for q in batch)
        if len(collected) < total_count:
            time.sleep(3)
    return collected[:total_count]


def save_progress(out_file: Path, today_str: str, ist, generated_sets: list[dict]):
    daily_payload = {
        "date": today_str,
        "generated_at_ist": datetime.datetime.now(ist).isoformat(),
        "sets": generated_sets,
    }
    out_file.write_text(json.dumps(daily_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    all_dates = sorted([f.stem for f in DAILY_DIR.glob("*.json")], reverse=True)[:30]
    index_payload = {
        "updated_at": today_str,
        "daily_dates": all_dates,
    }
    INDEX_FILE.write_text(json.dumps(index_payload, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    DAILY_DIR.mkdir(parents=True, exist_ok=True)

    ist = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
    today_str = datetime.datetime.now(ist).strftime("%Y-%m-%d")
    out_file = DAILY_DIR / f"{today_str}.json"

    # Resume support: load any subjects already generated today
    generated_sets = []
    completed_ids = set()
    if out_file.exists():
        try:
            existing = json.loads(out_file.read_text(encoding="utf-8"))
            generated_sets = existing.get("sets", [])
            completed_ids = {s["id"] for s in generated_sets}
            print(f"Found existing file for {today_str} with {len(completed_ids)} completed set(s).")
        except Exception:
            pass

    avoid_list = load_recent_questions(days=7)
    failures = 0

    for idx, cfg in enumerate(DAILY_SUBJECTS):
        set_id = f"daily-{today_str}-{cfg['slug']}"
        if set_id in completed_ids:
            print(f"[{idx + 1}/{len(DAILY_SUBJECTS)}] Skipping {cfg['subject']} (already generated today).")
            continue

        print(f"[{idx + 1}/{len(DAILY_SUBJECTS)}] Generating {cfg['subject']} ({cfg['count']} Qs)...")
        try:
            questions = generate_subject_chunked(cfg["exam"], cfg["subject"], cfg["count"], avoid_list)
            generated_sets.append({
                "id": set_id,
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
            # Save immediately after each subject succeeds
            save_progress(out_file, today_str, ist, generated_sets)
            print(f"  -> Saved progress ({len(generated_sets)}/{len(DAILY_SUBJECTS)} sets).")
        except Exception as e:
            failures += 1
            print(f"  -> WARNING: Could not finish {cfg['subject']}: {e}")

        if idx < len(DAILY_SUBJECTS) - 1:
            time.sleep(3)

    if not generated_sets:
        raise RuntimeError("No sets could be generated today. Please re-run later.")

    print(f"Done! {len(generated_sets)}/{len(DAILY_SUBJECTS)} sets saved for {today_str}.")
    if failures:
        print(f"Note: {failures} subject(s) skipped due to API load; next run will automatically fill them in.")


if __name__ == "__main__":
    main()
