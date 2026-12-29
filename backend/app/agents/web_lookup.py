"""Live web lookup & scraper tool for NEXORA Voice Studio (zero API keys, honest sources).

Supports:
  1. Real-time weather & temperature for any city (Open-Meteo Geocoding + Forecast API)
  2. Real-time currency exchange rates (open.er-api.com, e.g., USD to INR)
  3. Live general web search snippets (DuckDuckGo HTML)
  4. Live India news & trending headlines fallback (Google News RSS)

Every external snippet is sanitized with sanitize_untrusted_text before reaching any LLM prompt.
Never fabricates numbers or answers when external sources are unavailable.
"""

from __future__ import annotations

import html
import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from typing import Any

import httpx

from app.agents.tools import sanitize_untrusted_text

_UA = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
    )
}

_WEATHER_CODES: dict[int, str] = {
    0: "clear sky",
    1: "mainly clear",
    2: "partly cloudy",
    3: "overcast",
    45: "foggy",
    48: "depositing rime fog",
    51: "light drizzle",
    53: "moderate drizzle",
    55: "dense drizzle",
    61: "slight rain",
    63: "moderate rain",
    65: "heavy rain",
    71: "light snow",
    73: "moderate snow",
    75: "heavy snow",
    80: "rain showers",
    81: "moderate rain showers",
    82: "violent rain showers",
    95: "thunderstorm",
}

_WEATHER_RE = re.compile(
    r"\b(weather|temperature|temp|mausam|garmi|thandi|sardi|barish|rain|forecast|climate|humidity)\b"
    r"|मौसम|तापमान|बारिश|गर्मी|ठंड",
    re.IGNORECASE,
)
_FX_RE = re.compile(
    r"\b(usd|dollar|eur|euro|gbp|pound|jpy|yen|aed|dirham)\b.*\b(inr|rupee|rupees|rate|price)\b"
    r"|\b(exchange rate|currency rate|dollar ka rate|usd to inr)\b",
    re.IGNORECASE,
)
_NEWS_RE = re.compile(
    r"\b(news|headline|latest news|today'?s news|aaj ki khabar|gold rate|silver rate|cricket|score|"
    r"match|ipl|nifty|sensex|stock price|bitcoin|btc|petrol|diesel|who won|result)\b"
    r"|खबर|न्यूज़|ताज़ा|सोने का भाव|क्रिकेट|स्कोर",
    re.IGNORECASE,
)

# Never hijack workspace/action commands (Calendar, Gmail, Drive, Sheets, reminders, bills)
_ACTION_EXCLUSION_RE = re.compile(
    r"\b(google calendar|calendar|google sheets?|google drive|google docs?|google meet|gmail|"
    r"google mail|google maps?|remind|reminder|alarm|schedule|meeting|appointment|"
    r"email|mail|bill|invoice|inventory|product add|stock)\b"
    r"|कैलेंडर|रिमाइंडर|याद दिला|मीटिंग|ईमेल|मेल|बिल|इन्वेंटरी",
    re.IGNORECASE,
)


@dataclass
class WebLookupResult:
    kind: str  # "weather" | "currency" | "web_search" | "news" | "none"
    summary: str
    source_label: str
    source_url: str | None


def detect_web_intent(text: str) -> bool:
    """Return True when the utterance asks for live/current internet information."""
    clean = text.strip()
    if not clean:
        return False
    lower = clean.lower()
    if _WEATHER_RE.search(clean) or _FX_RE.search(clean) or _NEWS_RE.search(clean):
        return True
    # Workspace actions like "10 baje ka Google Calendar set kar do" must never hit web search.
    if _ACTION_EXCLUSION_RE.search(clean):
        return False
    if "google " in lower and not any(
        w in lower
        for w in ("google search", "google karo", "google pe search", "google par search")
    ):
        return False
    return any(
        k in lower
        for k in (
            "search ",
            "google search",
            "google karo",
            "internet",
            "online check",
            "net se",
            "batao kitna",
            "price of ",
            "who is ",
            "what is the current",
            "rate today",
            "live ",
        )
    )


