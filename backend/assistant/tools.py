"""Tools the shop assistant can call. Each one reads the shop's own data and returns JSON text.

Nothing here writes to the database: bookings and orders are finished by the customer on the site,
and an order is only shown to someone who gives both its number and the phone number used for it.
"""
import json

from catalog.models import Product, VehicleModel
from catalog.serializers import ProductSerializer
from catalog.views import compatibility, filter_products
from customers.models import normalise_phone
from sales.models import Order, Quotation
from sales.serializers import OrderSerializer, QuotationSerializer
from workshop.models import JobCard, Service
from workshop.serializers import JobCardSerializer

MAX_RESULTS = 8


def _strict(schema):
    return {**schema, "additionalProperties": False}


TOOLS = [
    {
        "name": "search_products",
        "description": (
            "Search the shop's catalogue of tyres and spare parts. Returns only active products with price, "
            "stock and a page link. Use it before recommending anything; never recommend a product it did not return. "
            "Pass vehicle make and model for spare parts so each result says whether it fits."
        ),
        "strict": True,
        "input_schema": _strict({
            "type": "object",
            "properties": {
                "kind": {"type": "string", "enum": ["tyre", "part"], "description": "tyre or part"},
                "size": {"type": ["string", "null"], "description": "Tyre size such as 195/65R15, or null"},
                "tyre_category": {"type": ["string", "null"], "enum": ["new", "grade", "commercial", "motorcycle", "4x4", "special", None], "description": "Tyre group, or null"},
                "part_category": {"type": ["string", "null"], "description": "Part category code such as brakes, filters, batteries, suspension, wheels, or null"},
                "query": {"type": ["string", "null"], "description": "Free text: brand, pattern, part name or number, or null"},
                "max_price": {"type": ["number", "null"], "description": "Highest price per item in KES, or null"},
                "make": {"type": ["string", "null"], "description": "Vehicle make for part fitment, e.g. Toyota, or null"},
                "model": {"type": ["string", "null"], "description": "Vehicle model for part fitment, e.g. Fielder, or null"},
                "year": {"type": ["integer", "null"], "description": "Vehicle year, or null"},
            },
            "required": ["kind", "size", "tyre_category", "part_category", "query", "max_price", "make", "model", "year"],
        }),
    },
    {
        "name": "vehicle_tyre_size",
        "description": "Look up the standard tyre size for a vehicle the shop knows, by make and model.",
        "strict": True,
        "input_schema": _strict({
            "type": "object",
            "properties": {
                "make": {"type": "string", "description": "Vehicle make, e.g. Toyota"},
                "model": {"type": "string", "description": "Vehicle model, e.g. Probox"},
            },
            "required": ["make", "model"],
        }),
    },
    {
        "name": "list_services",
        "description": "List the workshop services with their code, fixed price (KES, VAT incl.), unit and what is recorded.",
        "strict": True,
        "input_schema": _strict({"type": "object", "properties": {}, "required": []}),
    },
    {
        "name": "track_reference",
        "description": (
            "Track an order (ORD-/INV-), workshop job (JC-/RCT-) or quotation (QT-) for the customer. "
            "Needs both the reference number and the phone number used for it; ask the customer for both first."
        ),
        "strict": True,
        "input_schema": _strict({
            "type": "object",
            "properties": {
                "reference": {"type": "string", "description": "Order, job card or quotation number"},
                "phone": {"type": "string", "description": "Phone number the customer used"},
            },
            "required": ["reference", "phone"],
        }),
    },
]


