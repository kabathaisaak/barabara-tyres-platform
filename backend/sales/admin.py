from django.contrib import admin

from .models import Order, OrderItem, Quotation

admin.site.register([Order, OrderItem, Quotation])
