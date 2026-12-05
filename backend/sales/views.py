from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, viewsets
from rest_framework.decorators import action, api_view, permission_classes, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from customers.models import Customer, normalise_phone
from finance.mpesa import is_simulated
from finance.models import Feedback, Payment
from finance.services import notify
from workshop.models import JobCard
from workshop.serializers import JobCardSerializer
from workshop.services import WorkflowError, advance as advance_job

from . import services
from .models import Order, OrderEvent, OrderItem, Quotation, next_number
from .serializers import OrderSerializer, QuotationSerializer


class PublicThrottle(AnonRateThrottle):
    rate = "60/min"


def err(msg, code=400):
    return Response({"detail": msg}, status=code)


# ---------- Public storefront endpoints ----------


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def store_config(request):
    from inventory.models import Warehouse
    from inventory.serializers import WarehouseSerializer

    return Response(
        {
            "vat_rate": settings.VAT_RATE,
            "delivery_zones": settings.DELIVERY_ZONES,
            "fitting_per_tyre": settings.FITTING_PER_TYRE,
            "bank": settings.BANK_DETAILS,
            "mpesa_paybill": settings.MPESA["SHORTCODE"],
            "mpesa_simulated": is_simulated(),
            "branches": WarehouseSerializer(Warehouse.objects.filter(is_collection_point=True, is_active=True), many=True).data,
        }
    )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([PublicThrottle])
def checkout(request):
    try:
        order, payment = services.checkout(request.data)
    except services.CheckoutError as e:
        return err(str(e))
    except KeyError as e:
        return err(f"Missing field: {e}")
    return Response({"order": OrderSerializer(order).data, "payment": {"id": payment.id, "status": payment.status, "method": payment.method, "reference": payment.reference}}, status=201)


def _check_mpesa(p):
    """If the Daraja callback hasn't arrived, ask Daraja directly (at most every 5 s per payment)."""
    from django.core.cache import cache
    from django.utils import timezone

    from finance import mpesa
    from finance.services import confirm_payment, fail_payment

    if p.method != "mpesa" or p.status != "pending" or not p.checkout_request_id or mpesa.is_simulated():
        return
    if (timezone.now() - p.created_at).total_seconds() < 8 or not cache.add(f"stkq-{p.id}", 1, 5):
        return
    try:
        state, desc = mpesa.stk_query(p.checkout_request_id)
    except Exception:  # network or Daraja hiccup: keep waiting for the callback
        return
    if state == "paid":
        confirm_payment(p, p.reference or p.checkout_request_id[-12:], desc)
    elif state == "failed":
        fail_payment(p, desc)


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def payment_status(request, pk):
    p = get_object_or_404(Payment, pk=pk)
    _check_mpesa(p)
    return Response({"id": p.id, "status": p.status, "reference": p.reference, "description": p.result_description})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def request_quote(request):
    try:
        q = services.request_quote(request.data)
    except KeyError as e:
        return err(f"Missing field: {e}")
    return Response(QuotationSerializer(q).data, status=201)


def _owned(obj, phone):
    return normalise_phone(phone) == obj.customer.phone


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
@throttle_classes([PublicThrottle])
def track(request):
    """Look up an order, job card or quotation by its number plus the customer's phone."""
    ref = (request.query_params.get("ref") or "").strip().upper()
    phone = request.query_params.get("phone", "")
    if ref.startswith("ORD") or ref.startswith("INV"):
        obj = Order.objects.filter(number=ref.replace("INV", "ORD")).first()
        if obj and _owned(obj, phone):
            return Response({"type": "order", "data": OrderSerializer(obj).data, "feedback_given": obj.feedback.exists()})
    elif ref.startswith("JC") or ref.startswith("RCT"):
        obj = JobCard.objects.filter(number=ref.replace("RCT", "JC")).first()
        if obj and _owned(obj, phone):
            return Response({"type": "job", "data": JobCardSerializer(obj).data, "feedback_given": obj.feedback.exists()})
    elif ref.startswith("QT"):
        obj = Quotation.objects.filter(number=ref).first()
        if obj and _owned(obj, phone):
            return Response({"type": "quote", "data": QuotationSerializer(obj).data})
    return err("No match. Check the number and the phone number used.", 404)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def customer_job_decision(request, number):
    """Customer approves or declines a workshop estimate (step 4 of the workflow)."""
    job = get_object_or_404(JobCard, number=number)
    if not _owned(job, request.data.get("phone", "")):
        return err("Phone number does not match", 403)
    if job.steps_done != 3 or job.status != "open":
        return err("This job card is not waiting for approval")
    advance_job(job, {"approved": bool(request.data.get("approved")), "note": "By customer online"}, user="customer")
    job.refresh_from_db()
    return Response(JobCardSerializer(job).data)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def customer_quote_decision(request, number):
    q = get_object_or_404(Quotation, number=number)
    if not _owned(q, request.data.get("phone", "")):
        return err("Phone number does not match", 403)
    if q.status != "quoted":
        return err("This quotation is not awaiting your answer")
    q.status = "accepted" if request.data.get("approved") else "declined"
    q.save(update_fields=["status"])
    return Response(QuotationSerializer(q).data)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def leave_feedback(request):
    ref = (request.data.get("ref") or "").upper()
    rating = int(request.data.get("rating") or 0)
    if not 1 <= rating <= 5:
        return err("Rating must be 1 to 5")
    order = Order.objects.filter(number=ref).first()
    job = JobCard.objects.filter(number=ref).first()
    target = order or job
    if not target or not _owned(target, request.data.get("phone", "")):
        return err("Not found", 404)
    Feedback.objects.create(order=order, job=job, rating=rating, comment=request.data.get("comment", ""))
    return Response({"ok": True}, status=201)


