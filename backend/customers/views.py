from django.db.models import Count
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import Customer, Vehicle
from .serializers import CustomerSerializer, VehicleSerializer


class CustomerViewSet(viewsets.ModelViewSet):
    serializer_class = CustomerSerializer
    search_fields = ["name", "phone", "email", "vehicles__registration"]
    filterset_fields = ["kind"]

    def get_queryset(self):
        return (
            Customer.objects.annotate(order_count=Count("orders", distinct=True), job_count=Count("jobs", distinct=True))
            .prefetch_related("vehicles", "orders__items", "jobs__services", "jobs__parts")
            .distinct()
        )

    @action(detail=True)
    def history(self, request, pk=None):
        c = self.get_object()
        rows = []
        for o in c.orders.all():
            rows.append({"date": o.created_at, "type": "Order", "ref": o.number, "summary": ", ".join(f"{i.quantity} x {i.description}" for i in o.items.all()), "amount": o.total, "status": o.get_status_display(), "paid": o.payment_status == "paid"})
        for j in c.jobs.all():
            rows.append({"date": j.created_at, "type": "Workshop", "ref": j.number, "summary": ", ".join(s.service.name for s in j.services.all()) + (f" ({j.vehicle.registration})" if j.vehicle else ""), "amount": j.total, "status": j.get_status_display(), "paid": j.payment_status == "paid"})
        for q in c.quotations.all():
            rows.append({"date": q.created_at, "type": "Quotation", "ref": q.number, "summary": q.request[:80], "amount": q.amount, "status": q.get_status_display(), "paid": False})
        rows.sort(key=lambda r: r["date"], reverse=True)
        return Response(rows)


class VehicleViewSet(viewsets.ModelViewSet):
    queryset = Vehicle.objects.select_related("customer")
    serializer_class = VehicleSerializer
    filterset_fields = ["customer"]
    search_fields = ["registration", "make", "model"]
