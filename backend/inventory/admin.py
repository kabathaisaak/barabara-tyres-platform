from django.contrib import admin

from .models import Warehouse, StockLevel, StockMovement

admin.site.register([Warehouse, StockLevel, StockMovement])
