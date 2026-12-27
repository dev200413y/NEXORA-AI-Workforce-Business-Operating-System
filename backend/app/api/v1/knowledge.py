"""NEXORA Knowledge Base API: bulk upload/paste, embeddinggemma-2 RAG search & Studio grounding."""

from __future__ import annotations

import csv
import io
import math
import re
from typing import Any

import httpx
from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.agents.tools import sanitize_untrusted_text
from app.core.config import get_settings
from app.core.db import get_db
from app.core.deps import TenantContext, get_tenant_context
from app.core.errors import NexoraError
from app.models.vyapar import KnowledgeChunk, KnowledgeDoc
from app.repositories.workspace_repo import WorkspaceRepository

router = APIRouter(prefix="/knowledge", tags=["knowledge"])


def _embed_texts(texts: list[str]) -> tuple[list[list[float]] | None, str]:
    """Call Sarvam Token Factory embeddinggemma-2 if configured; graceful lexical fallback."""
    settings = get_settings()
    if not settings.sarvam_configured or not texts:
        return None, "lexical"
    url = f"{settings.sarvam_api_base_url.rstrip('/')}/v2/embeddings"
    headers = {
        "api-subscription-key": settings.sarvam_api_key.strip(),
        "Content-Type": "application/json",
    }
    try:
        resp = httpx.post(
            url,
            headers=headers,
            json={"model": "embeddinggemma-2", "input": texts[:32]},
            timeout=15.0,
        )
        if resp.status_code >= 400:
            return None, "lexical"
        data = resp.json().get("data") or []
        vecs = [list(map(float, item["embedding"])) for item in data if item.get("embedding")]
        if len(vecs) == len(texts[:32]):
            return vecs, "embeddinggemma-2"
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        pass
    return None, "lexical"


