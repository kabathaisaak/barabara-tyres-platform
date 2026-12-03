from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from . import services
from .models import ImportDocument, PurchaseOrder, Supplier
from .serializers import ImportDocumentSerializer, PurchaseOrderSerializer, SupplierSerializer


class SupplierViewSet(viewsets.ModelViewSet):
    queryset = Supplier.objects.all()
    serializer_class = SupplierSerializer
    search_fields = ["name", "country", "supplies"]


class PurchaseOrderViewSet(viewsets.ModelViewSet):
    serializer_class = PurchaseOrderSerializer
    filterset_fields = ["stage", "supplier", "shipping_status"]
    search_fields = ["number", "supplier__name", "container_number"]

    def get_queryset(self):
        return PurchaseOrder.objects.select_related("supplier", "warehouse").prefetch_related("lines__product", "documents")

    @action(detail=True, url_path="landed-cost")
    def landed_cost(self, request, pk=None):
        return Response(services.landed_cost(self.get_object()))

    @action(detail=True, methods=["post"])
    def advance(self, request, pk=None):
        try:
            po = services.advance(self.get_object(), request.data, user=request.user.username)
        except services.ImportError_ as e:
            return Response({"detail": str(e)}, status=400)
        return Response(PurchaseOrderSerializer(self.get_queryset().get(pk=po.pk)).data)

    @action(detail=True, methods=["post"], parser_classes=[MultiPartParser, FormParser, JSONParser], url_path="documents")
    def documents(self, request, pk=None):
        po = self.get_object()
        doc, _ = ImportDocument.objects.get_or_create(po=po, kind=request.data["kind"])
        if "received" in request.data:
            doc.received = str(request.data["received"]).lower() in ("1", "true", "yes")
        if "reference" in request.data:
            doc.reference = request.data["reference"]
        if request.FILES.get("file"):
            doc.file = request.FILES["file"]
            doc.received = True
        doc.save()
        return Response(ImportDocumentSerializer(doc).data)
