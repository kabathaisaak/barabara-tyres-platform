"""End-to-end API tests for the main business workflows."""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from catalog.models import Product
from imports.models import PurchaseOrder
from inventory.services import available
from sales.models import Order
from workshop.models import JobCard, Technician


class Base(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", verbosity=0)

    def setUp(self):
        self.public = APIClient()
        self.staff = APIClient()
        self.staff.force_authenticate(get_user_model().objects.get(username="admin"))


class CatalogueTests(Base):
    def test_search_by_size_and_vehicle(self):
        r = self.public.get("/api/products/", {"kind": "tyre", "size": "185/60 R15"})
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data and all(p["size"] == "185/60R15" for p in r.data))
        self.assertNotIn("cost", r.data[0])

        r = self.public.get("/api/products/", {"kind": "part", "make": "Toyota", "model": "Fielder", "year": 2015, "compatible_only": 1})
        self.assertTrue(r.data)
        self.assertTrue(all(p["compatible"] in (True, "universal") for p in r.data))

    def test_grade_tyre_has_inspection(self):
        r = self.public.get("/api/products/", {"tyre_category": "grade"})
        insp = r.data[0]["inspection"]
        self.assertIn(insp["grade"], "ABC")
        self.assertTrue(float(insp["tread_depth_mm"]) > 0)

    def test_admin_requires_auth(self):
        self.assertIn(self.public.get("/api/admin/orders/").status_code, (401, 403))


class CheckoutTests(Base):
    def _checkout(self, method, qty=2, **extra):
        p = Product.objects.get(sku="TY-102")
        body = {
            "customer": {"name": "Test Buyer", "phone": "0700111222"},
            "items": [{"product": p.id, "quantity": qty}],
            "fulfilment": "collection",
            "collection_warehouse": 1,
            "payment_method": method,
            **extra,
        }
        return p, self.public.post("/api/store/checkout/", body, format="json")

    def test_mpesa_checkout_deducts_stock(self):
        p = Product.objects.get(sku="TY-102")
        before = available(p)
        _, r = self._checkout("mpesa")
        self.assertEqual(r.status_code, 201, r.data)
        order = Order.objects.get(number=r.data["order"]["number"])
        self.assertEqual(order.payment_status, "paid")  # simulated STK push
        self.assertEqual(order.stock_state, "deducted")
        self.assertEqual(available(p), before - 2)
        # tracking needs the phone number
        self.assertEqual(self.public.get("/api/store/track/", {"ref": order.number, "phone": "0700111222"}).status_code, 200)
        self.assertEqual(self.public.get("/api/store/track/", {"ref": order.number, "phone": "0799999999"}).status_code, 404)

    def test_cash_order_reserves_then_deducts_on_collection(self):
        p, r = self._checkout("cash", book_fitting=True)
        order = Order.objects.get(number=r.data["order"]["number"])
        self.assertEqual(order.stock_state, "reserved")
        self.assertIsNotNone(order.fitting_job)
        on_hand = sum(s.quantity for s in p.stock_levels.all())
        for _ in range(3):
            r = self.staff.post(f"/api/admin/orders/{order.id}/advance/")
            self.assertEqual(r.status_code, 200, r.data)
        order.refresh_from_db()
        self.assertEqual(order.status, "collected")
        self.assertEqual(order.payment_status, "paid")
        self.assertEqual(sum(s.quantity for s in p.stock_levels.all()), on_hand - 2)

    def test_cannot_oversell(self):
        p = Product.objects.get(sku="TY-102")
        _, r = self._checkout("mpesa", qty=available(p) + 1)
        self.assertEqual(r.status_code, 400)

    def test_cancel_releases_reservation(self):
        p, r = self._checkout("bank")
        before = available(p)
        order = Order.objects.get(number=r.data["order"]["number"])
        self.staff.post(f"/api/admin/orders/{order.id}/cancel/")
        self.assertEqual(available(p), before + 2)


