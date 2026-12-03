"""Stock operations. All stock changes go through here so every change leaves a StockMovement."""
from django.db import transaction
from django.db.models import Sum

from .models import StockLevel, StockMovement, Warehouse


class StockError(Exception):
    pass


def _level(product, warehouse):
    level, _ = StockLevel.objects.select_for_update().get_or_create(product=product, warehouse=warehouse)
    return level


def available(product):
    agg = StockLevel.objects.filter(product=product).aggregate(q=Sum("quantity"), r=Sum("reserved"))
    return (agg["q"] or 0) - (agg["r"] or 0)


def _ordered_levels(product, preferred=None):
    levels = list(StockLevel.objects.select_for_update().filter(product=product, warehouse__is_active=True).select_related("warehouse").order_by("warehouse_id"))
    if preferred:
        levels.sort(key=lambda lv: lv.warehouse_id != preferred.id)
    return levels


@transaction.atomic
def reserve(product, qty, reference, preferred=None, user=""):
    """Reserve qty across warehouses (preferred first). Raises StockError if not enough."""
    if available(product) < qty:
        raise StockError(f"Only {available(product)} of {product.display_name} available")
    remaining = qty
    for lv in _ordered_levels(product, preferred):
        take = min(remaining, lv.quantity - lv.reserved)
        if take <= 0:
            continue
        lv.reserved += take
        lv.save(update_fields=["reserved"])
        StockMovement.objects.create(product=product, warehouse=lv.warehouse, kind="reserve", quantity=take, reference=reference, user=user)
        remaining -= take
        if remaining == 0:
            break


@transaction.atomic
def release(product, qty, reference, user=""):
    """Release reservations made under a reference."""
    remaining = qty
    for lv in _ordered_levels(product):
        take = min(remaining, lv.reserved)
        if take <= 0:
            continue
        lv.reserved -= take
        lv.save(update_fields=["reserved"])
        StockMovement.objects.create(product=product, warehouse=lv.warehouse, kind="release", quantity=-take, reference=reference, user=user)
        remaining -= take
        if remaining == 0:
            break


@transaction.atomic
def deduct(product, qty, reference, kind="sale", preferred=None, from_reserved=False, user=""):
    """Take qty off on-hand stock. If from_reserved, the reservation is consumed too."""
    if not from_reserved and available(product) < qty:
        raise StockError(f"Only {available(product)} of {product.display_name} available")
    remaining = qty
    for lv in _ordered_levels(product, preferred):
        free = lv.reserved if from_reserved else lv.quantity - lv.reserved
        take = min(remaining, free, lv.quantity)
        if take <= 0:
            continue
        lv.quantity -= take
        if from_reserved:
            lv.reserved -= take
        lv.save(update_fields=["quantity", "reserved"])
        StockMovement.objects.create(product=product, warehouse=lv.warehouse, kind=kind, quantity=-take, reference=reference, user=user)
        remaining -= take
        if remaining == 0:
            break
    if remaining:
        raise StockError(f"Could not deduct {qty} of {product.display_name}")


@transaction.atomic
def receive(product, warehouse, qty, reference, kind="receipt", note="", user=""):
    lv = _level(product, warehouse)
    lv.quantity += qty
    lv.save(update_fields=["quantity"])
    StockMovement.objects.create(product=product, warehouse=warehouse, kind=kind, quantity=qty, reference=reference, note=note, user=user)


@transaction.atomic
def adjust(product, warehouse, qty, note, user=""):
    lv = _level(product, warehouse)
    if lv.quantity + qty < lv.reserved:
        raise StockError("Adjustment would leave less stock than is reserved")
    lv.quantity += qty
    lv.save(update_fields=["quantity"])
    StockMovement.objects.create(product=product, warehouse=warehouse, kind="adjust", quantity=qty, note=note, user=user)


@transaction.atomic
def transfer(product, source: Warehouse, target: Warehouse, qty, note="", user=""):
    if source == target:
        raise StockError("Choose two different warehouses")
    src = _level(product, source)
    if src.quantity - src.reserved < qty:
        raise StockError(f"Only {src.quantity - src.reserved} free at {source.name}")
    dst = _level(product, target)
    src.quantity -= qty
    dst.quantity += qty
    src.save(update_fields=["quantity"])
    dst.save(update_fields=["quantity"])
    ref = f"TRF-{source.code}-{target.code}"
    StockMovement.objects.create(product=product, warehouse=source, kind="transfer_out", quantity=-qty, reference=ref, note=note, user=user)
    StockMovement.objects.create(product=product, warehouse=target, kind="transfer_in", quantity=qty, reference=ref, note=note, user=user)
