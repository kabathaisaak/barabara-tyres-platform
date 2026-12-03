from decimal import Decimal

from django.db import models
from django.utils import timezone

from catalog.models import Product
from customers.models import Customer, Vehicle


class Service(models.Model):
    code = models.CharField(max_length=8, unique=True)
    name = models.CharField(max_length=80)
    description = models.CharField(max_length=255, blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2, help_text="KES, VAT inclusive")
    unit = models.CharField(max_length=20, default="job", help_text="per tyre, per wheel, job")
    records = models.CharField(max_length=120, blank=True, help_text="What the system records for this service")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.name


class Technician(models.Model):
    name = models.CharField(max_length=80)
    phone = models.CharField(max_length=20, blank=True)
    is_supervisor = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.name


class JobCard(models.Model):
    STEPS = [
        "Customer check-in",
        "Vehicle inspection",
        "Job card created",
        "Customer approval",
        "Technician assigned",
        "Service execution",
        "Quality inspection",
        "Payment and release",
    ]
    SOURCES = [("walk_in", "Walk-in"), ("online", "Online booking"), ("roadside", "Roadside assistance"), ("order", "Fitting for online order")]
    STATUSES = [("open", "Open"), ("rejected", "Rejected by customer"), ("closed", "Closed")]

    number = models.CharField(max_length=20, unique=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="jobs")
    vehicle = models.ForeignKey(Vehicle, null=True, blank=True, on_delete=models.SET_NULL, related_name="jobs")
    source = models.CharField(max_length=10, choices=SOURCES, default="walk_in")
    scheduled_for = models.DateTimeField(null=True, blank=True)
    roadside_location = models.CharField(max_length=255, blank=True)
    customer_notes = models.TextField(blank=True)
    # steps_done: 0 = booked, waiting for check-in; 8 = released
    steps_done = models.PositiveSmallIntegerField(default=0)
    status = models.CharField(max_length=10, choices=STATUSES, default="open")
    mileage = models.PositiveIntegerField(null=True, blank=True)
    inspection_notes = models.TextField(blank=True)
    tread_readings = models.JSONField(default=dict, blank=True, help_text="mm per position, e.g. {'FL': 4.2}")
    technician = models.ForeignKey(Technician, null=True, blank=True, on_delete=models.SET_NULL, related_name="jobs")
    work_notes = models.TextField(blank=True)
    alignment_results = models.CharField(max_length=255, blank=True)
    rotation_pattern = models.CharField(max_length=120, blank=True)
    labour_extra = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    qc_by = models.CharField(max_length=80, blank=True)
    qc_notes = models.CharField(max_length=255, blank=True)
    payment_method = models.CharField(max_length=8, blank=True)
    payment_status = models.CharField(max_length=10, default="pending")
    parts_deducted = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=timezone.now)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.number

    @property
    def current_step(self):
        return None if self.steps_done >= 8 or self.status != "open" else self.STEPS[self.steps_done]

    @property
    def services_total(self):
        return sum((s.line_total for s in self.services.all()), Decimal("0"))

    @property
    def parts_total(self):
        return sum((p.line_total for p in self.parts.all()), Decimal("0"))

    @property
    def total(self):
        return self.services_total + self.parts_total + self.labour_extra

    @property
    def receipt_number(self):
        return self.number.replace("JC", "RCT")


class JobService(models.Model):
    job = models.ForeignKey(JobCard, on_delete=models.CASCADE, related_name="services")
    service = models.ForeignKey(Service, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField(default=1)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)

    @property
    def line_total(self):
        return self.unit_price * self.quantity


class JobPart(models.Model):
    job = models.ForeignKey(JobCard, on_delete=models.CASCADE, related_name="parts")
    product = models.ForeignKey(Product, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField(default=1)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    unit_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    @property
    def line_total(self):
        return self.unit_price * self.quantity


class JobEvent(models.Model):
    job = models.ForeignKey(JobCard, on_delete=models.CASCADE, related_name="events")
    step = models.CharField(max_length=40)
    note = models.CharField(max_length=255, blank=True)
    user = models.CharField(max_length=80, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["created_at", "id"]
