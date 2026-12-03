import re

from django.db import models


def normalise_phone(phone: str) -> str:
    """Return a Kenyan mobile number as 2547XXXXXXXX / 2541XXXXXXXX where possible."""
    digits = re.sub(r"\D", "", phone or "")
    if digits.startswith("0") and len(digits) == 10:
        digits = "254" + digits[1:]
    elif len(digits) == 9 and digits[0] in "17":
        digits = "254" + digits
    return digits


class Customer(models.Model):
    KINDS = [("retail", "Retail"), ("fleet", "Fleet / corporate")]
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20, unique=True, help_text="Stored normalised, e.g. 254712345678")
    email = models.EmailField(blank=True)
    kind = models.CharField(max_length=8, choices=KINDS, default="retail")
    kra_pin = models.CharField(max_length=20, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        self.phone = normalise_phone(self.phone)
        super().save(*args, **kwargs)

    @classmethod
    def upsert(cls, name, phone, email=""):
        phone_n = normalise_phone(phone)
        customer, created = cls.objects.get_or_create(phone=phone_n, defaults={"name": name, "email": email or ""})
        if not created and email and not customer.email:
            customer.email = email
            customer.save(update_fields=["email"])
        return customer


class Vehicle(models.Model):
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name="vehicles")
    registration = models.CharField(max_length=16)
    make = models.CharField(max_length=40)
    model = models.CharField(max_length=60)
    year = models.PositiveIntegerField(null=True, blank=True)
    mileage = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["registration"]

    def __str__(self):
        return f"{self.registration} {self.make} {self.model}"

    def save(self, *args, **kwargs):
        self.registration = re.sub(r"\s+", " ", self.registration.upper().strip())
        super().save(*args, **kwargs)
