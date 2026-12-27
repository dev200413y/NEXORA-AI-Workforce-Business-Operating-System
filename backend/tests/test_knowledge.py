"""Tests for NEXORA Knowledge Base upload, CSV FAQ parsing, RAG search, and deletion."""

from __future__ import annotations

import io

from fastapi.testclient import TestClient


def _auth(client: TestClient) -> dict[str, str]:
    r = client.post("/api/v1/auth/demo", json={"workspace": "retail"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_knowledge_paste_csv_search_and_delete(client: TestClient) -> None:
    headers = _auth(client)

    p = client.post(
        "/api/v1/knowledge/paste",
        headers=headers,
        json={
            "title": "Store Delivery Policy",
            "doc_type": "POLICY",
            "content": "Delivery timing is 9 AM to 9 PM daily.\n\nReturns accepted within 7 days.",
        },
    )
    assert p.status_code == 201
    doc_id = p.json()["id"]
    assert p.json()["doc_code"].startswith("KB-")

    csv_body = "Question,Answer\nWhat is lunch timing?,Lunch break is 1 PM to 2 PM daily.\n"
    up = client.post(
        "/api/v1/knowledge/upload",
        headers=headers,
        files={"file": ("faq.csv", io.BytesIO(csv_body.encode("utf-8")), "text/csv")},
    )
    assert up.status_code == 201
    assert up.json()["doc_type"] == "FAQ"

    s = client.get("/api/v1/knowledge/search?q=delivery%20timing", headers=headers)
    assert s.status_code == 200
    assert s.json()["count"] >= 1
    assert "9 AM" in s.json()["results"][0]["content"]

    dl = client.delete(f"/api/v1/knowledge/docs/{doc_id}", headers=headers)
    assert dl.status_code == 200
    assert dl.json()["deleted"] is True
