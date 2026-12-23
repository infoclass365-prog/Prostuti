import csv
import io
import os
import sys
import tempfile
import threading
import time
import webbrowser
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

# Prevent crashes in PyInstaller --windowed mode where stdout/stderr are None
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w")

import uvicorn
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import HTMLResponse
from pydantic import BaseModel

from config import APP_HOST, APP_NAME, APP_PORT, APP_VERSION
from core.database import add_log, fetch_reel_with_page, get_conn, init_db, update_reel_fields
from core.folder_watcher import watcher_manager
from core.meta_uploader import MetaUploadError, verify_page_token
from core.reel_maker import AVAILABLE_VOICES, create_reel_video
from core.scheduler import start_scheduler, stop_scheduler, trigger_publish_async
from core.youtube_uploader import (
    connect_youtube_account,
    is_youtube_connected,
    save_client_secret_json,
    upload_youtube_short,
)


def get_ui_path() -> Path:
    """Resolves ui/index.html both in development and inside a PyInstaller .exe."""
    base_dir = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    return base_dir / "ui" / "index.html"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    watcher_manager.start()
    start_scheduler()
    add_log(f"{APP_NAME} v{APP_VERSION} started on http://{APP_HOST}:{APP_PORT}", phase="SYSTEM")
    yield
    stop_scheduler()
    watcher_manager.stop()


app = FastAPI(title=APP_NAME, version=APP_VERSION, lifespan=lifespan)


# --- Pydantic Models ---
class PageCreate(BaseModel):
    page_name: str
    fb_page_id: str
    page_access_token: str
    watch_folder: str
    post_time_local: str = "19:00"
    days_of_week: str = "mon,tue,wed,thu,fri,sat,sun"


class ReelUpdate(BaseModel):
    caption: Optional[str] = None
    title: Optional[str] = None
    status: Optional[str] = None
    is_ai_generated: Optional[int] = None


# --- UI Route ---
@app.get("/", response_class=HTMLResponse)
def serve_dashboard():
    ui_file = get_ui_path()
    if not ui_file.exists():
        return HTMLResponse("<h1>ui/index.html not found</h1>", status_code=404)
    return HTMLResponse(ui_file.read_text(encoding="utf-8"))