def _extract_city(text: str) -> str:
    # Try common English/Hinglish city patterns: "in Mumbai", "at Jaipur", "Delhi ka mausam"
    m1 = re.search(
        r"\b(?:in|at|for|of)\s+([A-Za-z][A-Za-z\s]{2,24}?)(?:\s+(?:today|now|right|weather|temp)|[?.!,]|$)",
        text,
        re.IGNORECASE,
    )
    if m1:
        city = m1.group(1).strip()
        if city.lower() not in ("the", "my", "this", "today", "now"):
            return city
    m2 = re.search(
        r"\b([A-Za-z][A-Za-z]{2,20})\s+(?:ka|ki|ke|mein|me)\s+(?:weather|temp|temperature|mausam|barish)",
        text,
        re.IGNORECASE,
    )
    if m2:
        return m2.group(1).strip()
    known = (
        "delhi",
        "mumbai",
        "bengaluru",
        "bangalore",
        "hyderabad",
        "chennai",
        "kolkata",
        "pune",
        "jaipur",
        "ahmedabad",
        "lucknow",
        "noida",
        "gurgaon",
        "gurugram",
        "chandigarh",
        "indore",
        "bhopal",
        "patna",
        "surat",
        "kochi",
        "agra",
        "kanpur",
        "varanasi",
        "london",
        "dubai",
        "singapore",
        "tokyo",
        "new york",
    )
    low = text.lower()
    for city in known:
        if city in low:
            return city.title()
    return "Delhi"


def _fetch_weather(city: str) -> WebLookupResult | None:
    try:
        with httpx.Client(timeout=6.0, headers=_UA) as client:
            geo = client.get(
                "https://geocoding-api.open-meteo.com/v1/search",
                params={"name": city, "count": 1, "language": "en"},
            )
            geo.raise_for_status()
            results = geo.json().get("results") or []
            if not results:
                return None
            top = results[0]
            name = str(top.get("name") or city)
            country = str(top.get("country") or "")
            lat = top["latitude"]
            lon = top["longitude"]

            fc = client.get(
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "current": (
                        "temperature_2m,apparent_temperature,relative_humidity_2m,"
                        "wind_speed_10m,weather_code"
                    ),
                },
            )
            fc.raise_for_status()
            cur: dict[str, Any] = fc.json().get("current") or {}
            temp = cur.get("temperature_2m")
            feels = cur.get("apparent_temperature")
            hum = cur.get("relative_humidity_2m")
            wind = cur.get("wind_speed_10m")
            cond = _WEATHER_CODES.get(int(cur.get("weather_code", -1)), "variable conditions")
            place = f"{name}, {country}".strip(", ")
            return WebLookupResult(
                kind="weather",
                summary=(
                    f"Live weather in {place}: {temp}°C (feels like {feels}°C), "
                    f"{cond}, humidity {hum}%, wind {wind} km/h."
                ),
                source_label=f"Open-Meteo · {name}",
                source_url="https://open-meteo.com/",
            )
    except (httpx.HTTPError, KeyError, ValueError):
        return None


def _fetch_currency(text: str) -> WebLookupResult | None:
    low = text.lower()
    base = "USD"
    if "eur" in low or "euro" in low:
        base = "EUR"
    elif "gbp" in low or "pound" in low:
        base = "GBP"
    elif "aed" in low or "dirham" in low:
        base = "AED"
    elif "jpy" in low or "yen" in low:
        base = "JPY"
    try:
        with httpx.Client(timeout=6.0, headers=_UA) as client:
            r = client.get(f"https://open.er-api.com/v6/latest/{base}")
            r.raise_for_status()
            data = r.json()
            rates = data.get("rates") or {}
            inr = rates.get("INR")
            if not inr:
                return None
            return WebLookupResult(
                kind="currency",
                summary=f"Live exchange rate: 1 {base} = ₹{round(float(inr), 2)} INR.",
                source_label=f"ExchangeRate-API · {base}/INR",
                source_url="https://www.exchangerate-api.com/",
            )
    except (httpx.HTTPError, KeyError, ValueError):
        return None


