from rest_framework import serializers

from finance.models import Payment

from .models import Order, OrderEvent, OrderItem, Quotation


class OrderItemSerializer(serializers.ModelSerializer):
    line_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    sku = serializers.CharField(source="product.sku", read_only=True, default="")
    kind = serializers.CharField(source="product.kind", read_only=True, default="")
    warranty = serializers.CharField(source="product.warranty", read_only=True, default="")

    class Meta:
        model = OrderItem
        exclude = ["unit_cost", "order"]


class OrderEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderEvent
        fields = ["status", "note", "created_at"]


class PaymentBriefSerializer(serializers.ModelSerializer):
    method_label = serializers.CharField(source="get_method_display", read_only=True)

    class Meta:
        model = Payment
        fields = ["id", "method", "method_label", "amount", "status", "reference", "paid_at", "created_at"]


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    events = OrderEventSerializer(many=True, read_only=True)
    payments = PaymentBriefSerializer(many=True, read_only=True)
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    customer_phone = serializers.CharField(source="customer.phone", read_only=True)
    customer_email = serializers.CharField(source="customer.email", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    payment_method_label = serializers.CharField(source="get_payment_method_display", read_only=True)
    collection_warehouse_name = serializers.CharField(source="collection_warehouse.name", read_only=True, default="")
    fitting_job_number = serializers.CharField(source="fitting_job.number", read_only=True, default="")
    subtotal = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    vat = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    invoice_number = serializers.CharField(read_only=True)
    next_status = serializers.CharField(read_only=True)
    flow = serializers.ListField(read_only=True)

    class Meta:
        model = Order
        fields = "__all__"


class QuotationSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    customer_phone = serializers.CharField(source="customer.phone", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Quotation
        fields = "__all__"
        read_only_fields = ["number", "customer", "order", "created_at", "responded_at"]