# --- Pages Endpoints ---
@app.get("/api/pages")
def list_pages():
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, page_name, fb_page_id, watch_folder, post_time_local, days_of_week, is_active, created_at "
            "FROM pages ORDER BY id DESC"
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/pages")
def create_page(payload: PageCreate):
    with get_conn() as conn:
        try:
            cur = conn.execute(
                """
                INSERT INTO pages (page_name, fb_page_id, page_access_token, watch_folder, post_time_local, days_of_week)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    payload.page_name.strip(),
                    payload.fb_page_id.strip(),
                    payload.page_access_token.strip(),
                    payload.watch_folder.strip(),
                    payload.post_time_local.strip(),
                    payload.days_of_week.strip(),
                ),
            )
            page_id = cur.lastrowid
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Could not save page: {exc}")

    watcher_manager.reload()
    add_log(f"Added Facebook Page: {payload.page_name}", phase="SYSTEM")
    return {"id": page_id, "message": "Page added and folder watcher reloaded."}


@app.delete("/api/pages/{page_id}")
def delete_page(page_id: int):
    with get_conn() as conn:
        conn.execute("DELETE FROM pages WHERE id = ?", (page_id,))
    watcher_manager.reload()
    return {"message": "Page deleted."}


@app.post("/api/pages/{page_id}/test-token")
def test_page_token(page_id: int):
    with get_conn() as conn:
        row = conn.execute(
            "SELECT fb_page_id, page_access_token FROM pages WHERE id = ?", (page_id,)
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Page not found")
    try:
        info = verify_page_token(row["fb_page_id"], row["page_access_token"])
        return {"ok": True, "page": info}
    except MetaUploadError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# --- Queue Endpoints ---
@app.get("/api/queue")
def list_queue(page_id: Optional[int] = None, status: Optional[str] = None):
    query = """
        SELECT r.*, p.page_name
        FROM reels_queue r
        JOIN pages p ON r.page_id = p.id
        WHERE 1=1
    """
    params = []
    if page_id:
        query += " AND r.page_id = ?"
        params.append(page_id)
    if status:
        query += " AND r.status = ?"
        params.append(status)
    query += " ORDER BY r.id DESC LIMIT 200"

    with get_conn() as conn:
        rows = conn.execute(query, params).fetchall()
    return [dict(r) for r in rows]


@app.patch("/api/queue/{reel_id}")
def update_reel(reel_id: int, payload: ReelUpdate):
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not updates:
        return {"message": "No changes provided."}
    update_reel_fields(reel_id, **updates)
    return {"message": "Reel updated."}


@app.delete("/api/queue/{reel_id}")
def delete_reel(reel_id: int):
    with get_conn() as conn:
        conn.execute("DELETE FROM reels_queue WHERE id = ?", (reel_id,))
    return {"message": "Reel removed from queue."}


@app.post("/api/queue/{reel_id}/publish-now")
def publish_reel_now(reel_id: int):
    started = trigger_publish_async(reel_id)
    if not started:
        raise HTTPException(status_code=409, detail="Reel is already uploading.")
    return {"message": "Upload started in background."}


@app.post("/api/queue/{reel_id}/retry")
def retry_reel(reel_id: int):
    update_reel_fields(reel_id, status="QUEUED", last_error=None)
    trigger_publish_async(reel_id)
    return {"message": "Retry triggered."}


# --- Reel Maker Endpoints ---
@app.get("/api/maker/voices")
def list_voices():
    return AVAILABLE_VOICES


@app.post("/api/maker/create")
async def maker_create_reel(
    script_text: str = Form(...),
    voice: str = Form("en-IN-PrabhatNeural"),
    title: str = Form("My Reel"),
    page_id: Optional[str] = Form(None),
    upload_to_youtube: bool = Form(False),
    bg_file: Optional[UploadFile] = File(None),
):
    output_folder = None
    if page_id and page_id.strip().isdigit():
        with get_conn() as conn:
            row = conn.execute("SELECT watch_folder FROM pages WHERE id = ?", (int(page_id),)).fetchone()
            if row and row["watch_folder"] and os.path.isdir(row["watch_folder"]):
                output_folder = row["watch_folder"]

    tmp_bg_path = None
    try:
        if bg_file and bg_file.filename:
            suffix = Path(bg_file.filename).suffix or ".mp4"
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                tmp.write(await bg_file.read())
                tmp_bg_path = tmp.name

        video_path = create_reel_video(
            script_text=script_text,
            voice=voice,
            bg_path=tmp_bg_path,
            output_folder=output_folder,
            filename_prefix=title[:25],
        )

        yt_result = None
        if upload_to_youtube:
            yt_result = upload_youtube_short(
                file_path=str(video_path),
                title=title,
                description=script_text,
            )

        return {
            "ok": True,
            "file_path": str(video_path),
            "file_name": video_path.name,
            "queued_for_facebook": bool(output_folder),
            "youtube": yt_result,
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    finally:
        if tmp_bg_path and os.path.exists(tmp_bg_path):
            try:
                os.remove(tmp_bg_path)
            except OSError:
                pass


# --- YouTube Shorts Endpoints ---
@app.get("/api/youtube/status")
def youtube_status():
    return is_youtube_connected()


@app.post("/api/youtube/secret")
async def youtube_upload_secret(file: UploadFile = File(...)):
    raw = (await file.read()).decode("utf-8")
    save_client_secret_json(raw)
    return {"ok": True, "message": "client_secret.json saved."}


@app.post("/api/youtube/connect")
def youtube_connect():
    try:
        connect_youtube_account()
        return {"ok": True, "message": "YouTube account connected!"}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/youtube/upload-reel/{reel_id}")
def youtube_upload_from_queue(reel_id: int):
    reel = fetch_reel_with_page(reel_id)
    if not reel:
        raise HTTPException(status_code=404, detail="Reel not found")
    try:
        res = upload_youtube_short(
            file_path=reel["file_path"],
            title=reel.get("title") or Path(reel["file_name"]).stem,
            description=reel.get("caption") or "",
        )
        return {"ok": True, "youtube": res}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# --- Caption Bank Endpoints ---
@app.get("/api/captions")
def list_captions(page_id: Optional[int] = None):
    with get_conn() as conn:
        if page_id:
            rows = conn.execute(
                "SELECT * FROM caption_bank WHERE page_id = ? ORDER BY is_used ASC, id ASC",
                (page_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT c.*, p.page_name FROM caption_bank c JOIN pages p ON c.page_id = p.id "
                "ORDER BY c.is_used ASC, c.id ASC LIMIT 200"
            ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/captions/import")
async def import_captions_csv(page_id: int = Form(...), file: UploadFile = File(...)):
    content = (await file.read()).decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(content))
    inserted = 0

    with get_conn() as conn:
        for row in reader:
            text = (row.get("caption") or row.get("caption_text") or "").strip()
            tags = (row.get("hashtags") or "").strip()
            if text:
                conn.execute(
                    "INSERT INTO caption_bank (page_id, caption_text, hashtags) VALUES (?, ?, ?)",
                    (page_id, text, tags),
                )
                inserted += 1

    add_log(f"Imported {inserted} captions from {file.filename}", phase="SYSTEM")
    return {"imported": inserted}


# --- Logs Endpoint ---
@app.get("/api/logs")
def list_logs(limit: int = 100):
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM upload_logs ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [dict(r) for r in rows]


def _open_browser_delayed():
    time.sleep(1.5)
    webbrowser.open(f"http://{APP_HOST}:{APP_PORT}")


if __name__ == "__main__":
    threading.Thread(target=_open_browser_delayed, daemon=True).start()
    uvicorn.run(app, host=APP_HOST, port=APP_PORT, log_config=None)
