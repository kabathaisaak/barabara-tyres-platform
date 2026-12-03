from django.db import models
from django.utils import timezone


class Payment(models.Model):
    METHODS = [("mpesa", "M-Pesa"), ("card", "Card"), ("cash", "Cash"), ("bank", "Bank transfer")]
    STATUSES = [("pending", "Pending"), ("paid", "Paid"), ("failed", "Failed")]
    order = models.ForeignKey("sales.Order", null=True, blank=True, on_delete=models.CASCADE, related_name="payments")
    job = models.ForeignKey("workshop.JobCard", null=True, blank=True, on_delete=models.CASCADE, related_name="payments")
    method = models.CharField(max_length=8, choices=METHODS)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=8, choices=STATUSES, default="pending")
    reference = models.CharField(max_length=40, blank=True, help_text="M-Pesa receipt, card auth or bank reference")
    phone = models.CharField(max_length=20, blank=True)
    checkout_request_id = models.CharField(max_length=80, blank=True, db_index=True)
    result_description = models.CharField(max_length=255, blank=True)
    raw = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    @property
    def source_ref(self):
        return self.order.number if self.order_id else (self.job.number if self.job_id else "")


class Expense(models.Model):
    CATEGORIES = [
        ("rent", "Rent"),
        ("salaries", "Salaries & wages"),
        ("utilities", "Electricity & water"),
        ("internet", "Internet & phone"),
        ("fuel", "Fuel & delivery"),
        ("consumables", "Workshop consumables"),
        ("marketing", "Marketing"),
        ("bank_charges", "Bank & M-Pesa charges"),
        ("licences", "Licences & permits"),
        ("disposal", "Tyre disposal"),
        ("other", "Other"),
    ]
    date = models.DateField(default=timezone.localdate)
    category = models.CharField(max_length=14, choices=CATEGORIES)
    description = models.CharField(max_length=200)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    method = models.CharField(max_length=8, choices=Payment.METHODS, default="bank")
    reference = models.CharField(max_length=40, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]


class Feedback(models.Model):
    order = models.ForeignKey("sales.Order", null=True, blank=True, on_delete=models.CASCADE, related_name="feedback")
    job = models.ForeignKey("workshop.JobCard", null=True, blank=True, on_delete=models.CASCADE, related_name="feedback")
    rating = models.PositiveSmallIntegerField()
    comment = models.TextField(blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at"]


class Notification(models.Model):
    """Outbound customer notifications (SMS/email). Logged here; wire to an SMS gateway in production."""

    CHANNELS = [("sms", "SMS"), ("email", "Email")]
    channel = models.CharField(max_length=5, choices=CHANNELS, default="sms")
    to = models.CharField(max_length=120)
    message = models.TextField()
    reference = models.CharField(max_length=40, blank=True)
    sent = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at"]
