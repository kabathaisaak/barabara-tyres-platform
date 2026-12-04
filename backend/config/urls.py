from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from rest_framework.authtoken.views import obtain_auth_token
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework.routers import DefaultRouter

from assistant import views as assistant
from catalog import views as catalog
from customers import views as customers
from finance import views as finance
from imports import views as imports
from inventory import views as inventory
from sales import views as sales
from workshop import views as workshop

router = DefaultRouter()
# Public (read) + admin (write)
router.register("products", catalog.ProductViewSet, basename="product")
router.register("vehicle-models", catalog.VehicleModelViewSet, basename="vehicle-model")
router.register("warehouses", inventory.WarehouseViewSet, basename="warehouse")
router.register("services", workshop.ServiceViewSet, basename="service")
# Admin only
router.register("admin/products", catalog.ProductAdminViewSet, basename="admin-product")
router.register("admin/movements", inventory.StockMovementViewSet, basename="movement")
router.register("admin/customers", customers.CustomerViewSet, basename="customer")
router.register("admin/vehicles", customers.VehicleViewSet, basename="vehicle")
router.register("admin/orders", sales.OrderViewSet, basename="order")
router.register("admin/quotations", sales.QuotationViewSet, basename="quotation")
router.register("admin/jobs", workshop.JobCardViewSet, basename="job")
router.register("admin/technicians", workshop.TechnicianViewSet, basename="technician")
router.register("admin/suppliers", imports.SupplierViewSet, basename="supplier")
router.register("admin/purchase-orders", imports.PurchaseOrderViewSet, basename="purchase-order")
router.register("admin/payments", finance.PaymentViewSet, basename="payment")
router.register("admin/expenses", finance.ExpenseViewSet, basename="expense")
router.register("admin/feedback", finance.FeedbackViewSet, basename="feedback")
router.register("admin/notifications", finance.NotificationViewSet, basename="notification")


@api_view(["GET"])
def me(request):
    u = request.user
    return Response({"username": u.username, "name": u.get_full_name() or u.username, "is_staff": u.is_staff})


api = [
    path("auth/login/", obtain_auth_token),
    path("auth/me/", me),
    path("store/config/", sales.store_config),
    path("store/filters/", catalog.catalogue_filters),
    path("store/checkout/", sales.checkout),
    path("store/payments/<int:pk>/", sales.payment_status),
    path("store/quotes/", sales.request_quote),
    path("store/quotes/<str:number>/decision/", sales.customer_quote_decision),
    path("store/bookings/", workshop.book_service),
    path("store/jobs/<str:number>/decision/", sales.customer_job_decision),
    path("store/track/", sales.track),
    path("store/assistant/", assistant.assistant),
    path("store/feedback/", sales.leave_feedback),
    path("payments/mpesa/callback/", finance.mpesa_callback),
    path("admin/stock/adjust/", inventory.adjust_stock),
    path("admin/stock/transfer/", inventory.transfer_stock),
    path("admin/dashboard/", finance.dashboard),
    path("admin/reports/", finance.report),
    path("", include(router.urls)),
]

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/", include(api)),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
