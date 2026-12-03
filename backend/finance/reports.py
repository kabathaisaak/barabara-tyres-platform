"""Management reporting: sales, profit, stock, workshop and financial figures."""
from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db.models import Avg, Sum
from django.utils import timezone

from catalog.models import Product
from imports.models import PurchaseOrder
from inventory.models import StockLevel, Warehouse
from sales.models import Order, Quotation
from workshop.models import JobCard

from .models import Expense, Feedback, Payment

D = Decimal
VAT = D(settings.VAT_RATE)


def net(x):
    return x * 100 / (100 + VAT)


def sales_lines(since, until=None):
    """Yield revenue lines {date, dept, product, name, gross, cost} for orders and closed jobs."""
    until = until or timezone.now()
    tyre_labels = dict(Product.TYRE_CATEGORIES)
    orders = Order.objects.exclude(status="cancelled").filter(created_at__gte=since, created_at__lte=until).prefetch_related("items__product")
    for o in orders:
        for i in o.items.all():
            p = i.product
            dept = ("Tyres: " + tyre_labels.get(p.tyre_category, "Other")) if p and p.kind == "tyre" else "Spare parts"
            yield {"date": o.created_at, "dept": dept, "product": p.id if p else None, "name": i.description, "gross": i.line_total, "cost": i.unit_cost * i.quantity, "channel": o.channel}
        if o.delivery_fee:
            yield {"date": o.created_at, "dept": "Delivery fees", "product": None, "name": "Delivery", "gross": o.delivery_fee, "cost": D(0), "channel": o.channel}
    jobs = JobCard.objects.filter(status="closed", closed_at__gte=since, closed_at__lte=until).prefetch_related("services__service", "parts__product")
    for j in jobs:
        for s in j.services.all():
            yield {"date": j.closed_at, "dept": "Workshop services", "product": None, "name": s.service.name, "gross": s.line_total, "cost": D(0), "channel": "workshop"}
        for p in j.parts.all():
            dept = "Workshop parts & tyres"
            yield {"date": j.closed_at, "dept": dept, "product": p.product_id, "name": p.product.display_name, "gross": p.line_total, "cost": p.unit_cost * p.quantity, "channel": "workshop"}
        if j.labour_extra:
            yield {"date": j.closed_at, "dept": "Workshop services", "product": None, "name": "Extra labour", "gross": j.labour_extra, "cost": D(0), "channel": "workshop"}


def pnl(since, until=None):
    lines = list(sales_lines(since, until))
    gross = sum((l["gross"] for l in lines), D(0))
    cogs = sum((l["cost"] for l in lines), D(0))
    net_sales = net(gross)
    exp = Expense.objects.filter(date__gte=since.date(), date__lte=(until or timezone.now()).date()).aggregate(s=Sum("amount"))["s"] or D(0)
    gp = net_sales - cogs
    return lines, {
        "gross_sales": round(gross, 2),
        "vat_output": round(gross - net_sales, 2),
        "net_sales": round(net_sales, 2),
        "cogs": round(cogs, 2),
        "gross_profit": round(gp, 2),
        "gross_margin_pct": round(gp / net_sales * 100, 1) if net_sales else 0,
        "expenses": round(exp, 2),
        "net_profit": round(gp - exp, 2),
    }


def stock_summary():
    rows = []
    for w in Warehouse.objects.all():
        levels = StockLevel.objects.filter(warehouse=w).select_related("product")
        rows.append(
            {
                "warehouse": w.name,
                "units": sum(l.quantity for l in levels),
                "value_cost": round(sum(l.quantity * l.product.cost for l in levels), 2),
                "value_retail": round(sum(l.quantity * l.product.price for l in levels), 2),
            }
        )
    low = []
    for p in Product.objects.filter(is_active=True).prefetch_related("stock_levels"):
        avail = sum(s.quantity - s.reserved for s in p.stock_levels.all())
        if avail <= p.reorder_level:
            low.append({"id": p.id, "sku": p.sku, "name": p.display_name, "available": avail, "reorder_level": p.reorder_level})
    low.sort(key=lambda r: r["available"])
    return rows, low


