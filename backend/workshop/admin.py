from django.contrib import admin

from .models import Service, Technician, JobCard

admin.site.register([Service, Technician, JobCard])
