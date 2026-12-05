from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from catalog.models import Product
from customers.models import Customer, normalise_phone
from finance.services import confirm_payment, notify, start_payment
from inventory import services as stock
from inventory.models import Warehouse

from .models import Order, OrderEvent, OrderItem, Quotation, next_number


class CheckoutError(Exception):
    pass


def zone_fee(code):
    for z in settings.DELIVERY_ZONES:
        if z["code"] == code:
            return Decimal(z["fee"])
    raise CheckoutError("Choose a delivery zone")


@transaction.atomic
def checkout(data):
    """Customer checkout. Verifies stock, reserves it, creates the order and starts payment.

    data: customer{name, phone, email}, items[{product, quantity}], fulfilment, delivery_zone,
    delivery_address, collection_warehouse, payment_method, mpesa_phone, card_reference,
    book_fitting, fitting_date
    """
    items = data.get("items") or []
    if not items:
        raise CheckoutError("Your cart is empty")
    c = data["customer"]
    customer = Customer.upsert(c["name"], c["phone"], c.get("email", ""))

    fulfilment = data.get("fulfilment", "collection")
    fee, warehouse = Decimal("0"), None
    if fulfilment == "delivery":
        fee = zone_fee(data.get("delivery_zone"))
        if not data.get("delivery_address"):
            raise CheckoutError("Enter a delivery address")
    else:
        warehouse = Warehouse.objects.filter(pk=data.get("collection_warehouse"), is_collection_point=True).first()
        if not warehouse:
            raise CheckoutError("Choose a collection branch")

    method = data.get("payment_method")
    if method not in dict(Order.PAYMENT_METHODS):
        raise CheckoutError("Choose a payment method")

    order = Order.objects.create(
        number=next_number(Order, "ORD-"),
        customer=customer,
        fulfilment=fulfilment,
        delivery_zone=data.get("delivery_zone", "") if fulfilment == "delivery" else "",
        delivery_address=data.get("delivery_address", ""),
        delivery_fee=fee,
        collection_warehouse=warehouse,
        payment_method=method,
        notes=data.get("notes", ""),
    )
    tyre_count = 0
    for line in items:
        product = Product.objects.filter(pk=line["product"], is_active=True).first()
        qty = int(line.get("quantity", 1))
        if not product or qty < 1:
            raise CheckoutError("An item in your cart is no longer available")
        try:
            stock.reserve(product, qty, order.number, preferred=warehouse)
        except stock.StockError as e:
            raise CheckoutError(str(e))
        OrderItem.objects.create(order=order, product=product, description=product.display_name, quantity=qty, unit_price=product.price, unit_cost=product.cost)
        if product.kind == "tyre":
            tyre_count += qty
    order.stock_state = "reserved"
    order.save(update_fields=["stock_state"])
    OrderEvent.objects.create(order=order, status="confirmed", note="Order placed online, stock reserved")

    if data.get("book_fitting") and tyre_count and fulfilment == "collection":
        from workshop.services import book_fitting_for_order

        order.fitting_job = book_fitting_for_order(order, tyre_count, data.get("fitting_date"))
        order.save(update_fields=["fitting_job"])

    phone = normalise_phone(data.get("mpesa_phone") or customer.phone)
    try:
        payment = start_payment(method=method, amount=order.total, order=order, phone=phone, card_reference=data.get("card_reference", ""))
    except RuntimeError as e:
        raise CheckoutError(f"M-Pesa: {e}")
    notify(customer, f"Express Auto Care: order {order.number} confirmed. Total KES {order.total:,.0f}. Track at our site with your order number.", order.number)
    return order, payment


@transaction.atomic
def mark_order_paid(order):
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.payment_status == "paid":
        return order
    order.payment_status = "paid"
    if order.stock_state == "reserved":
        for item in order.items.select_related("product"):
            if item.product:
                stock.deduct(item.product, item.quantity, order.number, kind="sale", preferred=order.collection_warehouse, from_reserved=True)
        order.stock_state = "deducted"
    order.save(update_fields=["payment_status", "stock_state"])
    OrderEvent.objects.create(order=order, status="paid", note=f"Payment received by {order.get_payment_method_display()}. Invoice {order.invoice_number} issued, inventory updated.")
    return order


@transaction.atomic
def advance_order(order, user=""):
    nxt = order.next_status
    if not nxt:
        raise CheckoutError("Order is already complete")
    if nxt in ("delivered", "collected") and order.payment_status != "paid":
        if order.payment_method in ("cash", "card"):
            # Cash or card paid on delivery / at the counter
            p = start_payment(method=order.payment_method, amount=order.total, order=order)
            confirm_payment(p, f"{order.payment_method.upper()}-{order.number}", "Paid on handover")
            order.refresh_from_db()
        else:
            raise CheckoutError("Confirm payment before handing over the goods")
    order.status = nxt
    if nxt in ("delivered", "collected"):
        order.completed_at = timezone.now()
    order.save(update_fields=["status", "completed_at"])
    OrderEvent.objects.create(order=order, status=nxt, note=f"Updated by {user}" if user else "")
    msg = {
        "packed": "is packed",
        "dispatched": "is on the way",
        "ready": "is ready for collection",
        "delivered": "was delivered. Thank you! Rate us on the tracking page.",
        "collected": "was collected. Thank you! Rate us on the tracking page.",
    }.get(nxt)
    if msg:
        notify(order.customer, f"Express Auto Care: order {order.number} {msg}", order.number)
    return order


@transaction.atomic
def cancel_order(order, reason=""):
    if order.is_complete:
        raise CheckoutError("Completed orders cannot be cancelled; record a return instead")
    for item in order.items.select_related("product"):
        if not item.product:
            continue
        if order.stock_state == "reserved":
            stock.release(item.product, item.quantity, order.number)
        elif order.stock_state == "deducted":
            wh = order.collection_warehouse or Warehouse.objects.first()
            stock.receive(item.product, wh, item.quantity, order.number, kind="return", note="Order cancelled")
    order.stock_state = "released"
    order.status = "cancelled"
    order.save(update_fields=["status", "stock_state"])
    OrderEvent.objects.create(order=order, status="cancelled", note=reason)
    return order


def request_quote(data):
    c = data["customer"]
    customer = Customer.upsert(c["name"], c["phone"], c.get("email", ""))
    q = Quotation.objects.create(number=next_number(Quotation, "QT-"), customer=customer, vehicle=data.get("vehicle", ""), request=data["request"])
    notify(customer, f"Express Auto Care: we received quotation request {q.number}. We'll reply with a price shortly.", q.number)
    return q