def dashboard():
    now = timezone.now()
    month_start = timezone.localtime(now).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    _, month = pnl(month_start)
    since30 = timezone.localtime(now).replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=29)
    daily = defaultdict(D)
    for l in sales_lines(since30):
        daily[timezone.localtime(l["date"]).date().isoformat()] += l["gross"]
    days = [(since30 + timedelta(days=i)).date().isoformat() for i in range(30)]
    _, low = stock_summary()
    open_jobs = JobCard.objects.filter(status="open")
    return {
        "month": month,
        "today_sales": round(daily.get(timezone.localdate().isoformat(), D(0)), 2),
        "daily_sales": [{"date": d, "gross": round(daily.get(d, D(0)), 2)} for d in days],
        "orders_by_status": {k: Order.objects.filter(status=k).count() for k, _ in Order.STATUSES},
        "jobs_by_step": [{"step": s, "count": open_jobs.filter(steps_done=i).count()} for i, s in enumerate(JobCard.STEPS)],
        "open_jobs": open_jobs.count(),
        "awaiting_approval": list(open_jobs.filter(steps_done=3).values("id", "number", "customer__name")),
        "pending_payments": list(Order.objects.filter(payment_status="pending").exclude(status="cancelled").values("id", "number", "customer__name", "payment_method")[:10]),
        "pending_quotes": Quotation.objects.filter(status="pending").count(),
        "low_stock": low[:10],
        "low_stock_count": len(low),
        "imports_in_transit": list(PurchaseOrder.objects.filter(stage__in=[2, 3, 4]).values("id", "number", "supplier__name", "shipping_status", "eta")),
    }


def full_report(days=30):
    since = timezone.now() - timedelta(days=days)
    lines, summary = pnl(since)
    by_dept = defaultdict(lambda: {"gross": D(0), "cost": D(0)})
    by_product = defaultdict(lambda: {"name": "", "gross": D(0), "cost": D(0)})
    by_channel = defaultdict(D)
    for l in lines:
        by_dept[l["dept"]]["gross"] += l["gross"]
        by_dept[l["dept"]]["cost"] += l["cost"]
        by_channel[l["channel"]] += l["gross"]
        if l["product"]:
            bp = by_product[l["product"]]
            bp["name"] = l["name"]
            bp["gross"] += l["gross"]
            bp["cost"] += l["cost"]
    depts = sorted(
        [{"dept": k, "gross": round(v["gross"], 2), "profit": round(net(v["gross"]) - v["cost"], 2)} for k, v in by_dept.items()],
        key=lambda r: -r["gross"],
    )
    top = sorted(
        [{"product": k, "name": v["name"], "gross": round(v["gross"], 2), "profit": round(net(v["gross"]) - v["cost"], 2)} for k, v in by_product.items()],
        key=lambda r: -r["gross"],
    )[:10]
    jobs = JobCard.objects.filter(status="closed", closed_at__gte=since).select_related("technician").prefetch_related("services__service", "parts")
    techs = defaultdict(lambda: {"jobs": 0, "revenue": D(0)})
    services = defaultdict(int)
    hours = []
    for j in jobs:
        t = techs[j.technician.name if j.technician else "Unassigned"]
        t["jobs"] += 1
        t["revenue"] += j.total
        for s in j.services.all():
            services[s.service.name] += s.quantity
        if j.closed_at and j.created_at:
            hours.append((j.closed_at - j.created_at).total_seconds() / 3600)
    payments = Payment.objects.filter(status="paid", paid_at__gte=since)
    pay_mix = [{"method": label, "amount": payments.filter(method=m).aggregate(s=Sum("amount"))["s"] or 0, "count": payments.filter(method=m).count()} for m, label in Payment.METHODS]
    expenses = Expense.objects.filter(date__gte=since.date())
    exp_rows = [{"category": label, "amount": expenses.filter(category=c).aggregate(s=Sum("amount"))["s"] or 0} for c, label in Expense.CATEGORIES]
    exp_rows = sorted([r for r in exp_rows if r["amount"]], key=lambda r: -r["amount"])
    stock_rows, low = stock_summary()
    fb = Feedback.objects.filter(created_at__gte=since)
    return {
        "days": days,
        "summary": summary,
        "by_department": depts,
        "by_channel": [{"channel": k, "gross": round(v, 2)} for k, v in by_channel.items()],
        "top_products": top,
        "workshop": {
            "jobs_closed": jobs.count(),
            "rejected": JobCard.objects.filter(status="rejected", created_at__gte=since).count(),
            "avg_ticket": round(sum((j.total for j in jobs), D(0)) / jobs.count(), 2) if jobs.count() else 0,
            "avg_turnaround_hours": round(sum(hours) / len(hours), 1) if hours else 0,
            "by_technician": sorted([{"technician": k, "jobs": v["jobs"], "revenue": round(v["revenue"], 2)} for k, v in techs.items()], key=lambda r: -r["revenue"]),
            "services": sorted([{"service": k, "count": v} for k, v in services.items()], key=lambda r: -r["count"]),
        },
        "payments": pay_mix,
        "expenses": exp_rows,
        "stock": stock_rows,
        "low_stock": low,
        "feedback": {
            "count": fb.count(),
            "average": round(fb.aggregate(a=Avg("rating"))["a"] or 0, 2),
            "latest": [{"rating": f.rating, "comment": f.comment, "ref": f.order.number if f.order_id else f.job.number, "date": f.created_at} for f in fb.select_related("order", "job")[:6]],
        },
    }
