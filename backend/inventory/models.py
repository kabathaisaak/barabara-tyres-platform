from django.db import models

from catalog.models import Product


class Warehouse(models.Model):
    code = models.CharField(max_length=8, unique=True)
    name = models.CharField(max_length=80)
    location = models.CharField(max_length=160, blank=True)
    is_collection_point = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.name


class StockLevel(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="stock_levels")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name="stock_levels")
    quantity = models.IntegerField(default=0)
    reserved = models.IntegerField(default=0)

    class Meta:
        unique_together = ["product", "warehouse"]

    @property
    def available(self):
        return self.quantity - self.reserved


class StockMovement(models.Model):
    KINDS = [
        ("receipt", "Goods receipt"),
        ("import", "Import receipt"),
        ("sale", "Sale"),
        ("reserve", "Reserved"),
        ("release", "Reservation released"),
        ("workshop", "Used in workshop"),
        ("adjust", "Adjustment"),
        ("transfer_out", "Transfer out"),
        ("transfer_in", "Transfer in"),
        ("return", "Customer return"),
    ]
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="movements")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name="movements")
    kind = models.CharField(max_length=14, choices=KINDS)
    quantity = models.IntegerField(help_text="Signed change in on-hand (or reserved, for reserve/release)")
    reference = models.CharField(max_length=40, blank=True)
    note = models.CharField(max_length=200, blank=True)
    user = models.CharField(max_length=80, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
