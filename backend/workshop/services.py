from datetime import datetime
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from catalog.models import Product
from customers.models import Customer, Vehicle
from finance.services import confirm_payment, notify, start_payment
from inventory import services as stock
from sales.models import next_number

from .models import JobCard, JobEvent, JobPart, JobService, Service, Technician


class WorkflowError(Exception):
    pass


def _vehicle(customer, reg, make="", model="", year=None, mileage=None):
    if not reg:
        return None
    reg_n = " ".join(reg.upper().split())
    v = customer.vehicles.filter(registration=reg_n).first()
    if not v:
        v = Vehicle.objects.create(customer=customer, registration=reg_n, make=make or "", model=model or "", year=year or None)
    if mileage:
        v.mileage = mileage
        v.save(update_fields=["mileage"])
    return v


def _parse_dt(value):
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return dt if timezone.is_aware(dt) else timezone.make_aware(dt)
    except ValueError:
        return None


@transaction.atomic
def create_job(data, source="walk_in"):
    """Create a job card from a booking, roadside call or walk-in check-in."""
    c = data["customer"]
    customer = Customer.upsert(c["name"], c["phone"], c.get("email", ""))
    v = data.get("vehicle", {})
    vehicle = _vehicle(customer, v.get("registration"), v.get("make"), v.get("model"), v.get("year"), v.get("mileage"))
    job = JobCard.objects.create(
        number=next_number(JobCard, "JC-"),
        customer=customer,
        vehicle=vehicle,
        source=source,
        scheduled_for=_parse_dt(data.get("scheduled_for")),
        roadside_location=data.get("roadside_location", ""),
        customer_notes=data.get("notes", ""),
        mileage=v.get("mileage") or None,
    )
    for code in data.get("services", []):
        s = Service.objects.filter(code=code).first()
        if s:
            JobService.objects.create(job=job, service=s, quantity=1, unit_price=s.price)
    label = {"online": "Booked online", "roadside": "Roadside call received", "walk_in": "Walk-in", "order": "Fitting booked with online order"}[source]
    JobEvent.objects.create(job=job, step="Booked", note=label)
    if source == "walk_in":
        # Walk-ins are checked in on arrival
        job.steps_done = 1
        job.save(update_fields=["steps_done"])
        JobEvent.objects.create(job=job, step=JobCard.STEPS[0], note=f"Mileage {job.mileage or '-'}")
    notify(customer, f"Express Auto Care: job card {job.number} created. {'Help is being dispatched.' if source == 'roadside' else ''}".strip(), job.number)
    return job


def book_fitting_for_order(order, tyre_count, when=None):
    job = JobCard.objects.create(
        number=next_number(JobCard, "JC-"),
        customer=order.customer,
        source="order",
        scheduled_for=_parse_dt(when),
        customer_notes=f"Fit and balance {tyre_count} tyres from order {order.number}",
    )
    for code in ("FIT", "BAL"):
        s = Service.objects.filter(code=code).first()
        if s:
            JobService.objects.create(job=job, service=s, quantity=tyre_count, unit_price=s.price)
    JobEvent.objects.create(job=job, step="Booked", note=f"Fitting for {order.number}")
    return job


def _log(job, note="", user=""):
    JobEvent.objects.create(job=job, step=JobCard.STEPS[job.steps_done - 1], note=note, user=user)


