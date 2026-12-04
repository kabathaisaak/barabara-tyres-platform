"""M-Pesa Daraja STK Push (Lipa na M-Pesa Online).

With MPESA_CONSUMER_KEY unset the client runs in simulation mode: the push is recorded and
confirmed immediately with a fake receipt, so the full checkout flow works in development.
"""
import base64
import random
import string
from datetime import datetime

import requests
from django.conf import settings

BASE = {"sandbox": "https://sandbox.safaricom.co.ke", "production": "https://api.safaricom.co.ke"}


def is_simulated():
    return not settings.MPESA["CONSUMER_KEY"]


def fake_receipt():
    return "S" + "".join(random.choices(string.ascii_uppercase + string.digits, k=9))


def _token():
    cfg = settings.MPESA
    r = requests.get(
        f"{BASE[cfg['ENV']]}/oauth/v1/generate?grant_type=client_credentials",
        auth=(cfg["CONSUMER_KEY"], cfg["CONSUMER_SECRET"]),
        timeout=15,
    )
    r.raise_for_status()
    return r.json()["access_token"]


def stk_push(phone: str, amount: int, account_ref: str, description: str):
    """Start an STK push. Returns dict with checkout_request_id (and simulated receipt if simulated)."""
    if is_simulated():
        return {"simulated": True, "checkout_request_id": "SIM-" + fake_receipt(), "receipt": fake_receipt()}
    cfg = settings.MPESA
    ts = datetime.now().strftime("%Y%m%d%H%M%S")
    password = base64.b64encode(f"{cfg['SHORTCODE']}{cfg['PASSKEY']}{ts}".encode()).decode()
    payload = {
        "BusinessShortCode": cfg["SHORTCODE"],
        "Password": password,
        "Timestamp": ts,
        "TransactionType": cfg["TRANSACTION_TYPE"],
        "Amount": int(amount),
        "PartyA": phone,
        "PartyB": cfg["SHORTCODE"],
        "PhoneNumber": phone,
        "CallBackURL": cfg["CALLBACK_URL"],
        "AccountReference": account_ref[:12],
        "TransactionDesc": description[:13],
    }
    r = requests.post(
        f"{BASE[cfg['ENV']]}/mpesa/stkpush/v1/processrequest",
        json=payload,
        headers={"Authorization": f"Bearer {_token()}"},
        timeout=20,
    )
    data = r.json()
    if r.status_code != 200 or data.get("ResponseCode") != "0":
        raise RuntimeError(data.get("errorMessage") or data.get("ResponseDescription") or "STK push failed")
    return {"simulated": False, "checkout_request_id": data["CheckoutRequestID"]}


def stk_query(checkout_request_id: str):
    """Ask Daraja how an STK push ended. Returns ("paid" | "failed" | "pending", description).

    Used when the callback cannot reach this server (e.g. running on a PC without a public URL).
    """
    cfg = settings.MPESA
    ts = datetime.now().strftime("%Y%m%d%H%M%S")
    password = base64.b64encode(f"{cfg['SHORTCODE']}{cfg['PASSKEY']}{ts}".encode()).decode()
    r = requests.post(
        f"{BASE[cfg['ENV']]}/mpesa/stkpushquery/v1/query",
        json={"BusinessShortCode": cfg["SHORTCODE"], "Password": password, "Timestamp": ts, "CheckoutRequestID": checkout_request_id},
        headers={"Authorization": f"Bearer {_token()}"},
        timeout=20,
    )
    try:
        data = r.json()
    except ValueError:  # Daraja sometimes answers with an HTML error page or rate-limit text
        return "pending", f"Daraja returned HTTP {r.status_code}"
    code = str(data.get("ResultCode", ""))
    desc = data.get("ResultDesc") or data.get("errorMessage") or ""
    if code == "0":
        return "paid", desc
    if code and code not in ("4999",):  # 4999 = still being processed
        return "failed", desc
    return "pending", desc


def parse_callback(body: dict):
    """Return (checkout_request_id, success, receipt, description) from a Daraja callback body."""
    cb = body.get("Body", {}).get("stkCallback", {})
    items = {i.get("Name"): i.get("Value") for i in cb.get("CallbackMetadata", {}).get("Item", [])}
    return cb.get("CheckoutRequestID"), cb.get("ResultCode") == 0, items.get("MpesaReceiptNumber", ""), cb.get("ResultDesc", "")
