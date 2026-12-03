from rest_framework import serializers

from .models import Expense, Feedback, Notification, Payment


class PaymentSerializer(serializers.ModelSerializer):
    method_label = serializers.CharField(source="get_method_display", read_only=True)
    source_ref = serializers.CharField(read_only=True)
    customer_name = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        exclude = ["raw"]

    def get_customer_name(self, obj):
        src = obj.order or obj.job
        return src.customer.name if src else ""


class ExpenseSerializer(serializers.ModelSerializer):
    category_label = serializers.CharField(source="get_category_display", read_only=True)

    class Meta:
        model = Expense
        fields = "__all__"


class FeedbackSerializer(serializers.ModelSerializer):
    ref = serializers.SerializerMethodField()

    class Meta:
        model = Feedback
        fields = "__all__"

    def get_ref(self, obj):
        return obj.order.number if obj.order_id else (obj.job.number if obj.job_id else "")


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = "__all__"