def _cosine(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    return dot / (na * nb) if na and nb else 0.0


def _lexical_score(query: str, text: str) -> float:
    q_tokens = {t for t in re.split(r"[\s,.;:!?()\"'/-]+", query.lower()) if len(t) >= 2}
    if not q_tokens:
        return 0.0
    low = text.lower()
    hits = sum(1 for tok in q_tokens if tok in low)
    return round(hits / len(q_tokens), 3)


def _chunk_text(text: str, filename: str = "") -> tuple[list[str], str]:
    clean = sanitize_untrusted_text(text).strip()
    if filename.lower().endswith(".csv"):
        buf = io.StringIO(clean)
        reader = csv.DictReader(buf)
        faqs: list[str] = []
        for row in reader:
            q = (row.get("Question") or row.get("question") or "").strip()
            a = (row.get("Answer") or row.get("answer") or "").strip()
            if q and a:
                faqs.append(f"Q: {q}\nA: {a}")
        if faqs:
            return faqs[:60], "FAQ"

    # Split by blank lines or markdown headings, keeping chunks readable (~500 chars)
    parts = [p.strip() for p in re.split(r"\n{2,}|(?=^#{1,3}\s)", clean, flags=re.M) if p.strip()]
    chunks: list[str] = []
    current = ""
    for p in parts:
        if len(current) + len(p) + 1 <= 600:
            current = f"{current}\n{p}".strip()
        else:
            if current:
                chunks.append(current)
            current = p[:600]
    if current:
        chunks.append(current)
    doc_type = "FAQ" if "q:" in clean.lower() or "faq" in filename.lower() else "SOP"
    return (chunks[:60] if chunks else [clean[:600]]), doc_type


def _save_doc(
    db: Session,
    *,
    workspace_id: str,
    user_id: str,
    is_demo: bool,
    title: str,
    content: str,
    doc_type: str | None = None,
    filename: str = "",
) -> KnowledgeDoc:
    chunks, detected_type = _chunk_text(content, filename)
    final_type = (doc_type or detected_type).strip().upper()[:24] or "SOP"
    count = int(
        db.scalar(
            select(func.count(KnowledgeDoc.id)).where(KnowledgeDoc.workspace_id == workspace_id)
        )
        or 0
    )
    vecs, model_used = _embed_texts(chunks)
    doc = KnowledgeDoc(
        workspace_id=workspace_id,
        doc_code=f"KB-{1001 + count}",
        title=sanitize_untrusted_text(title.strip())[:190] or "Company document",
        doc_type=final_type,
        char_count=len(content),
        section_count=len(chunks),
        embedding_model=model_used,
        is_demo=is_demo,
    )
    db.add(doc)
    db.flush()
    for i, text in enumerate(chunks):
        db.add(
            KnowledgeChunk(
                workspace_id=workspace_id,
                doc_id=doc.id,
                chunk_index=i,
                content=text,
                embedding_json=vecs[i] if vecs and i < len(vecs) else None,
            )
        )
    WorkspaceRepository(db, workspace_id).record_audit(
        actor_user_id=user_id,
        event_type="knowledge.doc_added",
        entity_type="knowledge_doc",
        entity_id=doc.id,
        metadata={"doc_code": doc.doc_code, "sections": len(chunks), "model": model_used},
    )
    db.commit()
    db.refresh(doc)
    return doc


def retrieve_knowledge(
    db: Session, *, workspace_id: str, query: str, limit: int = 3
) -> list[dict[str, Any]]:
    """Retrieve top matching workspace Knowledge Base passages for RAG grounding."""
    clean_q = query.strip()
    if not clean_q:
        return []
    rows = db.execute(
        select(KnowledgeChunk, KnowledgeDoc)
        .join(KnowledgeDoc, KnowledgeDoc.id == KnowledgeChunk.doc_id)
        .where(KnowledgeChunk.workspace_id == workspace_id)
    ).all()
    if not rows:
        return []

    has_vectors = any(ch.embedding_json for ch, _ in rows)
    q_vec: list[float] | None = None
    if has_vectors:
        vecs, _ = _embed_texts([clean_q])
        q_vec = vecs[0] if vecs else None

    scored: list[tuple[float, KnowledgeChunk, KnowledgeDoc]] = []
    for ch, doc in rows:
        lex = _lexical_score(clean_q, ch.content)
        if q_vec and ch.embedding_json:
            cos = _cosine(q_vec, ch.embedding_json)
            score = round(max(cos, lex * 0.85), 3)
        else:
            score = lex
        if score >= 0.18:
            scored.append((score, ch, doc))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [
        {
            "doc_id": doc.id,
            "doc_code": doc.doc_code,
            "title": doc.title,
            "doc_type": doc.doc_type,
            "score": round(score, 3),
            "content": ch.content,
        }
        for score, ch, doc in scored[:limit]
    ]


class KnowledgePasteIn(BaseModel):
    title: str = Field(min_length=2, max_length=190)
    content: str = Field(min_length=10, max_length=40000)
    doc_type: str = Field(default="SOP", max_length=24)


@router.get("/docs")
def list_knowledge_docs(
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    docs = list(
        db.scalars(
            select(KnowledgeDoc)
            .where(KnowledgeDoc.workspace_id == ctx.workspace.id)
            .order_by(KnowledgeDoc.created_at.desc())
        )
    )
    return {
        "total": len(docs),
        "items": [
            {
                "id": d.id,
                "doc_code": d.doc_code,
                "title": d.title,
                "doc_type": d.doc_type,
                "section_count": d.section_count,
                "char_count": d.char_count,
                "embedding_model": d.embedding_model,
                "is_demo": d.is_demo,
                "created_at": d.created_at.isoformat(),
            }
            for d in docs
        ],
    }


@router.post("/paste", status_code=201)
def paste_knowledge_doc(
    payload: KnowledgePasteIn,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    doc = _save_doc(
        db,
        workspace_id=ctx.workspace.id,
        user_id=ctx.user.id,
        is_demo=ctx.workspace.is_demo,
        title=payload.title,
        content=payload.content,
        doc_type=payload.doc_type,
    )
    return {
        "id": doc.id,
        "doc_code": doc.doc_code,
        "title": doc.title,
        "doc_type": doc.doc_type,
        "section_count": doc.section_count,
        "char_count": doc.char_count,
        "embedding_model": doc.embedding_model,
        "created_at": doc.created_at.isoformat(),
    }


@router.post("/upload", status_code=201)
async def upload_knowledge_file(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    doc_type: str = Form(default=""),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    filename = file.filename or "document.txt"
    allowed = (".txt", ".md", ".markdown", ".csv")
    if not filename.lower().endswith(allowed):
        raise NexoraError(
            "Supported files: .txt, .md, .csv (Question,Answer columns become FAQs).",
            status_code=400,
            code="unsupported_doc_type",
        )
    raw = await file.read()
    if not raw:
        raise NexoraError("Uploaded file is empty.", status_code=400)
    if len(raw) > 2 * 1024 * 1024:
        raise NexoraError("File exceeds 2 MB limit.", status_code=413)
    text = raw.decode("utf-8", errors="replace").strip()
    if len(text) < 5:
        raise NexoraError("File has too little readable text.", status_code=400)
    doc = _save_doc(
        db,
        workspace_id=ctx.workspace.id,
        user_id=ctx.user.id,
        is_demo=ctx.workspace.is_demo,
        title=title or filename.rsplit(".", 1)[0].replace("-", " ").replace("_", " "),
        content=text,
        doc_type=doc_type or None,
        filename=filename,
    )
    return {
        "id": doc.id,
        "doc_code": doc.doc_code,
        "title": doc.title,
        "doc_type": doc.doc_type,
        "section_count": doc.section_count,
        "char_count": doc.char_count,
        "embedding_model": doc.embedding_model,
        "created_at": doc.created_at.isoformat(),
    }


@router.get("/search")
def search_knowledge_base(
    q: str = Query(..., min_length=1, max_length=300),
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    hits = retrieve_knowledge(db, workspace_id=ctx.workspace.id, query=q, limit=5)
    return {"query": q, "count": len(hits), "results": hits}


@router.delete("/docs/{doc_id}")
def delete_knowledge_doc(
    doc_id: str,
    ctx: TenantContext = Depends(get_tenant_context),
    db: Session = Depends(get_db),
) -> dict[str, bool]:
    doc = db.scalar(
        select(KnowledgeDoc).where(
            KnowledgeDoc.id == doc_id, KnowledgeDoc.workspace_id == ctx.workspace.id
        )
    )
    if not doc:
        raise NexoraError("Document not found.", status_code=404, code="not_found")
    db.delete(doc)
    db.commit()
    return {"deleted": True}
