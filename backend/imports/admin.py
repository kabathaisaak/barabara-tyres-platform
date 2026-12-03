from django.contrib import admin

from .models import Supplier, PurchaseOrder, ImportDocument

admin.site.register([Supplier, PurchaseOrder, ImportDocument])
