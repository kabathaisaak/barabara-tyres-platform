from django.db.models import Q
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from .models import InspectionPhoto, Product, TyreInspection, VehicleModel
from .serializers import (
    InspectionPhotoSerializer,
    ProductAdminSerializer,
    ProductSerializer,
    TyreInspectionSerializer,
    VehicleModelSerializer,
    compatibility,
)


def norm_size(s):
    return (s or "").replace(" ", "").replace("/", "").replace("R", "").replace("r", "").replace("-", "").replace(".", "")


def filter_products(qs, params):
    if params.get("kind"):
        qs = qs.filter(kind=params["kind"])
    if params.get("tyre_category"):
        qs = qs.filter(tyre_category=params["tyre_category"])
    if params.get("part_category"):
        qs = qs.filter(part_category=params["part_category"])
    if params.get("brand"):
        qs = qs.filter(brand__iexact=params["brand"])
    if params.get("origin"):
        qs = qs.filter(origin=params["origin"])
    if params.get("q"):
        q = params["q"]
        qs = qs.filter(Q(name__icontains=q) | Q(brand__icontains=q) | Q(pattern__icontains=q) | Q(part_number__icontains=q) | Q(sku__icontains=q) | Q(size__icontains=q))
    if params.get("size"):
        wanted = norm_size(params["size"])
        ids = [p.id for p in qs if norm_size(p.size) == wanted]
        qs = qs.filter(id__in=ids)
    return qs


class ProductViewSet(viewsets.ReadOnlyModelViewSet):
    """Public catalogue. Filters: kind, tyre_category, part_category, brand, size, q, origin.
    Vehicle filters (make, model, year) add a `compatible` flag; add compatible_only=1 to filter."""

    serializer_class = ProductSerializer
    permission_classes = [permissions.AllowAny]
    filter_backends = []

    def get_queryset(self):
        qs = Product.objects.filter(is_active=True).select_related("inspection").prefetch_related("inspection__photos", "fitments__vehicle")
        qs = filter_products(qs, self.request.query_params)
        v = self.vehicle()
        if v and self.request.query_params.get("compatible_only"):
            ids = [p.id for p in qs if compatibility(p, v)]
            qs = qs.filter(id__in=ids)
        return qs

    def vehicle(self):
        p = self.request.query_params
        if p.get("make") and p.get("model"):
            return {"make": p["make"], "model": p["model"], "year": p.get("year")}
        return None

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "vehicle": self.vehicle()}


class ProductAdminViewSet(viewsets.ModelViewSet):
    serializer_class = ProductAdminSerializer
    filter_backends = []

    def get_queryset(self):
        qs = Product.objects.all().select_related("inspection").prefetch_related("stock_levels", "fitments__vehicle", "inspection__photos")
        return filter_products(qs, self.request.query_params)

    @action(detail=True, methods=["post", "delete"], parser_classes=[MultiPartParser, FormParser, JSONParser])
    def image(self, request, pk=None):
        """Upload (POST multipart 'image') or remove (DELETE) the product photo."""
        product = self.get_object()
        if product.image:
            product.image.delete(save=False)
        if request.method == "POST":
            if "image" not in request.FILES:
                return Response({"detail": "Choose an image file"}, status=400)
            product.image = request.FILES["image"]
        product.save()
        return Response(self.get_serializer(product).data)

    @action(detail=True, methods=["put", "patch"])
    def inspection(self, request, pk=None):
        product = self.get_object()
        inst = getattr(product, "inspection", None)
        ser = TyreInspectionSerializer(inst, data=request.data, partial=inst is not None)
        ser.is_valid(raise_exception=True)
        extra = {"product": product}
        if request.data.get("status") == "passed" and not (inst and inst.inspected_at):
            extra["inspected_at"] = timezone.now()
        ser.save(**extra)
        return Response(ser.data)

    @action(detail=True, methods=["post"], parser_classes=[MultiPartParser, FormParser, JSONParser])
    def photos(self, request, pk=None):
        product = self.get_object()
        inst = getattr(product, "inspection", None)
        if not inst:
            return Response({"detail": "Create the inspection record first"}, status=400)
        photo = InspectionPhoto.objects.create(inspection=inst, image=request.FILES["image"], caption=request.data.get("caption", ""))
        return Response(InspectionPhotoSerializer(photo, context={"request": request}).data, status=status.HTTP_201_CREATED)


class VehicleModelViewSet(viewsets.ModelViewSet):
    queryset = VehicleModel.objects.all()
    serializer_class = VehicleModelSerializer
    filter_backends = []

    def get_permissions(self):
        return [permissions.AllowAny()] if self.action in ("list", "retrieve") else [permissions.IsAdminUser()]


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def catalogue_filters(request):
    tyres = Product.objects.filter(is_active=True, kind="tyre")
    parts = Product.objects.filter(is_active=True, kind="part")
    metric = tyres.exclude(width=None)
    return Response(
        {
            "tyre_categories": [{"value": v, "label": l, "count": tyres.filter(tyre_category=v).count()} for v, l in Product.TYRE_CATEGORIES],
            "part_categories": [{"value": v, "label": l, "count": parts.filter(part_category=v).count()} for v, l in Product.PART_CATEGORIES],
            "tyre_brands": sorted(set(tyres.values_list("brand", flat=True))),
            "part_brands": sorted(set(parts.values_list("brand", flat=True))),
            "widths": sorted(set(metric.values_list("width", flat=True))),
            "profiles": sorted(set(metric.values_list("profile", flat=True))),
            "rims": sorted({str(r).rstrip("0").rstrip(".") for r in metric.values_list("rim", flat=True)}, key=float),
            "other_sizes": sorted(set(tyres.filter(width=None).values_list("size", flat=True))),
        }
    )