class WorkshopTests(Base):
    def test_full_job_card_workflow(self):
        r = self.public.post(
            "/api/store/bookings/",
            {"customer": {"name": "Jane Driver", "phone": "0711000999"}, "vehicle": {"registration": "kdk 123a", "make": "Toyota", "model": "Fielder"}, "services": ["PUN"]},
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.data)
        job = JobCard.objects.get(number=r.data["number"])
        part = Product.objects.get(sku="SP-211")  # oil filter
        before = available(part)
        tech = Technician.objects.filter(is_supervisor=False).first()
        steps = [
            {"mileage": 84210},
            {"inspection_notes": "Nail in RL", "tread_readings": {"FL": 5, "FR": 5, "RL": 2.5, "RR": 5}},
            {"services": [{"code": "PUN", "quantity": 1}, {"code": "BAL", "quantity": 1}], "parts": [{"product": part.id, "quantity": 1}]},
        ]
        for data in steps:
            self.assertEqual(self.staff.post(f"/api/admin/jobs/{job.id}/advance/", data, format="json").status_code, 200)
        # customer approves online
        r = self.public.post(f"/api/store/jobs/{job.number}/decision/", {"phone": "0711000999", "approved": True}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        for data in [{"technician": tech.id}, {"work_notes": "Plugged RL"}, {"passed": True, "qc_by": "Daniel Wekesa"}, {"payment_method": "cash"}]:
            r = self.staff.post(f"/api/admin/jobs/{job.id}/advance/", data, format="json")
            self.assertEqual(r.status_code, 200, r.data)
        job.refresh_from_db()
        self.assertEqual(job.status, "closed")
        self.assertEqual(job.steps_done, 8)
        self.assertEqual(job.payment_status, "paid")
        self.assertEqual(job.total, Decimal("500") + Decimal("400") + part.price)
        self.assertEqual(available(part), before - 1)
        self.assertEqual(job.vehicle.registration, "KDK 123A")


class ImportTests(Base):
    def test_landed_cost_and_posting(self):
        po = PurchaseOrder.objects.get(number="PO-2026-013")
        calc = self.staff.get(f"/api/admin/purchase-orders/{po.id}/landed-cost/").data
        self.assertEqual(calc["cif"], calc["fob"] + calc["freight"] + calc["insurance"])
        self.assertAlmostEqual(float(calc["duty"]), float(calc["cif"]) * 0.25, places=0)
        self.assertAlmostEqual(sum(float(l["landed_total"]) for l in calc["lines"]), float(calc["landed"]), places=0)

        # customs must release before receiving
        self.assertEqual(self.staff.post(f"/api/admin/purchase-orders/{po.id}/advance/").status_code, 400)
        self.staff.patch(f"/api/admin/purchase-orders/{po.id}/", {"shipping_status": "released"}, format="json")
        self.assertEqual(self.staff.post(f"/api/admin/purchase-orders/{po.id}/advance/").status_code, 200)
        pads = Product.objects.get(sku="SP-203")
        on_hand = sum(s.quantity for s in pads.stock_levels.all())
        r = self.staff.post(f"/api/admin/purchase-orders/{po.id}/advance/", {"update_prices": True}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        pads.refresh_from_db()
        self.assertEqual(sum(s.quantity for s in pads.stock_levels.all()), on_hand + 100)
        line = next(l for l in calc["lines"] if l["sku"] == "SP-203")
        self.assertEqual(pads.price, Decimal(line["suggested_price"]))

    def test_new_po_with_lines(self):
        sup = self.staff.get("/api/admin/suppliers/").data[0]
        p = Product.objects.get(sku="TY-101")
        r = self.staff.post("/api/admin/purchase-orders/", {"supplier": sup["id"], "currency": "USD", "exchange_rate": "129.3", "lines": [{"product": p.id, "quantity": 50, "unit_price_fx": "60"}]}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(len(r.data["lines"]), 1)


class ReportTests(Base):
    def test_dashboard_and_reports(self):
        d = self.staff.get("/api/admin/dashboard/").data
        self.assertEqual(len(d["daily_sales"]), 30)
        self.assertGreater(d["month"]["gross_sales"], 0)
        r = self.staff.get("/api/admin/reports/", {"days": 30}).data
        self.assertTrue(r["by_department"])
        self.assertTrue(r["workshop"]["by_technician"])
        s = r["summary"]
        self.assertAlmostEqual(float(s["net_profit"]), float(s["gross_profit"]) - float(s["expenses"]), places=1)

    def test_customer_history(self):
        c = self.staff.get("/api/admin/customers/", {"search": "Mwangi"}).data[0]
        h = self.staff.get(f"/api/admin/customers/{c['id']}/history/").data
        self.assertTrue(h)


class ProductImageTests(Base):
    def test_upload_and_remove_image(self):
        import io

        from django.core.files.uploadedfile import SimpleUploadedFile
        from PIL import Image

        buf = io.BytesIO()
        Image.new("RGB", (40, 40), "black").save(buf, "PNG")
        p = Product.objects.get(sku="TY-101")
        r = self.staff.post(f"/api/admin/products/{p.id}/image/", {"image": SimpleUploadedFile("t.png", buf.getvalue(), "image/png")}, format="multipart")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn("/media/products/", r.data["image"])
        self.assertTrue(self.public.get(f"/api/products/{p.id}/").data["image"])
        r = self.staff.delete(f"/api/admin/products/{p.id}/image/")
        self.assertFalse(r.data["image"])
