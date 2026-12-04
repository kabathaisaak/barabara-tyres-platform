"""Shop assistant: works without a key, keeps orders private, and runs tools in a loop."""
import json
import os
from types import SimpleNamespace as NS
from unittest import mock

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from assistant.tools import run_tool
from sales.models import Order


class AssistantTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", verbosity=0)

    def setUp(self):
        cache.clear()
        self.c = APIClient()

    @mock.patch.dict(os.environ, {"ANTHROPIC_API_KEY": "", "ANTHROPIC_AUTH_TOKEN": ""})
    def test_offline_without_key(self):
        self.assertEqual(self.c.get("/api/store/assistant/").data, {"enabled": False})
        r = self.c.post("/api/store/assistant/", {"messages": [{"role": "user", "content": "hi"}]}, format="json")
        self.assertEqual(r.status_code, 503)

    def test_tracking_needs_matching_phone(self):
        o = Order.objects.select_related("customer").first()
        ok = json.loads(run_tool("track_reference", {"reference": o.number, "phone": o.customer.phone})[0])
        self.assertEqual(ok["number"], o.number)
        wrong = json.loads(run_tool("track_reference", {"reference": o.number, "phone": "0799999999"})[0])
        self.assertFalse(wrong["found"])
        self.assertNotIn("total", wrong)

    def test_search_returns_only_in_stock_with_links(self):
        out = json.loads(run_tool("search_products", {"kind": "tyre", "size": "195/65R15", "tyre_category": None, "part_category": None, "query": None, "max_price": None, "make": None, "model": None, "year": None})[0])
        self.assertGreater(out["count"], 0)
        for p in out["products"]:
            self.assertGreater(p["in_stock"], 0)
            self.assertTrue(p["link"].startswith("/product/"))

    @mock.patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test-key"})
    @mock.patch("assistant.views.anthropic.Anthropic")
    def test_tool_loop(self, Client):
        call = NS(type="tool_use", id="tu_1", name="list_services", input={})
        first = NS(stop_reason="tool_use", content=[call])
        final = NS(stop_reason="end_turn", content=[NS(type="text", text="Wheel balancing is KES 300 per wheel.")])
        create = Client.return_value.beta.messages.create
        create.side_effect = [first, final]
        r = self.c.post("/api/store/assistant/", {"messages": [{"role": "user", "content": "My steering shakes at 100 km/h"}]}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertIn("balancing", r.data["reply"])
        sent = create.call_args_list[1].kwargs["messages"]
        self.assertEqual(sent[-1]["content"][0]["tool_use_id"], "tu_1")
        self.assertIn("services", sent[-1]["content"][0]["content"])
