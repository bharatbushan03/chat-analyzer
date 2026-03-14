import uuid
from pathlib import Path
import tempfile

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse

from .parser import parse_whatsapp_chat
from .analysis import compute_stats, generate_wordcloud

router = APIRouter(prefix="/api")

# In-memory session store  {session_id: DataFrame}
_sessions: dict = {}


@router.get("/health")
async def health():
    return {"status": "ok", "sessions": len(_sessions)}


@router.post("/upload")
async def upload_chat(file: UploadFile = File(...)):
    if not file.filename.endswith(".txt"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a .txt file exported from WhatsApp."
        )

    content = await file.read()
    try:
        text = content.decode("utf-8", errors="replace")
    except Exception:
        raise HTTPException(status_code=400, detail="Could not decode file. Ensure it is UTF-8.")

    try:
        df = parse_whatsapp_chat(text)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    session_id = str(uuid.uuid4())
    _sessions[session_id] = df

    # Return quick summary for the redirect page
    stats = compute_stats(df)
    return JSONResponse({
        "session_id": session_id,
        "summary": stats["summary"],
    })


def _get_df(session_id: str):
    df = _sessions.get(session_id)
    if df is None:
        raise HTTPException(
            status_code=404,
            detail="Session not found. Please re-upload your chat file."
        )
    return df


@router.get("/stats/{session_id}")
async def get_stats(session_id: str):
    df = _get_df(session_id)
    return compute_stats(df)


@router.get("/wordcloud/{session_id}")
async def get_wordcloud(session_id: str):
    df = _get_df(session_id)
    img_b64 = generate_wordcloud(df)
    return {"image_base64": img_b64}


@router.get("/sessions")
async def list_sessions():
    return {"active_sessions": list(_sessions.keys())}
