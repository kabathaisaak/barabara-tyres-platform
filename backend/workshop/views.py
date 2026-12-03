from rest_framework import permissions, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response

from . import services
from .models import JobCard, Service, Technician
from .serializers import JobCardSerializer, ServiceSerializer, TechnicianSerializer


class ServiceViewSet(viewsets.ModelViewSet):
    queryset = Service.objects.all()
    serializer_class = ServiceSerializer
    filter_backends = []

    def get_permissions(self):
        return [permissions.AllowAny()] if self.action in ("list", "retrieve") else [permissions.IsAdminUser()]


class TechnicianViewSet(viewsets.ModelViewSet):
    queryset = Technician.objects.all()
    serializer_class = TechnicianSerializer


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def book_service(request):
    """Public service booking or roadside call (roadside_location set)."""
    try:
        source = "roadside" if request.data.get("roadside_location") else "online"
        job = services.create_job(request.data, source=source)
    except KeyError as e:
        return Response({"detail": f"Missing field: {e}"}, status=400)
    return Response(JobCardSerializer(job).data, status=201)


class JobCardViewSet(viewsets.ModelViewSet):
    serializer_class = JobCardSerializer
    filterset_fields = ["status", "steps_done", "technician", "source", "customer"]
    search_fields = ["number", "customer__name", "customer__phone", "vehicle__registration"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        return JobCard.objects.select_related("customer", "vehicle", "technician").prefetch_related("services__service", "parts__product", "events", "payments")

    def create(self, request, *args, **kwargs):
        """Walk-in check-in at the workshop."""
        job = services.create_job(request.data, source=request.data.get("source", "walk_in"))
        return Response(JobCardSerializer(job).data, status=201)

    @action(detail=True, methods=["post"])
    def advance(self, request, pk=None):
        try:
            job = services.advance(self.get_object(), request.data, user=request.user.username)
        except (services.WorkflowError, services.stock.StockError) as e:
            return Response({"detail": str(e)}, status=400)
        return Response(JobCardSerializer(self.get_queryset().get(pk=job.pk)).data)
