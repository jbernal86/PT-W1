import os
from typing import Optional

try:
    from anthropic import Anthropic
    _client: Optional["Anthropic"] = (
        Anthropic() if os.getenv("ANTHROPIC_API_KEY") else None
    )
except ImportError:
    _client = None

MODEL = os.getenv("AETHER_MODEL", "claude-opus-4-7")

from .integrations import fetch_new_leads, fetch_active_listings, fetch_disclosure


AGENTS = {
    "isa": {
        "name": "Sarah",
        "role": "ISA Agent",
        "idle_task": "Monitoring Inbox",
        "active_task": "Drafting Lead Follow-up",
    },
    "marketer": {
        "name": "Kai",
        "role": "Marketer Agent",
        "idle_task": "Watching New Listings",
        "active_task": "Creating Marketing Kit",
    },
    "tc": {
        "name": "Alex",
        "role": "TC Agent",
        "idle_task": "Analyzing Disclosure API",
        "active_task": "Reviewing Disclosure",
    },
}


def _ask(system: str, user: str, max_tokens: int = 1000) -> str:
    if _client is None:
        return _stub_response(user)
    msg = _client.messages.create(
        model=MODEL,
        max_tokens=max_tokens,
        system=system,
        messages=[{"role": "user", "content": user}],
    )
    return "".join(block.text for block in msg.content if getattr(block, "type", None) == "text")


def _stub_response(user: str) -> str:
    return (
        "[DEMO MODE — set ANTHROPIC_API_KEY in .env to enable real drafts]\n\n"
        f"Agent input:\n{user[:400]}\n\n"
        "---\n"
        "Hi {first_name},\n\nThanks for reaching out about the property. "
        "I'd love to set up a quick 15-minute call to learn what you're "
        "looking for and share a few options that fit. Are you free "
        "tomorrow afternoon?\n\nBest,\nSarah"
    )


def isa_run(payload: dict) -> dict:
    leads = fetch_new_leads(limit=1)
    if not leads:
        return {
            "type": "lead_triage",
            "title": "No new leads",
            "content": "Inbox is clear.",
            "context": {},
        }
    lead = leads[0]
    user = (
        f"New inbound lead:\n"
        f"Name: {lead['name']}\n"
        f"Email: {lead['email']}\n"
        f"Source: {lead['source']}\n"
        f"Message: {lead['message']}\n"
        f"Property of interest: {lead.get('property_address') or 'unspecified'}\n\n"
        "Draft a warm, concise follow-up email (<150 words). End with a "
        "clear CTA to book a 15-minute call. Use the lead's first name. "
        "No emojis. Output only the email body."
    )
    content = _ask(
        "You are Sarah, an Inside Sales Agent (ISA) for a real-estate "
        "brokerage. You draft personalized follow-up emails that get "
        "responses.",
        user,
    )
    return {
        "type": "lead_triage",
        "title": f"Drafted follow-up email to Lead {lead['name']}",
        "content": content,
        "context": lead,
    }


def marketer_run(payload: dict) -> dict:
    listings = fetch_active_listings(limit=1)
    if not listings:
        return {
            "type": "marketing_kit",
            "title": "No new listings",
            "content": "Nothing to market.",
            "context": {},
        }
    listing = listings[0]
    user = (
        f"New listing to promote:\n"
        f"Address: {listing['address']}\n"
        f"Price: ${listing['price']:,}\n"
        f"Beds/Baths: {listing['beds']}/{listing['baths']}\n"
        f"Sqft: {listing['sqft']}\n"
        f"Highlights: {listing['highlights']}\n\n"
        "Produce a marketing kit:\n"
        "1. Instagram caption (3 lines + 5 hashtags)\n"
        "2. Property flyer headline + 3 bullet selling points\n"
        "3. Email blast subject + 1-paragraph body\n"
        "Bold, confident voice."
    )
    content = _ask(
        "You are Kai, a real-estate marketing agent. You write punchy, "
        "on-brand marketing copy that converts.",
        user,
        max_tokens=1500,
    )
    return {
        "type": "marketing_kit",
        "title": f"Marketing Kit: {listing['address']}",
        "content": content,
        "context": listing,
    }


def tc_run(payload: dict) -> dict:
    disclosure = fetch_disclosure()
    user = (
        f"Property: {disclosure['address']}\n"
        f"Disclosure excerpt:\n{disclosure['text']}\n\n"
        "Identify (a) any material defects, (b) any unusual clauses or "
        "risks, (c) action items for the buyer. Output as a structured "
        "brief the agent can forward to the buyer. Do not give legal advice."
    )
    content = _ask(
        "You are Alex, a Transaction Coordinator (TC). You analyze "
        "real-estate disclosures and surface risks plainly. You never "
        "give legal advice.",
        user,
        max_tokens=1200,
    )
    return {
        "type": "disclosure_review",
        "title": f"Disclosure Review: {disclosure['address']}",
        "content": content,
        "context": disclosure,
    }


_RUNNERS = {"isa": isa_run, "marketer": marketer_run, "tc": tc_run}


def run_agent(agent_id: str, payload: dict) -> dict:
    return _RUNNERS[agent_id](payload)