def search_products(kind, size=None, tyre_category=None, part_category=None, query=None, max_price=None, make=None, model=None, year=None):
    params = {"kind": kind, "size": size, "tyre_category": tyre_category, "part_category": part_category, "q": query}
    qs = filter_products(Product.objects.filter(is_active=True).select_related("inspection").prefetch_related("fitments__vehicle"), {k: v for k, v in params.items() if v})
    if max_price:
        qs = qs.filter(price__lte=max_price)
    vehicle = {"make": make, "model": model, "year": year} if make and model else None
    rows = []
    for p in qs.order_by("price")[:60]:
        d = ProductSerializer(p, context={"vehicle": vehicle}).data
        if d.get("available", 0) <= 0:
            continue
        fits = compatibility(p, vehicle) if vehicle and p.kind == "part" else None
        if vehicle and p.kind == "part" and fits is False:
            continue
        row = {
            "name": f"{p.brand} {p.pattern}".strip() if p.kind == "tyre" else p.name,
            "brand": p.brand,
            "price_kes": float(p.price),
            "in_stock": d.get("available"),
            "link": f"/product/{p.id}",
        }
        if p.kind == "tyre":
            row |= {"size": p.size, "load_speed": p.load_speed, "group": p.get_tyre_category_display(), "warranty": p.warranty}
            if getattr(p, "inspection", None):
                row |= {"grade": p.inspection.grade, "tread_mm": float(p.inspection.tread_depth_mm)}
        else:
            row |= {"part_number": p.part_number, "category": p.get_part_category_display(), "origin": p.origin}
            if fits is not None:
                row["fits_vehicle"] = fits
        rows.append(row)
        if len(rows) >= MAX_RESULTS:
            break
    return {"count": len(rows), "products": rows} if rows else {"count": 0, "note": "Nothing in stock matches. Offer a quotation: /services#quote"}


def vehicle_tyre_size(make, model):
    v = VehicleModel.objects.filter(make__iexact=make.strip(), model__icontains=model.strip()).first()
    if not v or not v.tyre_size:
        return {"found": False, "note": "Not in our list. Ask the customer to read the size off the tyre sidewall, e.g. 195/65R15."}
    return {"found": True, "vehicle": f"{v.make} {v.model}", "years": f"{v.year_from}-{v.year_to}", "tyre_size": v.tyre_size}


def list_services():
    return {
        "services": [
            {"code": s.code, "name": s.name, "price_kes": float(s.price), "unit": s.unit, "about": s.description, "book_link": f"/services?book={s.code}#book"}
            for s in Service.objects.filter(is_active=True)
        ],
        "roadside_help": "/services#book (choose roadside help)",
    }


def _trim(data, keep):
    return {k: data[k] for k in keep if k in data}


def track_reference(reference, phone):
    ref = reference.strip().upper()
    ph = normalise_phone(phone)
    if ref.startswith(("ORD", "INV")):
        o = Order.objects.filter(number=ref.replace("INV", "ORD")).select_related("customer").first()
        if o and o.customer.phone == ph:
            d = OrderSerializer(o).data
            return {"type": "order", "link": f"/track?ref={o.number}", **_trim(d, ["number", "status", "status_label", "payment_status", "payment_method", "fulfilment", "delivery_zone", "total", "created_at", "lines", "items"])}
    elif ref.startswith(("JC", "RCT")):
        j = JobCard.objects.filter(number=ref.replace("RCT", "JC")).select_related("customer").first()
        if j and j.customer.phone == ph:
            d = JobCardSerializer(j).data
            return {"type": "workshop job", "link": f"/track?ref={j.number}", **_trim(d, ["number", "status", "status_label", "current_step", "steps_done", "scheduled_for", "total", "services"])}
    elif ref.startswith("QT"):
        q = Quotation.objects.filter(number=ref).select_related("customer").first()
        if q and q.customer.phone == ph:
            d = QuotationSerializer(q).data
            return {"type": "quotation", "link": f"/track?ref={q.number}", **_trim(d, ["number", "status", "amount", "response", "request"])}
    # same answer whether the number or the phone is wrong, so nobody can probe for orders
    return {"found": False, "note": "No match for that number and phone. Ask the customer to check both."}


HANDLERS = {
    "search_products": search_products,
    "vehicle_tyre_size": vehicle_tyre_size,
    "list_services": list_services,
    "track_reference": track_reference,
}


def run_tool(name, args):
    fn = HANDLERS.get(name)
    if not fn:
        return json.dumps({"error": f"Unknown tool {name}"}), True
    try:
        return json.dumps(fn(**args), default=str)[:6000], False
    except Exception as e:  # report to the model instead of failing the chat
        return json.dumps({"error": f"{type(e).__name__}: {e}"}), True
