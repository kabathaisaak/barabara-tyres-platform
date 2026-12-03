from django.contrib import admin

from .models import Payment, Expense, Feedback, Notification

admin.site.register([Payment, Expense, Feedback, Notification])
