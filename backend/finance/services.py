from django.db import transaction
from django.utils import timezone

from . import mpesa
from .models import Notification, Payment


def notify(customer, message, reference=""):
    """Queue an SMS notification (logged; connect an SMS gateway to actually send)."""
    Notification.objects.create(to=customer.phone, message=message, reference=reference)


def start_payment(*, method, amount, order=None, job=None, phone="", card_reference=""):
    """Create a Payment. M-Pesa sends an STK push; card is captured via gateway reference;
    cash and bank stay pending until staff confirm."""
    p = Payment.objects.create(order=order, job=job, method=method, amount=amount, phone=phone)
    if method == "mpesa":
        res = mpesa.stk_push(phone, int(amount), (order or job).number, "Express Auto")
        p.checkout_request_id = res["checkout_request_id"]
        p.save(update_fields=["checkout_request_id"])
        if res.get("simulated"):
            confirm_payment(p, res["receipt"], "Simulated M-Pesa payment")
    elif method == "card" and card_reference:
        confirm_payment(p, card_reference, "Card authorised")
    return p


@transaction.atomic
def confirm_payment(payment, reference="", description=""):
    if payment.status == "paid":
        return payment
    payment.status = "paid"
    payment.reference = reference or payment.reference
    payment.result_description = description
    payment.paid_at = timezone.now()
    payment.save()
    if payment.order_id:
        from sales.services import mark_order_paid

        mark_order_paid(payment.order)
    if payment.job_id:
        job = payment.job
        job.payment_status = "paid"
        job.payment_method = payment.method
        job.save(update_fields=["payment_status", "payment_method"])
    return payment


def fail_payment(payment, description):
    payment.status = "failed"
    payment.result_description = description
    payment.save(update_fields=["status", "result_description"])
    if payment.order_id and payment.order.payment_status == "pending":
        payment.order.payment_status = "failed"
        payment.order.save(update_fields=["payment_status"])
