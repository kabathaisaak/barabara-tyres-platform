from rest_framework import serializers

from .models import ImportDocument, PurchaseOrder, PurchaseOrderLine, Supplier


class SupplierSerializer(serializers.ModelSerializer):
    open_orders = serializers.SerializerMethodField()

    class Meta:
        model = Supplier
        fields = "__all__"

    def get_open_orders(self, obj):
        return obj.purchase_orders.filter(stage__lt=5).count()


class POLineSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="product.display_name", read_only=True)
    sku = serializers.CharField(source="product.sku", read_only=True)

    class Meta:
        model = PurchaseOrderLine
        exclude = ["po"]


class ImportDocumentSerializer(serializers.ModelSerializer):
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)

    class Meta:
        model = ImportDocument
        exclude = ["po"]


class PurchaseOrderSerializer(serializers.ModelSerializer):
    lines = POLineSerializer(many=True, required=False)
    documents = ImportDocumentSerializer(many=True, read_only=True)
    supplier_name = serializers.CharField(source="supplier.name", read_only=True)
    supplier_country = serializers.CharField(source="supplier.country", read_only=True)
    stage_label = serializers.CharField(source="get_stage_display", read_only=True)
    shipping_status_label = serializers.CharField(source="get_shipping_status_display", read_only=True)
    fob_fx = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseOrder
        fields = "__all__"
        read_only_fields = ["number", "stage", "posted_at"]

    def get_fob_fx(self, obj):
        return sum(l.unit_price_fx * l.quantity for l in obj.lines.all())

    def _save_lines(self, po, lines):
        if lines is None:
            return
        keep = []
        for l in lines:
            lid = self.initial_data_line_ids.get(id(l))
            obj = po.lines.filter(pk=lid).first() if lid else None
            if obj:
                for k, v in l.items():
                    setattr(obj, k, v)
                obj.save()
            else:
                obj = PurchaseOrderLine.objects.create(po=po, **l)
            keep.append(obj.pk)
        po.lines.exclude(pk__in=keep).delete()

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        # remember line ids (read-only in nested serializer) by position
        self.initial_data_line_ids = {}
        for raw, parsed in zip(data.get("lines", []) or [], value.get("lines", []) or []):
            if isinstance(raw, dict) and raw.get("id"):
                self.initial_data_line_ids[id(parsed)] = raw["id"]
        return value

    def create(self, validated):
        from sales.models import next_number

        lines = validated.pop("lines", [])
        validated["number"] = next_number(PurchaseOrder, "PO-2026-", width=3, start=1)
        po = PurchaseOrder.objects.create(**validated)
        self._save_lines(po, lines)
        return po

    def update(self, po, validated):
        lines = validated.pop("lines", None)
        for k, v in validated.items():
            setattr(po, k, v)
        po.save()
        if lines is not None and po.stage < 5:
            self._save_lines(po, lines)
        return po
