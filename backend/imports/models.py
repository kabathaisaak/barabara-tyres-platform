from django.conf import settings
from django.db import models
from django.utils import timezone

from catalog.models import Product
from inventory.models import Warehouse


class Supplier(models.Model):
    name = models.CharField(max_length=120)
    country = models.CharField(max_length=60)
    currency = models.CharField(max_length=3, default="USD")
    contact_person = models.CharField(max_length=80, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    supplies = models.CharField(max_length=120, blank=True)
    lead_time_days = models.PositiveIntegerField(default=30)
    is_manufacturer = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


def _default(name):
    return lambda: getattr(settings, name)


class PurchaseOrder(models.Model):
    STAGES = [
        (1, "Purchase order"),
        (2, "Import documentation"),
        (3, "Shipping & customs"),
        (4, "Goods received"),
        (5, "In warehouse"),
    ]
    SHIPPING_STATUSES = [
        ("awaiting", "Awaiting dispatch"),
        ("at_sea", "At sea / in transit"),
        ("arrived", "Arrived at port"),
        ("customs", "Customs clearance"),
        ("released", "Released by customs"),
        ("delivered", "Delivered to warehouse"),
    ]
    number = models.CharField(max_length=20, unique=True)
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name="purchase_orders")
    currency = models.CharField(max_length=3)
    exchange_rate = models.DecimalField(max_digits=12, decimal_places=4, help_text="KES per 1 unit of currency")
    stage = models.PositiveSmallIntegerField(choices=STAGES, default=1)
    shipping_mode = models.CharField(max_length=8, default="sea", choices=[("sea", "Sea"), ("air", "Air"), ("road", "Road")])
    vessel = models.CharField(max_length=80, blank=True)
    container_number = models.CharField(max_length=40, blank=True)
    port = models.CharField(max_length=40, default="Mombasa")
    eta = models.DateField(null=True, blank=True)
    shipping_status = models.CharField(max_length=10, choices=SHIPPING_STATUSES, default="awaiting")
    customs_entry = models.CharField(max_length=40, blank=True)
    freight_kes = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    insurance_kes = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    port_charges_kes = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    clearing_kes = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    transport_kes = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    duty_rate = models.DecimalField(max_digits=5, decimal_places=2, default=25)
    idf_rate = models.DecimalField(max_digits=5, decimal_places=2, default=3.5)
    rdl_rate = models.DecimalField(max_digits=5, decimal_places=2, default=2.5)
    vat_rate = models.DecimalField(max_digits=5, decimal_places=2, default=16)
    markup_pct = models.DecimalField(max_digits=6, decimal_places=2, default=35)
    warehouse = models.ForeignKey(Warehouse, null=True, blank=True, on_delete=models.SET_NULL)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    posted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.number


class PurchaseOrderLine(models.Model):
    po = models.ForeignKey(PurchaseOrder, on_delete=models.CASCADE, related_name="lines")
    product = models.ForeignKey(Product, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField()
    unit_price_fx = models.DecimalField(max_digits=12, decimal_places=2, help_text="Unit price in PO currency (FOB)")
    received_qty = models.PositiveIntegerField(null=True, blank=True)
    damaged_qty = models.PositiveIntegerField(default=0)
    quality_notes = models.CharField(max_length=200, blank=True)


class ImportDocument(models.Model):
    KINDS = [
        ("commercial_invoice", "Commercial invoice"),
        ("packing_list", "Packing list"),
        ("bill_of_lading", "Bill of lading / airway bill"),
        ("idf", "Import Declaration Form (IDF)"),
        ("coc", "Certificate of Conformity (PVoC)"),
        ("customs_entry", "Customs entry / release order"),
    ]
    REQUIRED = ["commercial_invoice", "packing_list", "bill_of_lading"]
    po = models.ForeignKey(PurchaseOrder, on_delete=models.CASCADE, related_name="documents")
    kind = models.CharField(max_length=20, choices=KINDS)
    reference = models.CharField(max_length=60, blank=True)
    file = models.FileField(upload_to="import-docs/", blank=True)
    received = models.BooleanField(default=False)
    uploaded_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ["po", "kind"]