@transaction.atomic
def advance(job: JobCard, data: dict, user=""):
    """Complete the current workflow step. data depends on the step:

    0 check-in: mileage, registration?
    1 inspection: inspection_notes, tread_readings{FL,FR,RL,RR}
    2 job card: services[{code, quantity}], parts[{product, quantity}], labour_extra
    3 approval: approved (bool)
    4 assignment: technician (id)
    5 execution: work_notes, alignment_results, rotation_pattern
    6 quality: passed (bool), qc_by, qc_notes
    7 payment: payment_method, reference
    """
    job = JobCard.objects.select_for_update().get(pk=job.pk)
    if job.status != "open" or job.steps_done >= 8:
        raise WorkflowError("This job card is closed")
    step = job.steps_done

    if step == 0:
        if data.get("mileage"):
            job.mileage = int(data["mileage"])
        if data.get("registration") and not job.vehicle:
            job.vehicle = _vehicle(job.customer, data["registration"], data.get("make"), data.get("model"))
        if job.vehicle and job.mileage:
            job.vehicle.mileage = job.mileage
            job.vehicle.save(update_fields=["mileage"])
        note = f"Mileage {job.mileage or '-'} km"
    elif step == 1:
        job.inspection_notes = data.get("inspection_notes", "")
        job.tread_readings = {k: float(v) for k, v in (data.get("tread_readings") or {}).items() if v not in ("", None)}
        worn = [k for k, v in job.tread_readings.items() if v < 3]
        note = "Replace: " + ", ".join(worn) if worn else "Inspection recorded"
    elif step == 2:
        if "services" in data:
            job.services.all().delete()
            for s in data["services"]:
                svc = Service.objects.get(code=s["code"])
                JobService.objects.create(job=job, service=svc, quantity=int(s.get("quantity", 1)), unit_price=svc.price)
        if "parts" in data:
            job.parts.all().delete()
            for p in data["parts"]:
                prod = Product.objects.get(pk=p["product"])
                if stock.available(prod) < int(p.get("quantity", 1)):
                    raise WorkflowError(f"Not enough {prod.display_name} in stock")
                JobPart.objects.create(job=job, product=prod, quantity=int(p.get("quantity", 1)), unit_price=prod.price, unit_cost=prod.cost)
        job.labour_extra = Decimal(str(data.get("labour_extra") or 0))
        if not job.services.exists() and not job.parts.exists():
            raise WorkflowError("Add at least one service or part")
        job.save()
        note = f"Estimate KES {job.total:,.0f}"
        notify(job.customer, f"Express Auto Care: estimate for {job.number} is KES {job.total:,.0f}. Approve or decline on our tracking page.", job.number)
    elif step == 3:
        if not data.get("approved"):
            job.status = "rejected"
            job.closed_at = timezone.now()
            job.save()
            JobEvent.objects.create(job=job, step="Customer declined", note=data.get("note", ""), user=user)
            return job
        note = "Quotation accepted"
    elif step == 4:
        tech = Technician.objects.filter(pk=data.get("technician"), is_active=True).first()
        if not tech:
            raise WorkflowError("Choose a technician")
        job.technician = tech
        note = f"Assigned to {tech.name}"
    elif step == 5:
        job.work_notes = data.get("work_notes", "")
        job.alignment_results = data.get("alignment_results", "")
        job.rotation_pattern = data.get("rotation_pattern", "")
        if not job.parts_deducted:
            for p in job.parts.select_related("product"):
                stock.deduct(p.product, p.quantity, job.number, kind="workshop")
            job.parts_deducted = True
        note = "Work recorded, parts issued from stock"
    elif step == 6:
        job.qc_by = data.get("qc_by", "")
        job.qc_notes = data.get("qc_notes", "")
        if not data.get("passed"):
            job.steps_done = 5  # back to execution
            job.save()
            JobEvent.objects.create(job=job, step="Quality inspection failed", note=job.qc_notes, user=user)
            return job
        note = f"Passed by {job.qc_by}"
    elif step == 7:
        method = data.get("payment_method")
        if method not in ("mpesa", "cash", "card", "bank"):
            raise WorkflowError("Choose a payment method")
        if job.payment_status != "paid":
            p = start_payment(method=method, amount=job.total, job=job, phone=job.customer.phone, card_reference=data.get("reference", ""))
            if p.status != "paid":
                if method == "mpesa":
                    raise WorkflowError("Waiting for M-Pesa confirmation. Try again once the customer has paid.")
                confirm_payment(p, data.get("reference") or f"{method.upper()}-{job.number}", "Paid at workshop")
            job.refresh_from_db()
        job.status = "closed"
        job.closed_at = timezone.now()
        note = f"Receipt {job.receipt_number}, vehicle released"
        notify(job.customer, f"Express Auto Care: your vehicle is ready. Receipt {job.receipt_number}. Rate our service on the tracking page.", job.number)
    else:
        raise WorkflowError("Unknown step")

    job.steps_done = step + 1
    job.save()
    _log(job, note, user)
    return job
