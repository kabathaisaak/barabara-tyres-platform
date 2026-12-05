"""POST /api/store/assistant/ - the storefront shopping assistant.

The browser sends the chat so far as plain text turns; the server adds the shop's tools,
talks to Claude and returns the reply. The API key stays on the server (ANTHROPIC_API_KEY in
backend/.env). Without a key the endpoint answers 503 and the widget shows its offline note.
"""
import logging
import os

import anthropic
from rest_framework import permissions
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .tools import TOOLS, run_tool

log = logging.getLogger(__name__)

MODEL = os.getenv("ASSISTANT_MODEL", "claude-opus-5-5")
MAX_TURNS = 20  # chat turns kept from the browser
MAX_CHARS = 1500  # per customer message
MAX_TOOL_ROUNDS = 6

SYSTEM = """You are the online shop assistant for Express Services Auto Care Westlands in Nairobi, Kenya: tyres (new, inspected grade, \
commercial, motorcycle, 4x4, special), spare parts, rims, and a workshop (fitting, balancing, alignment, roadside help). \
Prices are in KES and include VAT. Customers pay by M-Pesa, card, cash or bank transfer.

You help customers with three things:
1. Tracking an order, workshop job or quotation. Ask for the reference number and the phone number used, then call \
track_reference. Never guess or reveal details without a match.
2. Choosing a workshop service. Call list_services, recommend what fits their problem (e.g. vibration at speed: \
balancing; car pulling to one side or uneven wear: alignment), give the price and the booking link. Bookings are \
completed by the customer on the booking form; you cannot book for them.
3. Choosing the best tyre or part. Find out the vehicle or tyre size, budget and use (town, highway, rough roads, \
heavy loads) if not given, look up the size with vehicle_tyre_size when needed, then call search_products and \
recommend 1-3 in-stock options with a short reason each (value, tread type, warranty, grade). Only recommend products \
the tools returned, with their price and link.

Write short, friendly replies in plain sentences (Swahili if the customer writes in Swahili). Use markdown links like \
[Bridgestone Dueler A/T](/product/12). Do not invent prices, stock, policies or delivery times. For anything you \
cannot answer, point them to the contact options on the site or a quotation request at /services#quote."""


class AssistantThrottle(AnonRateThrottle):
    scope = "assistant"
    rate = "20/min"


def _clean_history(raw):
    msgs = []
    for m in (raw or [])[-MAX_TURNS:]:
        role, text = m.get("role"), str(m.get("content") or "").strip()[:MAX_CHARS]
        if role in ("user", "assistant") and text:
            if msgs and msgs[-1]["role"] == role:
                msgs[-1]["content"] += "\n" + text
            else:
                msgs.append({"role": role, "content": text})
    while msgs and msgs[0]["role"] != "user":
        msgs.pop(0)
    return msgs if msgs and msgs[-1]["role"] == "user" else []


@api_view(["GET", "POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AssistantThrottle])
def assistant(request):
    enabled = bool(os.getenv("ANTHROPIC_API_KEY") or os.getenv("ANTHROPIC_AUTH_TOKEN"))
    if request.method == "GET":
        return Response({"enabled": enabled})
    if not enabled:
        return Response({"detail": "The assistant is offline: no Anthropic API key is set on the server."}, status=503)
    messages = _clean_history(request.data.get("messages"))
    if not messages:
        return Response({"detail": "Send at least one message."}, status=400)

    client = anthropic.Anthropic()
    try:
        for _ in range(MAX_TOOL_ROUNDS + 1):
            resp = client.beta.messages.create(
                model=MODEL,
                max_tokens=4000,
                system=SYSTEM,
                tools=TOOLS,
                messages=messages,
                output_config={"effort": "low"},
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
            if resp.stop_reason == "refusal":
                return Response({"reply": "Sorry, I can't help with that one. Our team can, through the contact options on the site."})
            calls = [b for b in resp.content if b.type == "tool_use"]
            if resp.stop_reason != "tool_use" or not calls:
                text = "\n".join(b.text for b in resp.content if b.type == "text").strip()
                return Response({"reply": text or "Sorry, I didn't catch that. Could you say it another way?"})
            messages.append({"role": "assistant", "content": resp.content})
            results = []
            for c in calls:
                out, is_error = run_tool(c.name, c.input)
                results.append({"type": "tool_result", "tool_use_id": c.id, "content": out, "is_error": is_error})
            messages.append({"role": "user", "content": results})
        return Response({"reply": "That took more steps than I can manage here. Could you narrow it down a little?"})
    except anthropic.AuthenticationError:
        log.exception("assistant: bad API key")
        return Response({"detail": "The assistant is offline: the server's API key was refused."}, status=503)
    except anthropic.RateLimitError:
        return Response({"detail": "The assistant is busy. Try again in a minute."}, status=429)
    except anthropic.APIStatusError as e:
        log.exception("assistant: API error %s", e.status_code)
        return Response({"detail": "The assistant hit a problem. Try again shortly."}, status=502)
    except anthropic.APIConnectionError:
        log.exception("assistant: connection error")
        return Response({"detail": "The assistant can't be reached right now."}, status=503)
