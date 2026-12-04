"""Add the photographed demo tyres and parts to an existing database without a reset.

For each tyre in seed_demo.TYRES and part in seed_demo.PARTS that has a photo: attach the
photo to the matching product (tyres: same brand, pattern and size; parts: same part number)
if it has none, or create the product with its placeholder price and stock if it is missing.
Safe to run more than once.
"""
import re
from pathlib import Path

from django.core.files import File
from django.core.management.base import BaseCommand
from django.db import transaction

from catalog.models import Product
from inventory.models import StockLevel, Warehouse

from .seed_demo import PARTS, TYRES

IMAGES = Path(__file__).resolve().parents[2] / "seed_images"


class Command(BaseCommand):
    help = "Attach seed photos to tyres and parts, adding photographed ones that are missing (no reset)."

    @transaction.atomic
    def handle(self, *args, **opts):
        whs = list(Warehouse.objects.order_by("id"))
        nxt = self.next_sku("TY")
        for cat, brand, pattern, size, ls, price, cost, st, x in TYRES:
            photo = x.get("photo")
            if not photo:
                continue
            p = Product.objects.filter(kind="tyre", brand__iexact=brand, pattern__iexact=pattern, size__iexact=size).first()
            if p is None:
                p = Product.objects.create(
                    sku=f"TY-{nxt}", kind="tyre", name=f"{brand} {pattern}", brand=brand, pattern=pattern, size=size, load_speed=ls,
                    tyre_category=cat, price=price, cost=cost, reorder_level=4, origin="imported", dot_code="3826",
                    warranty="Manufacturer warranty against defects, 5 years from DOT date",
                )
                nxt += 1
                for w, q in zip(whs, st):
                    StockLevel.objects.create(product=p, warehouse=w, quantity=q)
                self.stdout.write(f"added {p.sku} {p.name} {size}")
            if not p.image:
                self.attach(p, photo)
        nxt = self.next_sku("SP")
        for row in PARTS:
            if len(row) < 10:
                continue
            cat, name, brand, origin, pn, price, cost, st, fits, photo = row[:10]
            p = Product.objects.filter(kind="part", part_number__iexact=pn).first()
            if p is None:
                if fits != "*":
                    self.stdout.write(f"skipped {pn}: add it in Admin, it needs vehicle fitments")
                    continue
                p = Product.objects.create(sku=f"SP-{nxt}", kind="part", name=name, brand=brand, origin=origin, part_number=pn,
                                           part_category=cat, price=price, cost=cost, universal_fit=True, reorder_level=5)
                nxt += 1
                for w, q in zip(whs, st):
                    StockLevel.objects.create(product=p, warehouse=w, quantity=q)
                self.stdout.write(f"added {p.sku} {p.name}")
            if not p.image:
                self.attach(p, photo)

    def next_sku(self, prefix):
        skus = Product.objects.filter(sku__startswith=f"{prefix}-").values_list("sku", flat=True)
        nums = [int(m.group(1)) for s in skus if (m := re.match(rf"{prefix}-(\d+)$", s))]
        return max(nums, default=100 if prefix == "TY" else 200) + 1

    def attach(self, p, photo):
        with open(IMAGES / photo, "rb") as fh:
            p.image.save(photo, File(fh), save=True)
        self.stdout.write(f"photo  {p.sku} {p.name}")
