from django.views.decorators.csrf import csrf_exempt
from rest_framework import permissions, viewsets
from rest_framework.decorators import action, api_view, authentication_classes, permission_classes
from rest_framework.response import Response

from . import mpesa, reports
from .models import Expense, Feedback, Notification, Payment
from .serializers import ExpenseSerializer, FeedbackSerializer, NotificationSerializer, PaymentSerializer
from .services import confirm_payment, fail_payment


class PaymentViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = PaymentSerializer
    filterset_fields = ["method", "status"]
    search_fields = ["reference", "order__number", "job__number", "phone"]

    def get_queryset(self):
        return Payment.objects.select_related("order__customer", "job__customer")

    @action(detail=True, methods=["post"])
    def confirm(self, request, pk=None):
        p = confirm_payment(self.get_object(), request.data.get("reference", ""), f"Confirmed by {request.user.username}")
        return Response(PaymentSerializer(p).data)


class ExpenseViewSet(viewsets.ModelViewSet):
    queryset = Expense.objects.all()
    serializer_class = ExpenseSerializer
    filterset_fields = ["category", "method"]
    search_fields = ["description", "reference"]


class FeedbackViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Feedback.objects.select_related("order", "job")
    serializer_class = FeedbackSerializer


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Notification.objects.all()[:200]
    serializer_class = NotificationSerializer
    filter_backends = []


@csrf_exempt
@api_view(["POST"])
@authentication_classes([])
@permission_classes([permissions.AllowAny])
def mpesa_callback(request):
    """Daraja STK callback. Restrict this URL to Safaricom IPs at the proxy in production."""
    checkout_id, ok, receipt, desc = mpesa.parse_callback(request.data)
    p = Payment.objects.filter(checkout_request_id=checkout_id).first()
    if p:
        p.raw = request.data
        p.save(update_fields=["raw"])
        if ok:
            confirm_payment(p, receipt, desc)
        else:
            fail_payment(p, desc)
    return Response({"ResultCode": 0, "ResultDesc": "Accepted"})


@api_view(["GET"])
def dashboard(request):
    return Response(reports.dashboard())


@api_view(["GET"])
def report(request):
    days = int(request.query_params.get("days", 30))
    return Response(reports.full_report(days))
