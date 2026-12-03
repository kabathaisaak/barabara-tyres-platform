from django.db import models


class Product(models.Model):
    """A sellable item: a tyre or a spare part. Stock lives in inventory.StockLevel."""

    KIND_TYRE, KIND_PART = "tyre", "part"
    KINDS = [(KIND_TYRE, "Tyre"), (KIND_PART, "Spare part")]

    TYRE_CATEGORIES = [
        ("new", "Brand-new"),
        ("grade", "Grade (used, inspected)"),
        ("commercial", "Commercial (truck & bus)"),
        ("motorcycle", "Motorcycle & three-wheeler"),
        ("4x4", "4x4, SUV & pickup"),
        ("special", "Special (run-flat, performance, agricultural)"),
    ]
    PART_CATEGORIES = [
        ("engine", "Engine components"),
        ("brakes", "Brake systems"),
        ("suspension", "Suspension and steering"),
        ("electrical", "Electrical components"),
        ("filters", "Filters and lubricants"),
        ("transmission", "Transmission components"),
        ("cooling", "Cooling systems"),
        ("body", "Body parts and accessories"),
        ("batteries", "Batteries"),
        ("clutch", "Clutch systems"),
        ("belts", "Belts, hoses and bearings"),
        ("lighting", "Vehicle lighting"),
        ("wheels", "Rims and alloy wheels"),
    ]
    ORIGINS = [("local", "Local"), ("imported", "Imported")]

    sku = models.CharField(max_length=32, unique=True)
    kind = models.CharField(max_length=8, choices=KINDS)
    name = models.CharField(max_length=160)
    brand = models.CharField(max_length=80)
    description = models.TextField(blank=True)
    price = models.DecimalField(max_digits=12, decimal_places=2, help_text="Selling price in KES, VAT inclusive")
    cost = models.DecimalField(max_digits=12, decimal_places=2, default=0, help_text="Average landed/purchase cost in KES, ex VAT")
    reorder_level = models.PositiveIntegerField(default=4)
    is_active = models.BooleanField(default=True)
    origin = models.CharField(max_length=10, choices=ORIGINS, default="imported")
    image = models.ImageField(upload_to="products/", blank=True, help_text="Product photo. Tyres without one show a drawing to scale.")

    # Tyre attributes
    tyre_category = models.CharField(max_length=12, choices=TYRE_CATEGORIES, blank=True)
    size = models.CharField(max_length=24, blank=True, help_text="e.g. 185/60R15, 315/80R22.5, 2.75-18")
    width = models.PositiveIntegerField(null=True, blank=True)
    profile = models.PositiveIntegerField(null=True, blank=True)
    rim = models.DecimalField(max_digits=4, decimal_places=1, null=True, blank=True)
    load_speed = models.CharField(max_length=20, blank=True)
    pattern = models.CharField(max_length=80, blank=True)
    warranty = models.CharField(max_length=120, blank=True)
    dot_code = models.CharField(max_length=4, blank=True, help_text="Manufacturing week+year, e.g. 3426")
    special_type = models.CharField(max_length=40, blank=True, help_text="Run-flat, performance, agricultural")

    # Spare part attributes
    part_category = models.CharField(max_length=16, choices=PART_CATEGORIES, blank=True)
    part_number = models.CharField(max_length=60, blank=True)
    universal_fit = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["kind", "brand", "name"]

    def __str__(self):
        return f"{self.sku} {self.display_name}"

    @property
    def display_name(self):
        if self.kind == self.KIND_TYRE:
            return f"{self.brand} {self.pattern or self.name} {self.size}".strip()
        return f"{self.name} ({self.brand})"

    @property
    def manufactured(self):
        """Human readable DOT date, e.g. 'Week 34, 2026'."""
        if len(self.dot_code) == 4 and self.dot_code.isdigit():
            return f"Week {int(self.dot_code[:2])}, 20{self.dot_code[2:]}"
        return ""

    def save(self, *args, **kwargs):
        # Derive width/profile/rim from a metric size like 205/55R16
        import re

        m = re.match(r"^(\d{3})/(\d{2})Z?R(\d{2}(?:\.\d)?)$", self.size.replace(" ", "").upper())
        if m:
            self.width, self.profile, self.rim = int(m[1]), int(m[2]), m[3]
        super().save(*args, **kwargs)


class TyreInspection(models.Model):
    """Inspection record for grade (second-hand) tyres."""

    GRADES = [("A", "Grade A (6 mm+, no repairs)"), ("B", "Grade B (4.5-6 mm, max 1 repair)"), ("C", "Grade C (3-4.5 mm)")]
    STATUSES = [("pending", "Pending"), ("passed", "Passed"), ("failed", "Failed")]

    product = models.OneToOneField(Product, on_delete=models.CASCADE, related_name="inspection")
    grade = models.CharField(max_length=1, choices=GRADES)
    tread_depth_mm = models.DecimalField(max_digits=4, decimal_places=1)
    tread_readings = models.JSONField(default=list, blank=True, help_text="Readings across the tread, mm")
    physical_condition = models.CharField(max_length=200)
    sidewall_condition = models.CharField(max_length=200)
    repair_history = models.CharField(max_length=200, blank=True, default="None known")
    country_of_origin = models.CharField(max_length=60)
    status = models.CharField(max_length=10, choices=STATUSES, default="pending")
    inspected_by = models.CharField(max_length=80, blank=True)
    inspected_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"Inspection {self.product.sku} grade {self.grade}"


class InspectionPhoto(models.Model):
    inspection = models.ForeignKey(TyreInspection, on_delete=models.CASCADE, related_name="photos")
    image = models.ImageField(upload_to="inspections/")
    caption = models.CharField(max_length=120, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)


class VehicleModel(models.Model):
    """Reference list of vehicles, used for tyre-size lookup and part compatibility."""

    make = models.CharField(max_length=40)
    model = models.CharField(max_length=60)
    year_from = models.PositiveIntegerField(default=2000)
    year_to = models.PositiveIntegerField(default=2026)
    tyre_size = models.CharField(max_length=24, blank=True, help_text="Standard tyre size")

    class Meta:
        ordering = ["make", "model"]
        unique_together = ["make", "model"]

    def __str__(self):
        return f"{self.make} {self.model}"


class Fitment(models.Model):
    """A part fits a vehicle model within a year range."""

    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="fitments")
    vehicle = models.ForeignKey(VehicleModel, on_delete=models.CASCADE, related_name="fitments")
    year_from = models.PositiveIntegerField()
    year_to = models.PositiveIntegerField()

    def __str__(self):
        return f"{self.product.sku} fits {self.vehicle} {self.year_from}-{self.year_to}"
