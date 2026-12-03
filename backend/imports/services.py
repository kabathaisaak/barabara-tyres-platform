from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.utils import timezone

from inventory import services as stock

from .models import ImportDocument, PurchaseOrder

D = Decimal
CENT = D("0.01")


def _q(x):
    return D(x).quantize(CENT, rounding=ROUND_HALF_UP)


def landed_cost(po: PurchaseOrder):
    """Kenyan landed cost: CIF + import duty + IDF + RDL + local charges, allocated by FOB value.
    VAT on imports (16% of CIF + duty) is shown separately because it is recoverable input tax."""
    lines = list(po.lines.select_related("product"))
    fx = po.exchange_rate
    fob = sum((l.unit_price_fx * l.quantity * fx for l in lines), D(0))
    cif = fob + po.freight_kes + po.insurance_kes
    duty = cif * po.duty_rate / 100
    idf = cif * po.idf_rate / 100
    rdl = cif * po.rdl_rate / 100
    vat = (cif + duty) * po.vat_rate / 100
    local = po.port_charges_kes + po.clearing_kes + po.transport_kes
    landed = cif + duty + idf + rdl + local
    out = []
    for l in lines:
        line_fob = l.unit_price_fx * l.quantity * fx
        share = line_fob / fob if fob else D(0)
        line_landed = landed * share
        units = (l.received_qty if l.received_qty is not None else l.quantity) - l.damaged_qty
        unit = line_landed / units if units > 0 else D(0)
        suggested = unit * (1 + po.markup_pct / 100) * (1 + po.vat_rate / 100)
        suggested = (suggested / 50).quantize(D(1), rounding=ROUND_HALF_UP) * 50
        out.append(
            {
                "line": l.id,
                "product": l.product_id,
                "sku": l.product.sku,
                "name": l.product.display_name,
                "quantity": l.quantity,
                "sellable_units": units,
                "fob_kes": _q(line_fob),
                "share_pct": _q(share * 100),
                "landed_total": _q(line_landed),
                "unit_landed": _q(unit),
                "current_cost": l.product.cost,
                "current_price": l.product.price,
                "suggested_price": suggested,
            }
        )
    return {
        "fob": _q(fob),
        "freight": po.freight_kes,
        "insurance": po.insurance_kes,
        "cif": _q(cif),
        "duty": _q(duty),
        "idf": _q(idf),
        "rdl": _q(rdl),
        "vat_recoverable": _q(vat),
        "local_charges": _q(local),
        "landed": _q(landed),
        "taxes_payable": _q(duty + idf + rdl + vat),
        "lines": out,
    }


class ImportError_(Exception):
    pass


@transaction.atomic
def advance(po: PurchaseOrder, data=None, user=""):
    data = data or {}
    if po.stage == 1:
        if not po.lines.exists():
            raise ImportError_("Add at least one product line")
        for kind, _ in ImportDocument.KINDS:
            ImportDocument.objects.get_or_create(po=po, kind=kind)
    elif po.stage == 2:
        missing = [k for k in ImportDocument.REQUIRED if not po.documents.filter(kind=k, received=True).exists()]
        if missing:
            labels = dict(ImportDocument.KINDS)
            raise ImportError_("Missing documents: " + ", ".join(labels[m] for m in missing))
        if po.shipping_status == "awaiting":
            po.shipping_status = "at_sea"
    elif po.stage == 3:
        if po.shipping_status not in ("released", "delivered"):
            raise ImportError_("Goods must be released by customs before receiving")
        po.shipping_status = "delivered"
        for l in po.lines.all():
            if l.received_qty is None:
                l.received_qty = l.quantity
                l.save(update_fields=["received_qty"])
    elif po.stage == 4:
        return post_to_inventory(po, update_prices=bool(data.get("update_prices", True)), user=user)
    else:
        raise ImportError_("Purchase order is complete")
    po.stage += 1
    po.save()
    return po


@transaction.atomic
def post_to_inventory(po: PurchaseOrder, update_prices=True, user=""):
    if po.posted_at:
        raise ImportError_("Already posted")
    if not po.warehouse:
        raise ImportError_("Choose the receiving warehouse")
    calc = landed_cost(po)
    by_line = {c["line"]: c for c in calc["lines"]}
    for l in po.lines.select_related("product"):
        c = by_line[l.id]
        units = c["sellable_units"]
        if units <= 0:
            continue
        product = l.product
        on_hand = sum(s.quantity for s in product.stock_levels.all())
        # Weighted average cost
        product.cost = _q((product.cost * on_hand + c["unit_landed"] * units) / (on_hand + units)) if on_hand > 0 else c["unit_landed"]
        if update_prices:
            product.price = c["suggested_price"]
        product.save()
        stock.receive(product, po.warehouse, units, po.number, kind="import", note=f"Landed KES {c['unit_landed']:,.2f}/unit", user=user)
    po.stage = 5
    po.posted_at = timezone.now()
    po.save()
    return po