def _strip_tags(raw: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", " ", raw)).strip()


def _fetch_ddg_snippets(query: str) -> WebLookupResult | None:
    try:
        with httpx.Client(timeout=7.0, headers=_UA, follow_redirects=True) as client:
            r = client.get("https://html.duckduckgo.com/html/", params={"q": query})
            if r.status_code >= 400:
                return None
            body = r.text
        snippets = re.findall(
            r'class="result__snippet"[^>]*>(.*?)</a>', body, re.DOTALL | re.IGNORECASE
        )
        titles = re.findall(
            r'class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>', body, re.DOTALL | re.IGNORECASE
        )
        parts: list[str] = []
        first_url: str | None = None
        for idx in range(min(3, len(titles))):
            href, raw_title = titles[idx]
            title_clean = sanitize_untrusted_text(_strip_tags(raw_title))[:120]
            snip_clean = (
                sanitize_untrusted_text(_strip_tags(snippets[idx]))[:200]
                if idx < len(snippets)
                else ""
            )
            if idx == 0 and href.startswith("http"):
                first_url = href
            if title_clean or snip_clean:
                parts.append(f"{idx + 1}. {title_clean}: {snip_clean}".strip(": "))
        if not parts:
            return None
        return WebLookupResult(
            kind="web_search",
            summary=" | ".join(parts),
            source_label="DuckDuckGo Live Search",
            source_url=first_url or f"https://duckduckgo.com/?q={query.replace(' ', '+')}",
        )
    except (httpx.HTTPError, ValueError):
        return None


def _fetch_google_news(query: str) -> WebLookupResult | None:
    try:
        with httpx.Client(timeout=6.0, headers=_UA, follow_redirects=True) as client:
            r = client.get(
                "https://news.google.com/rss/search",
                params={"q": query, "hl": "en-IN", "gl": "IN", "ceid": "IN:en"},
            )
            r.raise_for_status()
            root = ET.fromstring(r.text)
        items = root.findall("./channel/item")[:3]
        if not items:
            return None
        lines: list[str] = []
        first_link: str | None = None
        for idx, item in enumerate(items):
            t = sanitize_untrusted_text((item.findtext("title") or "").strip())[:140]
            pub = (item.findtext("pubDate") or "").strip()[:16]
            if idx == 0:
                first_link = (item.findtext("link") or "").strip() or None
            if t:
                lines.append(f"{idx + 1}. {t} ({pub})" if pub else f"{idx + 1}. {t}")
        if not lines:
            return None
        return WebLookupResult(
            kind="news",
            summary=" | ".join(lines),
            source_label="Google News India (Live)",
            source_url=first_link or "https://news.google.com/",
        )
    except (httpx.HTTPError, ET.ParseError, ValueError):
        return None


def fetch_live_web_data(query: str, city_hint: str | None = None) -> WebLookupResult:
    """Route query to the best verified live internet source."""
    clean_q = sanitize_untrusted_text(query).strip()[:200]

    if _WEATHER_RE.search(clean_q):
        city = (city_hint or "").strip() or _extract_city(clean_q)
        weather = _fetch_weather(city)
        if weather:
            return weather

    if _FX_RE.search(clean_q):
        fx = _fetch_currency(clean_q)
        if fx:
            return fx

    if _NEWS_RE.search(clean_q):
        news = _fetch_google_news(clean_q)
        if news:
            return news

    ddg = _fetch_ddg_snippets(clean_q)
    if ddg:
        return ddg

    news_fb = _fetch_google_news(clean_q)
    if news_fb:
        return news_fb

    return WebLookupResult(
        kind="none",
        summary="No verified live web result could be fetched right now.",
        source_label="Live Web",
        source_url=None,
    )