# ---------- Admin ----------


class OrderViewSet(viewsets.ModelViewSet):
    serializer_class = OrderSerializer
    filterset_fields = ["status", "payment_status", "payment_method", "fulfilment", "customer"]
    search_fields = ["number", "customer__name", "customer__phone"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        return Order.objects.select_related("customer", "collection_warehouse", "fitting_job").prefetch_related("items__product", "events", "payments")

    def create(self, request, *args, **kwargs):
        """Shop counter sale: same as checkout but channel=shop."""
        try:
            order, _ = services.checkout(request.data)
        except services.CheckoutError as e:
            return err(str(e))
        order.channel = "shop"
        order.save(update_fields=["channel"])
        return Response(OrderSerializer(order).data, status=201)

    @action(detail=True, methods=["post"])
    def advance(self, request, pk=None):
        try:
            order = services.advance_order(self.get_object(), user=request.user.username)
        except services.CheckoutError as e:
            return err(str(e))
        return Response(OrderSerializer(order).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        try:
            order = services.cancel_order(self.get_object(), request.data.get("reason", ""))
        except services.CheckoutError as e:
            return err(str(e))
        return Response(OrderSerializer(order).data)

    @action(detail=True, methods=["post"], url_path="confirm-payment")
    def confirm_payment(self, request, pk=None):
        """Staff confirm a bank transfer / cash / pending M-Pesa payment."""
        from finance.services import confirm_payment as confirm

        order = self.get_object()
        p = order.payments.filter(status="pending").first() or Payment.objects.create(order=order, method=order.payment_method, amount=order.total)
        confirm(p, request.data.get("reference", "") or f"{p.method.upper()}-{order.number}", f"Confirmed by {request.user.username}")
        order.refresh_from_db()
        return Response(OrderSerializer(order).data)


class QuotationViewSet(viewsets.ModelViewSet):
    serializer_class = QuotationSerializer
    queryset = Quotation.objects.select_related("customer")
    filterset_fields = ["status"]
    search_fields = ["number", "customer__name", "request"]

    @action(detail=True, methods=["post"])
    def respond(self, request, pk=None):
        q = self.get_object()
        q.amount = request.data.get("amount")
        q.response = request.data.get("response", "")
        q.valid_until = request.data.get("valid_until") or (timezone.localdate() + timezone.timedelta(days=14))
        q.status = "quoted"
        q.responded_at = timezone.now()
        q.save()
        notify(q.customer, f"Express Auto Care: quotation {q.number} is KES {float(q.amount):,.0f}. Accept it on our tracking page.", q.number)
        return Response(QuotationSerializer(q).data)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def convert(self, request, pk=None):
        """Turn an accepted quotation into a pending order for the quoted amount."""
        q = self.get_object()
        if q.status != "accepted":
            return err("Only accepted quotations can be converted")
        order = Order.objects.create(number=next_number(Order, "ORD-"), customer=q.customer, payment_method=request.data.get("payment_method", "mpesa"), channel="shop", notes=f"From quotation {q.number}")
        OrderItem.objects.create(order=order, description=q.request[:200], quantity=1, unit_price=q.amount, unit_cost=q.amount * 0.7)
        OrderEvent.objects.create(order=order, status="confirmed", note=f"Created from quotation {q.number}")
        q.status, q.order = "converted", order
        q.save(update_fields=["status", "order"])
        return Response(OrderSerializer(order).data, status=201)
