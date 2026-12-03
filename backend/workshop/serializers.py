from rest_framework import serializers

from sales.serializers import PaymentBriefSerializer

from .models import JobCard, JobEvent, JobPart, JobService, Service, Technician


class ServiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = "__all__"


class TechnicianSerializer(serializers.ModelSerializer):
    open_jobs = serializers.SerializerMethodField()

    class Meta:
        model = Technician
        fields = "__all__"

    def get_open_jobs(self, obj):
        return obj.jobs.filter(status="open").count()


class JobServiceSerializer(serializers.ModelSerializer):
    code = serializers.CharField(source="service.code", read_only=True)
    name = serializers.CharField(source="service.name", read_only=True)
    line_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = JobService
        fields = ["id", "service", "code", "name", "quantity", "unit_price", "line_total"]


class JobPartSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="product.display_name", read_only=True)
    sku = serializers.CharField(source="product.sku", read_only=True)
    line_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = JobPart
        fields = ["id", "product", "sku", "name", "quantity", "unit_price", "line_total"]


class JobEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = JobEvent
        fields = ["step", "note", "user", "created_at"]


class JobCardSerializer(serializers.ModelSerializer):
    services = JobServiceSerializer(many=True, read_only=True)
    parts = JobPartSerializer(many=True, read_only=True)
    events = JobEventSerializer(many=True, read_only=True)
    payments = PaymentBriefSerializer(many=True, read_only=True)
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    customer_phone = serializers.CharField(source="customer.phone", read_only=True)
    vehicle_label = serializers.SerializerMethodField()
    technician_name = serializers.CharField(source="technician.name", read_only=True, default="")
    current_step = serializers.CharField(read_only=True)
    source_label = serializers.CharField(source="get_source_display", read_only=True)
    services_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    parts_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    receipt_number = serializers.CharField(read_only=True)
    steps = serializers.SerializerMethodField()

    class Meta:
        model = JobCard
        fields = "__all__"

    def get_vehicle_label(self, obj):
        v = obj.vehicle
        return f"{v.registration} · {v.make} {v.model}".strip() if v else ""

    def get_steps(self, obj):
        return JobCard.STEPS
