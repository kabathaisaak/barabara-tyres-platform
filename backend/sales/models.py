from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone

from catalog.models import Product
from customers.models import Customer
from inventory.models import Warehouse


def next_number(model, prefix, field="number", width=5, start=1001):
    """Sequential human-friendly numbers like ORD-01042."""
    last = model.objects.filter(**{f"{field}__startswith": prefix}).order_by("-id").values_list(field, flat=True).first()
    n = start
    if last:
        try:
            n = int(last.rsplit("-", 1)[1]) + 1
        except (IndexError, ValueError):
            n = model.objects.count() + start
    return f"{prefix}{n:0{width}d}"


class Order(models.Model):
    DELIVERY_FLOW = ["confirmed", "packed", "dispatched", "delivered"]
    COLLECTION_FLOW = ["confirmed", "packed", "ready", "collected"]
    STATUSES = [
        ("confirmed", "Confirmed"),
        ("packed", "Packed"),
        ("dispatched", "Dispatched"),
        ("ready", "Ready for collection"),
        ("delivered", "Delivered"),
        ("collected", "Collected"),
        ("cancelled", "Cancelled"),
    ]
    FULFILMENT = [("delivery", "Delivery"), ("collection", "Shop collection")]
    PAYMENT_METHODS = [("mpesa", "M-Pesa"), ("card", "Card"), ("cash", "Cash"), ("bank", "Bank transfer")]
    PAYMENT_STATUSES = [("pending", "Pending"), ("paid", "Paid"), ("failed", "Failed"), ("refunded", "Refunded")]
    STOCK_STATES = [("none", "Not allocated"), ("reserved", "Reserved"), ("deducted", "Deducted"), ("released", "Released")]

    number = models.CharField(max_length=20, unique=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="orders")
    status = models.CharField(max_length=12, choices=STATUSES, default="confirmed")
    channel = models.CharField(max_length=10, default="online", choices=[("online", "Online"), ("shop", "Shop counter")])
    fulfilment = models.CharField(max_length=10, choices=FULFILMENT, default="collection")
    delivery_zone = models.CharField(max_length=20, blank=True)
    delivery_address = models.CharField(max_length=255, blank=True)
    delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    collection_warehouse = models.ForeignKey(Warehouse, null=True, blank=True, on_delete=models.SET_NULL)
    payment_method = models.CharField(max_length=8, choices=PAYMENT_METHODS)
    payment_status = models.CharField(max_length=10, choices=PAYMENT_STATUSES, default="pending")
    stock_state = models.CharField(max_length=10, choices=STOCK_STATES, default="none")
    notes = models.TextField(blank=True)
    fitting_job = models.ForeignKey("workshop.JobCard", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(default=timezone.now)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.number

    @property
    def invoice_number(self):
        return self.number.replace("ORD", "INV")

    @property
    def subtotal(self):
        return sum((i.line_total for i in self.items.all()), Decimal("0"))

    @property
    def total(self):
        return self.subtotal + self.delivery_fee

    @property
    def vat(self):
        rate = Decimal(settings.VAT_RATE)
        return (self.total * rate / (100 + rate)).quantize(Decimal("0.01"))

    @property
    def flow(self):
        return self.DELIVERY_FLOW if self.fulfilment == "delivery" else self.COLLECTION_FLOW

    @property
    def next_status(self):
        if self.status in ("cancelled",) or self.status not in self.flow:
            return None
        i = self.flow.index(self.status)
        return self.flow[i + 1] if i + 1 < len(self.flow) else None

    @property
    def is_complete(self):
        return self.status in ("delivered", "collected")


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, null=True, blank=True, on_delete=models.PROTECT)
    description = models.CharField(max_length=200)
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    @property
    def line_total(self):
        return self.unit_price * self.quantity


class OrderEvent(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="events")
    status = models.CharField(max_length=40)
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["created_at", "id"]


class Quotation(models.Model):
    STATUSES = [("pending", "Awaiting price"), ("quoted", "Quoted"), ("accepted", "Accepted"), ("declined", "Declined"), ("converted", "Converted to order")]
    number = models.CharField(max_length=20, unique=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="quotations")
    vehicle = models.CharField(max_length=120, blank=True)
    request = models.TextField()
    status = models.CharField(max_length=10, choices=STATUSES, default="pending")
    amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    response = models.TextField(blank=True)
    valid_until = models.DateField(null=True, blank=True)
    order = models.ForeignKey(Order, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(default=timezone.now)
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
