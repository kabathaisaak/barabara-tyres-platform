from rest_framework import permissions, viewsets
from rest_framework.decorators import api_view
from rest_framework.response import Response

from catalog.models import Product

from . import services
from .models import StockMovement, Warehouse
from .serializers import StockMovementSerializer, WarehouseSerializer


class WarehouseViewSet(viewsets.ModelViewSet):
    queryset = Warehouse.objects.all()
    serializer_class = WarehouseSerializer

    def get_permissions(self):
        return [permissions.AllowAny()] if self.action in ("list", "retrieve") else [permissions.IsAdminUser()]


class StockMovementViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = StockMovementSerializer
    filterset_fields = ["product", "warehouse", "kind", "reference"]

    queryset = StockMovement.objects.select_related("product", "warehouse")

    def list(self, request, *args, **kwargs):
        qs = self.filter_queryset(self.get_queryset())[:300]
        return Response(self.get_serializer(qs, many=True).data)


@api_view(["POST"])
def adjust_stock(request):
    d = request.data
    try:
        services.adjust(Product.objects.get(pk=d["product"]), Warehouse.objects.get(pk=d["warehouse"]), int(d["quantity"]), d.get("note", ""), user=request.user.username)
    except services.StockError as e:
        return Response({"detail": str(e)}, status=400)
    return Response({"ok": True})


@api_view(["POST"])
def transfer_stock(request):
    d = request.data
    try:
        services.transfer(
            Product.objects.get(pk=d["product"]),
            Warehouse.objects.get(pk=d["source"]),
            Warehouse.objects.get(pk=d["target"]),
            int(d["quantity"]),
            d.get("note", ""),
            user=request.user.username,
        )
    except services.StockError as e:
        return Response({"detail": str(e)}, status=400)
    return Response({"ok": True})
