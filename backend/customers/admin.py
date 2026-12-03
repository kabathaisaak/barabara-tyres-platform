from django.contrib import admin

from .models import Customer, Vehicle

admin.site.register([Customer, Vehicle])
