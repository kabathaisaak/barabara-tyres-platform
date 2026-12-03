from django.contrib import admin

from .models import Fitment, InspectionPhoto, Product, TyreInspection, VehicleModel


class FitmentInline(admin.TabularInline):
    model = Fitment
    extra = 0


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ["sku", "kind", "brand", "name", "size", "tyre_category", "part_category", "price", "cost"]
    list_filter = ["kind", "tyre_category", "part_category", "origin"]
    search_fields = ["sku", "name", "brand", "size", "part_number"]
    inlines = [FitmentInline]


admin.site.register([TyreInspection, InspectionPhoto, VehicleModel])
