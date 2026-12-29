"""Tests for Sarvam Cookbook Power Toolkit (Charts, Excel .xlsx, Soundbox AI, PPTX deck)."""

from __future__ import annotations

import io
from typing import Any

from fastapi.testclient import TestClient
from openpyxl import load_workbook
from pptx import Presentation


def _auth_header(client: TestClient) -> dict[str, str]:
    r = client.post("/api/v1/auth/demo", json={"account": "retail"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_charts_and_excel_workbook_export(client: TestClient) -> None:
    headers = _auth_header(client)

    charts = client.get("/api/v1/toolkit/charts", headers=headers)
    assert charts.status_code == 200
    body = charts.json()
    assert len(body["sales_series"]) == 4
    assert body["counts"]["products"] >= 1

    xlsx = client.get("/api/v1/toolkit/workbook.xlsx", headers=headers)
    assert xlsx.status_code == 200
    assert (
        xlsx.headers["content-type"]
        == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    wb = load_workbook(io.BytesIO(xlsx.content))
    assert wb.sheetnames == ["Summary", "GST Invoices", "Party Khata", "Inventory"]


def test_soundbox_insights_and_pptx_deck(client: TestClient, monkeypatch: Any) -> None:
    headers = _auth_header(client)
    from app.core import config as config_module

    monkeypatch.setenv("SARVAM_API_KEY", "")
    config_module.get_settings.cache_clear()
    try:
        sb = client.post(
            "/api/v1/toolkit/soundbox/insights",
            headers=headers,
            json={"language_code": "hi-IN", "question": "Aaj ki sale batao"},
        )
        assert sb.status_code == 200
        assert "sale" in sb.json()["announcement"].lower()

        deck = client.post(
            "/api/v1/toolkit/deck.pptx",
            headers=headers,
            json={
                "topic": "Organic Kirana Growth Plan",
                "language_code": "en-IN",
                "slide_count": 4,
            },
        )
        assert deck.status_code == 200
        prs = Presentation(io.BytesIO(deck.content))
        assert len(prs.slides) == 4
    finally:
        config_module.get_settings.cache_clear()
