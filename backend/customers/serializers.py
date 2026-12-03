from rest_framework import serializers

from .models import Customer, Vehicle


class VehicleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vehicle
        fields = "__all__"


class CustomerSerializer(serializers.ModelSerializer):
    vehicles = VehicleSerializer(many=True, read_only=True)
    order_count = serializers.IntegerField(read_only=True, default=0)
    job_count = serializers.IntegerField(read_only=True, default=0)
    total_spend = serializers.SerializerMethodField()
    last_visit = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = "__all__"

    def get_total_spend(self, obj):
        orders = sum(o.total for o in obj.orders.all() if o.payment_status == "paid")
        jobs = sum(j.total for j in obj.jobs.all() if j.payment_status == "paid")
        return orders + jobs

    def get_last_visit(self, obj):
        dates = [o.created_at for o in obj.orders.all()] + [j.created_at for j in obj.jobs.all()]
        return max(dates) if dates else None
