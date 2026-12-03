from rest_framework import serializers

from inventory.services import available

from .models import Fitment, InspectionPhoto, Product, TyreInspection, VehicleModel


class InspectionPhotoSerializer(serializers.ModelSerializer):
    class Meta:
        model = InspectionPhoto
        fields = ["id", "image", "caption", "uploaded_at"]


class TyreInspectionSerializer(serializers.ModelSerializer):
    photos = InspectionPhotoSerializer(many=True, read_only=True)
    grade_label = serializers.CharField(source="get_grade_display", read_only=True)

    class Meta:
        model = TyreInspection
        exclude = ["product"]


class FitmentSerializer(serializers.ModelSerializer):
    make = serializers.CharField(source="vehicle.make", read_only=True)
    model = serializers.CharField(source="vehicle.model", read_only=True)

    class Meta:
        model = Fitment
        fields = ["id", "vehicle", "make", "model", "year_from", "year_to"]


class ProductSerializer(serializers.ModelSerializer):
    """Public product view: no cost, stock shown as a single available figure."""

    available = serializers.SerializerMethodField()
    display_name = serializers.CharField(read_only=True)
    manufactured = serializers.CharField(read_only=True)
    inspection = TyreInspectionSerializer(read_only=True)
    fitments = FitmentSerializer(many=True, read_only=True)
    tyre_category_label = serializers.CharField(source="get_tyre_category_display", read_only=True)
    part_category_label = serializers.CharField(source="get_part_category_display", read_only=True)
    compatible = serializers.SerializerMethodField()

    class Meta:
        model = Product
        exclude = ["cost", "created_at", "updated_at"]

    def get_available(self, obj):
        return getattr(obj, "available_qty", None) if hasattr(obj, "available_qty") else available(obj)

    def get_compatible(self, obj):
        """None when no vehicle given; 'universal', True or False otherwise."""
        v = self.context.get("vehicle")
        if not v:
            return None
        return compatibility(obj, v)


def compatibility(product, v):
    make, model, year = v.get("make"), v.get("model"), v.get("year")
    if product.kind == Product.KIND_TYRE:
        vm = VehicleModel.objects.filter(make__iexact=make, model__iexact=model).first()
        return bool(vm and vm.tyre_size and vm.tyre_size.replace(" ", "").upper() == product.size.replace(" ", "").upper())
    if product.universal_fit:
        return "universal"
    for f in product.fitments.all():
        if f.vehicle.make.lower() == (make or "").lower() and f.vehicle.model.lower() == (model or "").lower():
            if not year or f.year_from <= int(year) <= f.year_to:
                return True
    return False


class ProductAdminSerializer(ProductSerializer):
    image = serializers.ImageField(read_only=True)

    stock = serializers.SerializerMethodField()
    on_hand = serializers.SerializerMethodField()
    reserved = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = "__all__"

    def get_stock(self, obj):
        return {s.warehouse_id: {"quantity": s.quantity, "reserved": s.reserved} for s in obj.stock_levels.all()}

    def get_on_hand(self, obj):
        return sum(s.quantity for s in obj.stock_levels.all())

    def get_reserved(self, obj):
        return sum(s.reserved for s in obj.stock_levels.all())


class VehicleModelSerializer(serializers.ModelSerializer):
    class Meta:
        model = VehicleModel
        fields = "__all__"
