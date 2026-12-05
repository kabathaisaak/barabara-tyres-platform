"""Django settings for the Express Services Auto Care Westlands platform."""
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env_bool(name, default=False):
    return os.getenv(name, str(default)).lower() in {"1", "true", "yes", "on"}


SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "dev-only-insecure-key-change-me")
DEBUG = env_bool("DJANGO_DEBUG", True)
ALLOWED_HOSTS = [h for h in os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if h]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework.authtoken",
    "corsheaders",
    "django_filters",
    "catalog",
    "inventory",
    "customers",
    "sales",
    "workshop",
    "imports",
    "finance",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# SQLite for development. Set DATABASE_URL-style vars for PostgreSQL in production.
if os.getenv("POSTGRES_DB"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.getenv("POSTGRES_DB"),
            "USER": os.getenv("POSTGRES_USER", "postgres"),
            "PASSWORD": os.getenv("POSTGRES_PASSWORD", ""),
            "HOST": os.getenv("POSTGRES_HOST", "localhost"),
            "PORT": os.getenv("POSTGRES_PORT", "5432"),
        }
    }
else:
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Africa/Nairobi"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

CORS_ALLOWED_ORIGINS = [o for o in os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:4200").split(",") if o]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.TokenAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAdminUser"],
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_PAGINATION_CLASS": None,
}

# ---- Business settings ----
VAT_RATE = 16  # Kenya standard VAT, prices are VAT-inclusive
IMPORT_DUTY_RATE = 25  # EAC CET default for tyres/most parts; editable per purchase order
IDF_RATE = 3.5  # Import Declaration Fee, % of customs value
RDL_RATE = 2.5  # Railway Development Levy, % of customs value
DELIVERY_ZONES = [
    {"code": "cbd", "name": "Nairobi CBD & Westlands", "fee": 300},
    {"code": "nairobi", "name": "Other Nairobi estates", "fee": 500},
    {"code": "metro", "name": "Kiambu, Machakos, Kajiado", "fee": 900},
    {"code": "country", "name": "Rest of Kenya by courier", "fee": 1500},
]
FITTING_PER_TYRE = 700  # fitting + balancing package price per tyre

# ---- M-Pesa Daraja (STK Push / Lipa na M-Pesa Online) ----
# Leave MPESA_CONSUMER_KEY empty to run in simulation mode (payments auto-confirm).
MPESA = {
    "ENV": os.getenv("MPESA_ENV", "sandbox"),  # sandbox | production
    "CONSUMER_KEY": os.getenv("MPESA_CONSUMER_KEY", ""),
    "CONSUMER_SECRET": os.getenv("MPESA_CONSUMER_SECRET", ""),
    "SHORTCODE": os.getenv("MPESA_SHORTCODE", "174379"),
    "PASSKEY": os.getenv("MPESA_PASSKEY", ""),
    "CALLBACK_URL": os.getenv("MPESA_CALLBACK_URL", "https://example.com/api/payments/mpesa/callback/"),
    "TRANSACTION_TYPE": os.getenv("MPESA_TRANSACTION_TYPE", "CustomerPayBillOnline"),
}
BANK_DETAILS = {
    "bank": os.getenv("BANK_NAME", "Sample Bank Kenya"),
    "account_name": os.getenv("BANK_ACCOUNT_NAME", "Express Services Auto Care Westlands Ltd"),
    "account_number": os.getenv("BANK_ACCOUNT_NUMBER", "0100 2345 6789"),
    "branch": os.getenv("BANK_BRANCH", "Westlands"),
}
