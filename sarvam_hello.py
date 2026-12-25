"""Minimal Sarvam AI chat completion check."""

import os
import sys

from dotenv import load_dotenv
from sarvamai import SarvamAI

load_dotenv()

api_key = os.getenv("SARVAM_API_KEY", "").strip()
if not api_key:
    print("SARVAM_API_KEY is missing. Paste your key into .env and re-run.", file=sys.stderr)
    sys.exit(1)

client = SarvamAI(api_subscription_key=api_key)

response = client.chat.completions(
    model="sarvam-105b-conversations",
    messages=[{"role": "user", "content": "Say hello in one short sentence and mention you are ready."}],
)

print(response.choices[0].message.content)
