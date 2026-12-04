"""M-Pesa: when the Daraja callback can't reach the server, polling the payment asks Daraja directly."""
from datetime import timedelta
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from finance.models import Payment

LIVE = {"ENV": "sandbox", "CONSUMER_KEY": "k", "CONSUMER_SECRET": "s", "SHORTCODE": "174379", "PASSKEY": "p",
        "CALLBACK_URL": "https://example.com/cb/", "TRANSACTION_TYPE": "CustomerPayBillOnline"}


@override_settings(MPESA=LIVE)
class StkQueryTests(TestCase):
    def setUp(self):
        cache.clear()
        self.p = Payment.objects.create(method="mpesa", amount=100, phone="254708374149", checkout_request_id="ws_CO_1",
                                        created_at=timezone.now() - timedelta(seconds=30))

    def status(self):
        return APIClient().get(f"/api/store/payments/{self.p.id}/").data["status"]

    @mock.patch("finance.mpesa.stk_query", return_value=("paid", "The service request is processed successfully."))
    def test_paid(self, q):
        self.assertEqual(self.status(), "paid")
        q.assert_called_once_with("ws_CO_1")

    @mock.patch("finance.mpesa.stk_query", return_value=("failed", "Request cancelled by user"))
    def test_cancelled(self, q):
        self.assertEqual(self.status(), "failed")

    @mock.patch("finance.mpesa.stk_query", return_value=("pending", ""))
    def test_pending_is_rate_limited(self, q):
        self.status(); self.status()
        self.assertEqual(q.call_count, 1)
