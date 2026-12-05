"""Load realistic demo data (Nairobi tyre & parts business, prices in KES).

    python manage.py seed_demo            # adds data to an empty database
    python manage.py seed_demo --reset    # wipes business data first
"""
import random
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from pathlib import Path

from django.core.files import File
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from catalog.models import Fitment, Product, TyreInspection, VehicleModel
from customers.models import Customer, Vehicle
from finance.models import Expense, Feedback, Notification, Payment
from finance.mpesa import fake_receipt
from imports.models import ImportDocument, PurchaseOrder, PurchaseOrderLine, Supplier
from inventory import services as stock
from inventory.models import StockLevel, StockMovement, Warehouse
from sales.models import Order, OrderEvent, OrderItem, Quotation
from workshop.models import JobCard, JobEvent, JobPart, JobService, Service, Technician

D = Decimal

WAREHOUSES = [
    ("WL", "Westlands shop", "Waiyaki Way, Westlands, Nairobi", True),
    ("MR", "Mombasa Rd warehouse", "Mombasa Rd, near Cabanas, Nairobi", False),
    ("TR", "Thika Rd branch", "Thika Rd, Roysambu, Nairobi", True),
]

VEHICLES = {
    "Toyota Fielder": "185/60R15", "Toyota Axio": "185/60R15", "Toyota Premio": "195/65R15", "Toyota Probox": "155/80R14",
    "Toyota Vitz": "175/70R14", "Honda Fit": "175/65R15", "Volkswagen Golf": "205/55R16", "Toyota Prado": "265/65R17",
    "Toyota Hilux": "265/65R17", "Nissan X-Trail": "225/65R17", "Subaru Forester": "225/60R17", "BMW 3 Series": "225/45R17",
    "Isuzu NPR": "7.50R16", "Mercedes-Benz Actros": "315/80R22.5", "Bajaj Boxer": "2.75-18", "TVS King": "4.00-8",
    "Mazda Demio": "", "Isuzu D-Max": "",
}

# category, brand, pattern, size, load/speed, price, cost, stock[IA,MR,TR], extras
TYRES = [
    ("new", "Michelin", "Energy XM2+", "185/60R15", "88H", 12800, 9300, [12, 8, 4], {"photo": "tyre-photo-07715c33.webp"}),
    ("new", "Westlake", "RP28", "185/60R15", "84H", 6900, 4700, [20, 24, 10], {"photo": "tyre-photo-3b40968e.webp"}),
    ("new", "Bridgestone", "Ecopia EP150", "195/65R15", "91H", 11500, 8200, [10, 12, 6], {"photo": "bridgestone-ecopia-ep150.webp"}),
    ("new", "Dunlop", "SP Touring R1", "195/65R15", "91T", 9400, 6600, [8, 16, 4], {"photo": "dunlop-sp-touring-r1.webp"}),
    ("new", "Yokohama", "BluEarth-ES32", "175/65R15", "84H", 9200, 6500, [6, 8, 2], {"photo": "yokohama-bluearth-es32.webp"}),
    ("new", "Triangle", "TR928", "155/80R14", "88S", 5600, 3800, [18, 30, 8], {"photo": "tyre-photo-4041aedc.webp"}),
    ("new", "Toyo", "NanoEnergy 3", "175/70R14", "84T", 7900, 5500, [3, 6, 0], {"photo": "tyre-photo-e892a0a9.webp"}),
    ("new", "Continental", "PremiumContact 6", "205/55R16", "91V", 15900, 11600, [4, 8, 2], {"photo": "tyre-photo-z04.webp"}),
    ("new", "Hankook", "Ventus Prime 4", "205/55R16", "91V", 12400, 8800, [6, 4, 4], {"photo": "tyre-photo-z34.webp"}),
    ("grade", "Bridgestone", "Ecopia NH100", "185/60R15", "84H", 4500, 2600, [8, 10, 2], dict(g="A", tr=6.8, cond="Even wear, no cuts or chunking", side="Clean, no bulges or cracking", rep="None", org="Japan", dot="1824", photo="tyre-photo-d795f2fa.webp")),
    ("grade", "Yokohama", "BluEarth AE01", "195/65R15", "91H", 3800, 2100, [6, 12, 4], dict(g="B", tr=5.2, cond="Slight shoulder wear on one edge", side="Minor kerb scuffs, no cracks", rep="One plug repair, central tread", org="Japan", dot="0923", photo="tyre-photo-84f0e1fb.webp")),
    ("grade", "Dunlop", "Enasave EC204", "155/80R14", "88N", 3200, 1800, [10, 14, 6], dict(g="A", tr=7.1, cond="Even wear", side="Clean", rep="None", org="Japan", dot="2224", photo="tyre-photo-z12.webp")),
    ("grade", "Michelin", "Primacy 4", "205/55R16", "91V", 6200, 3900, [4, 6, 2], dict(g="A", tr=6.5, cond="Even wear", side="Clean, light ageing marks", rep="None", org="Germany", dot="3123", photo="tyre-photo-dc81b47c.webp")),
    ("grade", "Toyo", "Open Country A/T", "265/65R17", "112H", 9500, 6100, [2, 4, 0], dict(g="B", tr=8.4, cond="Block edges slightly rounded", side="Scuffs from off-road use", rep="One plug repair", org="Japan", dot="4422", photo="tyre-photo-z01.webp")),
    ("grade", "Bridgestone", "Dueler H/L", "225/65R17", "102H", 5500, 3300, [2, 2, 2], dict(g="C", tr=4.1, cond="Centre wear, legal tread", side="Light cracking at rim line", rep="One plug, one internal patch", org="Japan", dot="1222", photo="tyre-photo-z36.webp")),
    ("commercial", "Michelin", "X Multi Z", "315/80R22.5", "156/150L", 58500, 45500, [4, 10, 0], {"photo": "tyre-photo-z44.webp"}),
    ("commercial", "Double Coin", "RR202", "315/80R22.5", "154/151M", 34000, 25000, [8, 16, 0], {"photo": "tyre-photo-z44.webp"}),
    ("commercial", "Bridgestone", "R294", "7.50R16", "122/118L", 19500, 14500, [6, 8, 2], {"photo": "sailun-light-truck.webp"}),
    ("commercial", "Triangle", "TR668", "7.50R16", "122/118L", 12800, 9000, [10, 14, 6], {"photo": "sailun-light-truck.webp"}),
    ("motorcycle", "IRC", "NR53", "2.75-18", "42P", 2600, 1650, [25, 40, 15], {"photo": "tyre-photo-z12.webp"}),
    ("motorcycle", "Duro", "HF308", "3.00-18", "47P", 2900, 1850, [20, 30, 12], {"photo": "tyre-photo-z12.webp"}),
    ("motorcycle", "Kenda", "K361", "4.00-8", "71J", 2400, 1500, [18, 25, 10], {"photo": "tyre-photo-z12.webp"}),
    ("4x4", "Yokohama", "Geolandar A/T G015", "265/65R17", "112H", 24500, 18200, [6, 8, 4], {"photo": "tyre-photo-z05.webp"}),
    ("4x4", "BFGoodrich", "All-Terrain T/A KO2", "265/65R17", "120S", 31000, 23500, [4, 4, 0], {"photo": "tyre-photo-z37.webp"}),
    ("4x4", "Bridgestone", "Dueler H/T 684", "225/65R17", "102H", 17800, 12900, [2, 6, 2], {"photo": "tyre-photo-z06.webp"}),
    ("4x4", "Maxxis", "AT-771 Bravo", "225/60R17", "99H", 15200, 10800, [4, 4, 2], {"photo": "tyre-photo-z31.webp"}),
    ("special", "Bridgestone", "Turanza T005 RFT", "225/45R17", "91W", 23900, 17800, [2, 4, 0], {"special": "Run-flat", "photo": "accelera-phi-285-35zr21.webp"}),
    ("special", "Pirelli", "P Zero", "225/45R17", "94Y", 26500, 19800, [2, 2, 0], {"special": "Performance", "photo": "accelera-phi-325-30zr21.webp"}),
    ("special", "Firestone", "Super All Traction 23°", "14.9-28", "8PR", 42000, 32000, [0, 4, 0], {"special": "Agricultural", "photo": "tyre-photo-z49.webp"}),
    ("4x4", "Ultra Force", "Ultra A/T", "175/80R14", "92T XL", 9800, 7100, [8, 6, 4], {"photo": "ultraforce-at-175-80r14.webp"}),
    ("new", "MRF", "ZTX", "155/80R14", "88S", 6200, 4300, [12, 16, 6], {"photo": "mrf-ztx.webp"}),
    ("4x4", "Farroad", "FRD66 H/T", "265/65R17", "112H", 14500, 10400, [6, 6, 2], {"photo": "farroad-frd66.webp"}),
    ("new", "Sailun", "Atrezzo Elite", "195/65R15", "91H", 7400, 5200, [8, 10, 4], {"photo": "sailun-atrezzo-elite.webp"}),
    ("new", "CEAT", "EcoDrive", "175/65R14", "82T", 6500, 4500, [10, 12, 4], {"photo": "ceat-ecodrive.webp"}),
    ("new", "Accelera", "PHI", "325/30ZR21", "108Y XL", 32000, 23500, [2, 4, 2], {"photo": "accelera-phi-325-30zr21.webp"}),
    ("new", "Accelera", "PHI", "285/35ZR21", "105Y XL", 28000, 20500, [2, 4, 2], {"photo": "accelera-phi-285-35zr21.webp"}),
    ("4x4", "Bridgestone", "Dueler A/T 697", "225/65R17", "102S", 19500, 14200, [4, 6, 2], {"photo": "bridgestone-dueler-at-697.webp"}),
    ("4x4", "Highway", "H/T All-Season", "225/65R17", "102H", 12500, 9000, [4, 6, 2], {"photo": "ht-suv-tyre.webp"}),
    ("commercial", "Sailun", "Commercio VX1", "215/65R16C", "109/107T", 11800, 8500, [6, 8, 2], {"photo": "sailun-commercio-vx1.webp"}),
    ("commercial", "Sailun", "Light Truck", "7.50R16", "122/118L", 16500, 12000, [4, 6, 2], {"photo": "sailun-light-truck.webp"}),
]

# category, name, brand, origin, part no, price, cost, stock, fits ("*" = universal)
PARTS = [
    ("engine", "Spark plugs, iridium (set of 4)", "NGK", "imported", "ILKAR7B11", 4800, 3000, [30, 20, 10], "Toyota Fielder 2012-2024|Toyota Axio 2012-2024|Toyota Premio 2007-2024|Toyota Vitz 2010-2020|Honda Fit 2013-2020"),
    ("engine", "Engine mounting, front", "Toyota Genuine", "imported", "12361-21070", 6500, 4300, [4, 6, 2], "Toyota Fielder 2006-2012|Toyota Axio 2006-2012|Toyota Probox 2002-2014"),
    ("brakes", "Brake pads, front", "Akebono", "imported", "AN-761WK", 3800, 2300, [16, 20, 8], "Toyota Fielder 2012-2024|Toyota Axio 2012-2024|Toyota Probox 2014-2024"),
    ("brakes", "Brake pads, front (4x4)", "Bosch", "imported", "0986AB2392", 8500, 5900, [6, 8, 2], "Toyota Prado 2009-2024|Toyota Hilux 2016-2024"),
    ("brakes", "Brake discs, front (pair)", "Brembo", "imported", "09.A428.11", 9800, 6900, [4, 4, 2], "Volkswagen Golf 2013-2020"),
    ("suspension", "Shock absorber, front (each), Excel-G", "KYB", "imported", "339303", 7200, 4800, [8, 10, 4], "Toyota Fielder 2012-2024|Toyota Axio 2012-2024", "kyb-excel-g-front-shock.webp"),
    ("suspension", "Stabiliser link", "555", "imported", "SL-T020", 1800, 950, [20, 24, 6], "Toyota Fielder 2006-2024|Toyota Axio 2006-2024|Toyota Premio 2007-2024|Toyota Vitz 2005-2020"),
    ("suspension", "Lower ball joint", "CTR", "imported", "CBT-63", 3200, 1950, [6, 8, 4], "Toyota Hilux 2005-2024|Toyota Prado 2003-2024"),
    ("electrical", "Alternator (reconditioned)", "Denso", "imported", "27060-21110", 18500, 12400, [2, 3, 0], "Toyota Probox 2002-2024|Toyota Fielder 2006-2024"),
    ("electrical", "Starter motor", "Denso", "imported", "28100-0L040", 16000, 10900, [2, 2, 1], "Toyota Hilux 2005-2024"),
    ("filters", "Oil filter 90915-YZZE1", "Toyota Genuine", "imported", "90915-YZZE1", 850, 500, [60, 80, 30], "Toyota Fielder 2006-2024|Toyota Axio 2006-2024|Toyota Premio 2007-2024|Toyota Probox 2002-2024|Toyota Vitz 2005-2020|Toyota Hilux 2005-2024"),
    ("filters", "Air filter", "Sakura", "imported", "A-1182", 1600, 900, [20, 30, 10], "Toyota Fielder 2012-2024|Toyota Axio 2012-2024"),
    ("filters", "Engine oil 5W-30, 4 L", "Shell Helix HX7", "local", "HX7-5W30-4", 4300, 3250, [24, 40, 12], "*"),
    ("filters", "Diesel fuel filter", "Isuzu Genuine", "imported", "8-98159693-0", 2400, 1500, [10, 12, 2], "Isuzu NPR 2008-2024|Isuzu D-Max 2012-2024"),
    ("filters", "Oil service kit: synthetic oil 4 L + oil filter", "Service kit", "imported", "KIT-SYN-4L", 5800, 4100, [12, 16, 6], "*", "synthetic-oil-filter-kit.webp"),
    ("filters", "Air filter S 9190", "Bosch", "imported", "S9190", 2900, 1900, [8, 10, 4], "*", "bosch-s9190-air-filter.webp"),
    ("brakes", "Brake pads, front", "Asimco", "imported", "ASM-BP-F", 3500, 2200, [10, 12, 6], "*", "asimco-brake-pads.webp"),
    ("transmission", "CVT fluid TC, 4 L", "Toyota Genuine", "imported", "08886-02105", 6800, 4900, [8, 10, 4], "Toyota Fielder 2012-2024|Toyota Axio 2012-2024|Toyota Vitz 2010-2020"),
    ("transmission", "CV joint, outer", "GKN", "imported", "304857", 5500, 3500, [6, 6, 2], "Toyota Fielder 2006-2024|Toyota Axio 2006-2024|Toyota Probox 2002-2024"),
    ("cooling", "Radiator", "Koyo", "imported", "PL011234", 14500, 9800, [2, 4, 0], "Toyota Probox 2002-2014|Toyota Fielder 2006-2012"),
    ("cooling", "Water pump", "Aisin", "imported", "WPT-190", 6900, 4500, [4, 6, 2], "Toyota Fielder 2006-2024|Toyota Axio 2006-2024|Toyota Premio 2007-2024"),
    ("cooling", "Coolant, long life 4 L", "Polycool", "local", "PC-LLC-4", 1900, 1150, [20, 30, 10], "*"),
    ("body", "Side mirror, left (power fold)", "Depo", "imported", "312-5410L", 6500, 4100, [3, 4, 1], "Toyota Fielder 2012-2024"),
    ("body", "Mud flaps (set of 4)", "Local fabrication", "local", "MF-UNI-4", 1500, 800, [15, 20, 8], "*"),
    ("body", "Wiper blade, rear", "Bosch", "imported", "BOSCH-REAR-WB", 1900, 1200, [10, 12, 6], "*", "bosch-rear-wiper-blade.webp"),
    ("batteries", "Battery NS40 (35 Ah)", "Chloride Exide", "local", "NS40ZL", 7800, 5700, [12, 16, 6], "Toyota Vitz 2005-2020|Honda Fit 2008-2020|Toyota Fielder 2006-2024|Toyota Axio 2006-2024|Mazda Demio 2008-2020"),
    ("batteries", "Battery N70 (70 Ah)", "Chloride Exide", "local", "N70ZL", 15500, 11600, [8, 10, 4], "Toyota Hilux 2005-2024|Toyota Prado 2003-2024|Isuzu D-Max 2012-2024|Isuzu NPR 2008-2024"),
    ("batteries", "Car battery 12 V", "Marathon", "imported", "MAR-12V", 8200, 6000, [8, 10, 4], "*", "battery-marathon.webp"),
    ("batteries", "Car battery 12 V", "Elito", "imported", "ELITO-12V", 7600, 5500, [8, 10, 4], "*", "battery-elito.webp"),
    ("batteries", "Car battery 12 V, Plus", "Energizer", "imported", "ENERGIZER-PLUS-12V", 11500, 8400, [6, 8, 2], "*", "battery-energizer-plus.webp"),
    ("batteries", "Car battery 12 V, Premium Plus", "Camel", "imported", "CAMEL-PP-12V", 9800, 7100, [6, 8, 2], "*", "battery-camel-premium-plus.webp"),
    ("clutch", "Clutch kit (3-piece)", "Exedy", "imported", "TYK2083", 14800, 10000, [4, 6, 2], "Toyota Probox 2002-2014|Toyota Hilux 2005-2015"),
    ("clutch", "Clutch kit, heavy duty", "Exedy", "imported", "ISK2024", 38000, 27500, [2, 3, 0], "Isuzu NPR 2008-2024"),
    ("belts", "Drive belt (fan belt)", "Gates", "imported", "6PK1220", 1900, 1050, [14, 18, 6], "Toyota Fielder 2006-2024|Toyota Axio 2006-2024|Toyota Probox 2002-2024"),
    ("belts", "Wheel bearing, front", "NSK", "imported", "38BWD26", 3400, 2050, [8, 12, 4], "Toyota Fielder 2006-2024|Toyota Axio 2006-2024|Toyota Premio 2007-2024|Toyota Probox 2002-2024"),
    ("belts", "Radiator hose, upper", "Gates", "imported", "UH-1132", 1400, 800, [6, 8, 2], "Toyota Probox 2002-2014"),
    ("lighting", "Headlight assembly, right", "Depo", "imported", "212-11Q4R", 18500, 12300, [2, 2, 0], "Toyota Fielder 2015-2024"),
    ("lighting", "H4 halogen bulbs (pair)", "Philips", "imported", "12342PR", 1200, 680, [30, 40, 15], "*"),
    ("lighting", "LED tail lamp, left", "Depo", "imported", "212-19P1L", 9500, 6300, [2, 3, 1], "Toyota Probox 2014-2024"),
    ("wheels", "Alloy wheel 17x8.5 hex-spoke, matte black (6x139.7)", "Aftermarket", "imported", "AW-17-6139-HX", 18500, 13000, [8, 8, 4], "Toyota Prado 2009-2024|Toyota Hilux 2016-2024", "rim-4x4-hex-matte-black.webp"),
    ("wheels", "Alloy wheel 19x8.5 multi-spoke, gloss black (5x112)", "Aftermarket", "imported", "AW-19-5112-MS", 24500, 17500, [4, 8, 0], "Volkswagen Golf 2013-2024|BMW 3 Series 2019-2024", "rim-multispoke-gloss-black.webp"),
    ("wheels", "Alloy wheel 15x7 9-spoke, black with red lip (4x100)", "Aftermarket", "imported", "AW-15-4100-9S", 9500, 6400, [8, 8, 4], "Honda Fit 2013-2020|Toyota Vitz 2010-2020", "rim-9spoke-black-red-lip.webp"),
    # isaac's own rim photos (placeholder names and prices: edit in Admin > Inventory)
    ("wheels", "Audi-style 5-spoke alloy rim, gloss black (each)", "Assorted", "imported", "RIM-02", 16000, 11200, [2, 2, 1], "*", "rim-photo-02.webp"),
    ("wheels", '18" mesh alloy rims, gunmetal (set of 4)', "Assorted", "imported", "RIM-08", 52000, 36400, [2, 2, 1], "*", "rim-photo-08.webp"),
    ("wheels", "Multi-spoke deep-dish rims, gloss black (set of 4)", "Assorted", "imported", "RIM-09", 48000, 33600, [2, 2, 1], "*", "rim-photo-09.webp"),
    ("wheels", "Split 5-spoke alloy rims, black machined (set of 4)", "Assorted", "imported", "RIM-10", 46000, 32199, [2, 2, 1], "*", "rim-photo-10.webp"),
    ("wheels", "Beadlock-style 4x4 rim, blue and black (each)", "Assorted", "imported", "RIM-11", 15000, 10500, [2, 2, 1], "*", "rim-photo-11.webp"),
    ("wheels", "Twin-spoke alloy rims, machined silver (set of 4)", "Assorted", "imported", "RIM-13", 44000, 30799, [2, 2, 1], "*", "rim-photo-13.webp"),
    ("wheels", "6-spoke alloy rims, silver, 4x4 fit (set of 4)", "Assorted", "imported", "RIM-14", 42000, 29399, [2, 2, 1], "*", "rim-photo-14.webp"),
    ("wheels", "Multi-spoke alloy rims, black machined (set of 4)", "Assorted", "imported", "RIM-15", 54000, 37800, [2, 2, 1], "*", "rim-photo-15.webp"),
    ("wheels", "Y-spoke alloy rims, black machined (set of 4)", "Assorted", "imported", "RIM-16", 48000, 33600, [2, 2, 1], "*", "rim-photo-16.webp"),
    ("wheels", "Honda multi-spoke alloy rims, silver (set of 4)", "Assorted", "imported", "RIM-17", 40000, 28000, [2, 2, 1], "*", "rim-photo-17.webp"),
    ("wheels", "Split-spoke alloy rims, gunmetal machined (set of 4)", "Assorted", "imported", "RIM-18", 46000, 32199, [2, 2, 1], "*", "rim-photo-18.webp"),
    ("wheels", "Double 5-spoke alloy rims, black machined (set of 4)", "Assorted", "imported", "RIM-19", 52000, 36400, [2, 2, 1], "*", "rim-photo-19.webp"),
    ("wheels", "Toyota 6-spoke alloy rims, silver and black (set of 4)", "Assorted", "imported", "RIM-20", 45000, 31499, [2, 2, 1], "*", "rim-photo-20.webp"),
    ("wheels", "Toyota multi-spoke alloy rims, silver (set of 4)", "Assorted", "imported", "RIM-21", 45000, 31499, [2, 2, 1], "*", "rim-photo-21.webp"),
    ("wheels", "Mazda alloy rims, black machined (set of 4)", "Assorted", "imported", "RIM-22", 42000, 29399, [2, 2, 1], "*", "rim-photo-22.webp"),
    ("wheels", "6-spoke alloy rims, silver (set of 4)", "Assorted", "imported", "RIM-23", 38000, 26600, [2, 2, 1], "*", "rim-photo-23.webp"),
    ("wheels", "Steel wheels, 6-stud, silver (set of 4)", "Assorted", "imported", "RIM-24", 18000, 12600, [2, 2, 1], "*", "rim-photo-24.webp"),
    ("wheels", "Mercedes-style twin 5-spoke rim, black machined (each)", "Assorted", "imported", "RIM-25", 16000, 11200, [2, 2, 1], "*", "rim-photo-25.webp"),
    ("wheels", "Mercedes Maybach-style rim, black machined (each)", "Assorted", "imported", "RIM-26", 22000, 15399, [2, 2, 1], "*", "rim-photo-26.webp"),
    ("wheels", "Toyota 5-spoke alloy rims, silver (set of 4)", "Assorted", "imported", "RIM-27", 40000, 28000, [2, 2, 1], "*", "rim-photo-27.webp"),
    ("wheels", '22" Maybach-style multi-spoke rims, black (set of 4)', "Assorted", "imported", "RIM-28", 140000, 98000, [2, 2, 1], "*", "rim-photo-28.webp"),
    ("wheels", "6-spoke alloy rims, silver (set of 4)", "Assorted", "imported", "RIM-29", 38000, 26600, [2, 2, 1], "*", "rim-photo-29.webp"),
    ("wheels", "Toyota Prado 6-spoke alloy rims, silver (set of 4)", "Assorted", "imported", "RIM-33", 45000, 31499, [2, 2, 1], "*", "rim-photo-33.webp"),
    ("wheels", '19" Maybach-style staggered rims, black (set of 4)', "Assorted", "imported", "RIM-35", 95000, 66500, [2, 2, 1], "*", "rim-photo-35.webp"),
    ("wheels", "Beadlock-style 4x4 rims, black and bronze (set of 4)", "Assorted", "imported", "RIM-38", 60000, 42000, [2, 2, 1], "*", "rim-photo-38.webp"),
    ("wheels", "Multi-spoke alloy rims, black machined (set of 4)", "Assorted", "imported", "RIM-39", 52000, 36400, [2, 2, 1], "*", "rim-photo-39.webp"),
    ("wheels", "Multi-spoke alloy rim, bronze (each)", "Assorted", "imported", "RIM-40", 15000, 10500, [2, 2, 1], "*", "rim-photo-40.webp"),
    ("wheels", "Volkswagen alloy rims, silver (set of 4)", "Assorted", "imported", "RIM-41", 42000, 29399, [2, 2, 1], "*", "rim-photo-41.webp"),
    ("wheels", '19" Maybach-style rim, black machined (each)', "Assorted", "imported", "RIM-42", 24000, 16800, [2, 2, 1], "*", "rim-photo-42.webp"),
    ("wheels", "Mazda alloy rims, gunmetal (set of 4)", "Assorted", "imported", "RIM-43", 44000, 30799, [2, 2, 1], "*", "rim-photo-43.webp"),
    ("wheels", '15" deep-dish rims, black with polished lip (set of 4)', "Assorted", "imported", "RIM-45", 32000, 22400, [2, 2, 1], "*", "rim-photo-45.webp"),
    ("wheels", "Multi-spoke deep-lip alloy rims, silver (set of 4)", "Assorted", "imported", "RIM-46", 50000, 35000, [2, 2, 1], "*", "rim-photo-46.webp"),
    ("wheels", "Mazda alloy rims, silver (set of 4)", "Assorted", "imported", "RIM-48", 40000, 28000, [2, 2, 1], "*", "rim-photo-48.webp"),
    ("wheels", "5-spoke alloy rims, matte black (set of 4)", "Assorted", "imported", "RIM-50", 46000, 32199, [2, 2, 1], "*", "rim-photo-50.webp"),
    ("wheels", '18" Mercedes Penta deep-dish rims, silver (set of 4)', "Assorted", "imported", "RIM-51", 60000, 42000, [2, 2, 1], "*", "rim-photo-51.webp"),
    ("wheels", "10-spoke alloy rims, matte black (set of 4)", "Assorted", "imported", "RIM-53", 46000, 32199, [2, 2, 1], "*", "rim-photo-53.webp"),
    ("wheels", "Toyota Land Cruiser alloy rim, black machined (each)", "Assorted", "imported", "RIM-54", 18000, 12600, [2, 2, 1], "*", "rim-photo-54.webp"),
    ("wheels", '17" Maybach-style rims, black machined (set of 4)', "Assorted", "imported", "RIM-55", 70000, 49000, [2, 2, 1], "*", "rim-photo-55.webp"),
    ("wheels", '19" multi-spoke alloy rims, black machined (set of 4)', "Assorted", "imported", "RIM-57", 65000, 45500, [2, 2, 1], "*", "rim-photo-57.webp"),
    ("wheels", "Mesh alloy rims, silver with red centres (set of 4)", "Assorted", "imported", "RIM-59", 48000, 33600, [2, 2, 1], "*", "rim-photo-59.webp"),
    ("wheels", '19" Audi-style 5-spoke rim, black machined (each)', "Assorted", "imported", "RIM-60", 18000, 12600, [2, 2, 1], "*", "rim-photo-60.webp"),
    ("wheels", "Wheel bolts, chrome (each)", "Assorted", "imported", "RIM-47", 150, 105, [2, 2, 1], "*", "rim-photo-47.webp"),
    ("wheels", "Space-saver spare wheel, VW Touareg (each)", "Assorted", "imported", "RIM-58", 9500, 6650, [2, 2, 1], "*", "rim-photo-58.webp"),
]

CUSTOMERS = [
    ("James Mwangi", "0712345678", "retail", [("KDA 412M", "Toyota", "Fielder", 2015)]),
    ("Achieng Otieno", "0722118904", "retail", [("KCZ 908P", "Toyota", "Premio", 2013)]),
    ("Fatuma Hassan", "0733560221", "retail", [("KDE 220A", "Honda", "Fit", 2016)]),
    ("Kiprotich Langat", "0701993447", "retail", [("KDH 771T", "Toyota", "Prado", 2018)]),
    ("Wanjiru Kamau", "0745210336", "retail", [("KCU 515J", "Subaru", "Forester", 2014), ("KDG 090W", "Toyota", "Vitz", 2017)]),
    ("Brian Odhiambo", "0790664120", "retail", [("KMFD 233X", "Bajaj", "Boxer", 2021)]),
    ("Grace Njeri", "0711802559", "retail", [("KDB 337Q", "Volkswagen", "Golf", 2015)]),
    ("Swift Haulage Ltd", "0720400900", "fleet", [("KCQ 112B", "Mercedes-Benz", "Actros", 2016), ("KCX 840C", "Isuzu", "NPR", 2019), ("KDC 551D", "Toyota", "Hilux", 2020)]),
    ("Mutiso Agrovet", "0727331505", "fleet", [("KCR 640L", "Toyota", "Probox", 2015), ("KDF 302E", "Toyota", "Probox", 2019)]),
]

SERVICES = [
    ("PUN", "Puncture repair (plug)", 500, "per tyre", "Tyre position, repair type and charge"),
    ("PAT", "Puncture repair (internal patch)", 900, "per tyre", "Tyre position, repair type and charge"),
    ("FIT", "Tyre fitting", 300, "per tyre", "Tyres fitted, positions, old tyre disposal"),
    ("BAL", "Wheel balancing", 400, "per wheel", "Weights used per wheel"),
    ("ALN", "Wheel alignment (4-wheel)", 2500, "job", "Before/after toe and camber readings"),
    ("ROT", "Tyre rotation", 1000, "job", "Old and new tyre positions"),
    ("TUB", "Tube replacement", 500, "per tyre", "Tube size, parts and labour"),
    ("VAL", "Valve replacement", 250, "per valve", "Valve type, materials and labour"),
    ("INS", "Tyre inspection & report", 500, "job", "Tread depths, condition and recommendations"),
    ("RSA", "Emergency roadside assistance (Nairobi)", 3500, "call-out", "Location, dispatch time and technician"),
    ("SRV", "Minor service labour", 2500, "job", "Oil, filters and checks performed"),
    ("BRK", "Brake pad replacement labour", 1500, "axle", "Pads fitted and disc condition"),
]

TECHS = [("Peter Kamau", False), ("Joseph Mutua", False), ("Kevin Ouma", False), ("Samuel Kiptoo", False), ("Daniel Wekesa", True)]

SUPPLIERS = [
    ("Qingdao Roadmax Tyre Co.", "China", "USD", "Lily Zhang", "sales@roadmax.example", "New passenger and truck tyres", 42, True),
    ("Osaka Used Tyre Trading", "Japan", "JPY", "Kenji Sato", "export@osaka-tyre.example", "Grade (used) tyres", 38, False),
    ("Gulf Auto Spares FZE", "UAE", "USD", "Imran Qureshi", "orders@gulfspares.example", "Toyota & Nissan spare parts", 21, False),
    ("Pune Brake & Clutch Works", "India", "USD", "Anil Deshmukh", "export@punebrake.example", "Brake pads and clutch kits", 30, True),
]
FX = {"USD": D("129.30"), "JPY": D("0.8600"), "AED": D("35.20")}


class Command(BaseCommand):
    help = "Load demo data for the Express Services Auto Care Westlands platform"

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true")

    @transaction.atomic
    def handle(self, *args, reset=False, **kw):
        if reset:
            for m in [Feedback, Notification, Payment, Expense, JobEvent, JobPart, JobService, JobCard, OrderEvent, OrderItem, Quotation, Order,
                      ImportDocument, PurchaseOrderLine, PurchaseOrder, Supplier, StockMovement, StockLevel, Fitment, TyreInspection, Product,
                      VehicleModel, Vehicle, Customer, Service, Technician, Warehouse]:
                m.objects.all().delete()
        if Product.objects.exists():
            self.stdout.write("Data already present; use --reset to reload.")
            return
        rnd = random.Random(7)
        now = timezone.now()

        def ago(days, hour=None):
            d = timezone.localtime(now) - timedelta(days=days)
            return d.replace(hour=hour if hour is not None else rnd.randint(8, 17), minute=rnd.randint(0, 59), second=0, microsecond=0)

        whs = [Warehouse.objects.create(code=c, name=n, location=l, is_collection_point=cp) for c, n, l, cp in WAREHOUSES]
        vms = {}
        for k, size in VEHICLES.items():
            make, model = k.split(" ", 1)
            vms[k] = VehicleModel.objects.create(make=make, model=model, tyre_size=size)

        def put_stock(p, qtys):
            for w, q in zip(whs, qtys):
                StockLevel.objects.create(product=p, warehouse=w, quantity=q)

        for i, (cat, brand, pattern, size, ls, price, cost, st, x) in enumerate(TYRES):
            p = Product.objects.create(
                sku=f"TY-{101 + i}", kind="tyre", name=f"{brand} {pattern}", brand=brand, pattern=pattern, size=size, load_speed=ls,
                tyre_category=cat, price=price, cost=cost, reorder_level=10 if cat == "motorcycle" else 4,
                origin="imported", special_type=x.get("special", ""),
                dot_code=x.get("dot") or rnd.choice(["2226", "2626", "3026", "3426", "3826"]),
                warranty="14-day fitment warranty (grade tyre)" if cat == "grade" else "Manufacturer warranty against defects, 5 years from DOT date",
            )
            put_stock(p, st)
            if x.get("photo"):
                with open(Path(__file__).resolve().parents[2] / "seed_images" / x["photo"], "rb") as fh:
                    p.image.save(x["photo"], File(fh), save=True)
            if cat == "grade":
                tr = x["tr"]
                TyreInspection.objects.create(
                    product=p, grade=x["g"], tread_depth_mm=tr, tread_readings=[round(tr + d, 1) for d in (-0.4, 0.1, 0.2, -0.2)],
                    physical_condition=x["cond"], sidewall_condition=x["side"], repair_history=x["rep"], country_of_origin=x["org"],
                    status="passed", inspected_by="Daniel Wekesa", inspected_at=ago(10 + i),
                )
        for i, row in enumerate(PARTS):
            cat, name, brand, origin, pn, price, cost, st, fits = row[:9]
            p = Product.objects.create(sku=f"SP-{201 + i}", kind="part", name=name, brand=brand, origin=origin, part_number=pn, part_category=cat,
                                       price=price, cost=cost, universal_fit=fits == "*", reorder_level=5)
            put_stock(p, st)
            if len(row) > 9:
                with open(Path(__file__).resolve().parents[2] / "seed_images" / row[9], "rb") as fh:
                    p.image.save(row[9], File(fh), save=True)
            if fits != "*":
                for f in fits.split("|"):
                    *mm, years = f.split(" ")
                    y1, y2 = map(int, years.split("-"))
                    Fitment.objects.create(product=p, vehicle=vms[" ".join(mm)], year_from=y1, year_to=y2)

        services = {c: Service.objects.create(code=c, name=n, price=pr, unit=u, records=r) for c, n, pr, u, r in SERVICES}
        techs = [Technician.objects.create(name=n, is_supervisor=s, phone=f"07{rnd.randint(10000000, 99999999)}") for n, s in TECHS]
        workers = [t for t in techs if not t.is_supervisor]

        customers = []
        for name, phone, kind, vehicles in CUSTOMERS:
            c = Customer.objects.create(name=name, phone=phone, kind=kind)
            Customer.objects.filter(pk=c.pk).update(created_at=ago(rnd.randint(120, 400)))
            for reg, mk, md, yr in vehicles:
                Vehicle.objects.create(customer=c, registration=reg, make=mk, model=md, year=yr, mileage=rnd.randint(40, 180) * 1000)
            customers.append(c)
        walk_ins = [("Samuel Otieno", "0718220431"), ("Mercy Wambui", "0729771200"), ("Hassan Ali", "0740118765"), ("Peter Njoroge", "0757300982")]
        for n, ph in walk_ins:
            customers.append(Customer.objects.create(name=n, phone=ph))

        tyres = list(Product.objects.filter(kind="tyre"))
        parts = list(Product.objects.filter(kind="part").prefetch_related("fitments__vehicle"))

        def fits(p, v):
            return p.universal_fit or any(f.vehicle.make == v.make and f.vehicle.model == v.model for f in p.fitments.all())

        # ---- Historical orders (completed; stock already reflects them) ----
        n = 1001
        for i in range(48):
            day = int(30 - i * 30 / 48)
            c = rnd.choice(customers)
            v = c.vehicles.first()
            size = VEHICLES.get(f"{v.make} {v.model}") if v else None
            created = ago(day)
            method = rnd.choice(["mpesa"] * 6 + ["cash", "card", "bank", "bank"])
            delivery = rnd.random() < 0.45
            zone = rnd.choice(["cbd", "nairobi", "nairobi", "metro", "country"]) if delivery else ""
            fee = {"cbd": 300, "nairobi": 500, "metro": 900, "country": 1500}.get(zone, 0)
            o = Order.objects.create(number=f"ORD-{n:05d}", customer=c, fulfilment="delivery" if delivery else "collection", delivery_zone=zone,
                                     delivery_address="Sample address, Nairobi" if delivery else "", delivery_fee=fee,
                                     collection_warehouse=None if delivery else rnd.choice([whs[0], whs[2]]), payment_method=method,
                                     payment_status="paid", stock_state="deducted", created_at=created, channel=rnd.choice(["online", "online", "shop"]))
            n += 1
            pool = [t for t in tyres if t.size == size] or tyres
            if rnd.random() < 0.65:
                t = rnd.choice(pool)
                q = rnd.choice([2, 4, 6]) if t.tyre_category == "commercial" else rnd.choice([1, 2, 2, 4])
                OrderItem.objects.create(order=o, product=t, description=t.display_name, quantity=q, unit_price=t.price, unit_cost=t.cost)
            if rnd.random() < 0.5 or not o.items.exists():
                pp = [p for p in parts if v and fits(p, v)] or parts
                p = rnd.choice(pp)
                OrderItem.objects.create(order=o, product=p, description=p.display_name, quantity=rnd.choice([1, 1, 2]), unit_price=p.price, unit_cost=p.cost)
            flow = o.flow
            done = day > 2
            final = flow if done else flow[: rnd.randint(1, 3)]
            for k, s in enumerate(final):
                OrderEvent.objects.create(order=o, status=s, created_at=created + timedelta(hours=k * 5))
                if k == 0:
                    OrderEvent.objects.create(order=o, status="paid", note=f"Paid by {o.get_payment_method_display()}", created_at=created + timedelta(minutes=3))
            o.status = final[-1]
            o.completed_at = created + timedelta(hours=15) if done else None
            o.save()
            Payment.objects.create(order=o, method=method, amount=o.total, status="paid", reference=fake_receipt() if method == "mpesa" else f"{method.upper()}-{o.number}",
                                   phone=c.phone, created_at=created, paid_at=created + timedelta(minutes=3))
            if done and rnd.random() < 0.35:
                Feedback.objects.create(order=o, rating=rnd.choice([4, 5, 5, 5, 3]), comment=rnd.choice(["Fast delivery, tyres as described.", "Good price on the grade tyres.", "Collected in 20 minutes.", ""]), created_at=o.completed_at)

        # ---- Live orders awaiting action (stock reserved via services) ----
        live = [(customers[0], tyres[0], 4, "mpesa", "paid", "collection"), (customers[7], tyres[16], 6, "bank", "pending", "delivery"), (customers[2], parts[21], 1, "cash", "pending", "collection")]
        for c, p, q, m, ps, ful in live:
            o = Order.objects.create(number=f"ORD-{n:05d}", customer=c, fulfilment=ful, delivery_zone="metro" if ful == "delivery" else "",
                                     delivery_address="Swift Haulage yard, Athi River" if ful == "delivery" else "", delivery_fee=900 if ful == "delivery" else 0,
                                     collection_warehouse=None if ful == "delivery" else whs[0], payment_method=m, created_at=ago(0, 9))
            n += 1
            OrderItem.objects.create(order=o, product=p, description=p.display_name, quantity=q, unit_price=p.price, unit_cost=p.cost)
            stock.reserve(p, q, o.number, preferred=o.collection_warehouse)
            o.stock_state = "reserved"
            o.save()
            OrderEvent.objects.create(order=o, status="confirmed", note="Order placed online, stock reserved", created_at=o.created_at)
            pay = Payment.objects.create(order=o, method=m, amount=o.total, phone=c.phone, created_at=o.created_at)
            if ps == "paid":
                from finance.services import confirm_payment
                confirm_payment(pay, fake_receipt(), "M-Pesa payment")

        # ---- Workshop history ----
        combos = [[("PUN", 1)], [("FIT", 4), ("BAL", 4)], [("ALN", 1)], [("FIT", 2), ("BAL", 2), ("VAL", 2)], [("ROT", 1), ("BAL", 4)], [("INS", 1)], [("SRV", 1)], [("BRK", 1)], [("PAT", 1), ("BAL", 1)], [("TUB", 1)]]
        jn = 501
        for i in range(24):
            day = int(29 - i * 29 / 24)
            c = rnd.choice(customers[:9])
            v = rnd.choice(list(c.vehicles.all()))
            created = ago(day, rnd.randint(8, 13))
            combo = rnd.choice(combos)
            if v.make == "Bajaj":
                combo = rnd.choice([[("PUN", 1)], [("TUB", 1)]])
            j = JobCard.objects.create(number=f"JC-{jn:05d}", customer=c, vehicle=v, source=rnd.choice(["walk_in", "walk_in", "online"]), mileage=v.mileage,
                                       technician=rnd.choice(workers), status="closed", steps_done=8, qc_by="Daniel Wekesa", payment_status="paid",
                                       payment_method=rnd.choice(["mpesa", "mpesa", "cash", "card"]), parts_deducted=True, created_at=created,
                                       closed_at=created + timedelta(hours=rnd.randint(1, 5)), inspection_notes="Tyres checked, pressures set to placard.",
                                       alignment_results="Front toe before +4.2 mm, after +0.8 mm" if combo == [("ALN", 1)] else "",
                                       rotation_pattern="FL→RL, FR→RR, RL→FR, RR→FL" if combo[0][0] == "ROT" else "")
            jn += 1
            for code, q in combo:
                JobService.objects.create(job=j, service=services[code], quantity=q, unit_price=services[code].price)
            if combo == [("SRV", 1)]:
                for p in [x for x in parts if x.part_number in ("90915-YZZE1", "HX7-5W30-4")]:
                    JobPart.objects.create(job=j, product=p, quantity=1, unit_price=p.price, unit_cost=p.cost)
            for k, s in enumerate(JobCard.STEPS):
                JobEvent.objects.create(job=j, step=s, created_at=created + timedelta(minutes=20 * k), user="seed")
            Payment.objects.create(job=j, method=j.payment_method, amount=j.total, status="paid", reference=fake_receipt() if j.payment_method == "mpesa" else f"{j.payment_method.upper()}-{j.number}",
                                   created_at=j.closed_at, paid_at=j.closed_at)
            if rnd.random() < 0.4:
                Feedback.objects.create(job=j, rating=rnd.choice([5, 5, 4, 4, 3]), comment=rnd.choice(["Quick puncture fix.", "Alignment sorted the pulling.", "Friendly technicians.", ""]), created_at=j.closed_at)

        # ---- Open job cards at different steps ----
        open_jobs = [
            (customers[4], "KCU 515J", 0, "online", [("ALN", 1), ("BAL", 4)], "Booked for tomorrow 10:00", ""),
            (customers[1], "KCZ 908P", 2, "walk_in", [], "Car pulls to the left", ""),
            (customers[6], "KDB 337Q", 3, "walk_in", [("FIT", 2), ("BAL", 2), ("ALN", 1)], "Front tyres worn on inner edge", ""),
            (customers[3], "KDH 771T", 5, "walk_in", [("ROT", 1), ("BAL", 4)], "", ""),
            (customers[8], "KCR 640L", 6, "walk_in", [("PUN", 1), ("VAL", 1)], "", ""),
            (customers[7], "KCX 840C", 4, "roadside", [("RSA", 1), ("PUN", 1)], "Flat tyre on Mombasa Rd", "Mombasa Rd, outbound, near Gateway Mall"),
        ]
        for c, reg, done, src, combo, notes, loc in open_jobs:
            v = c.vehicles.get(registration=reg)
            created = ago(0, 8) if done else ago(-1, 10)
            j = JobCard.objects.create(number=f"JC-{jn:05d}", customer=c, vehicle=v, source=src, mileage=v.mileage if done else None, steps_done=done,
                                       customer_notes=notes, roadside_location=loc, created_at=ago(0, 8), scheduled_for=created if src == "online" else None,
                                       technician=workers[jn % len(workers)] if done >= 5 else None,
                                       inspection_notes="Inner-edge wear on both fronts, 2.1 mm and 2.4 mm. Recommend replace + alignment." if done >= 2 else "",
                                       tread_readings={"FL": 2.1, "FR": 2.4, "RL": 5.8, "RR": 5.6} if done >= 2 else {})
            jn += 1
            for code, q in combo:
                JobService.objects.create(job=j, service=services[code], quantity=q, unit_price=services[code].price)
            if reg == "KDB 337Q":
                t = next(t for t in tyres if t.size == "205/55R16" and t.tyre_category == "new")
                JobPart.objects.create(job=j, product=t, quantity=2, unit_price=t.price, unit_cost=t.cost)
            JobEvent.objects.create(job=j, step="Booked", note={"online": "Booked online", "roadside": "Roadside call received"}.get(src, "Walk-in"), created_at=j.created_at)
            for k in range(done):
                JobEvent.objects.create(job=j, step=JobCard.STEPS[k], created_at=j.created_at + timedelta(minutes=15 * (k + 1)), user="seed")

        # ---- Quotations ----
        qs = [(customers[0], "Toyota Fielder 2015", "Rear windscreen, genuine or OEM", "pending", None),
              (customers[7], "Isuzu NPR 2019", "Gearbox mounting and propeller shaft centre bearing", "quoted", 7800),
              (customers[3], "Toyota Prado 2018", "4 x 265/65R17 BFGoodrich KO2 fitted and aligned", "accepted", 128500)]
        for k, (c, veh, req, st, amt) in enumerate(qs):
            Quotation.objects.create(number=f"QT-{1001 + k:05d}", customer=c, vehicle=veh, request=req, status=st, amount=amt, created_at=ago(2 - k),
                                     response="Available in 3 days from Gulf Auto Spares." if amt else "", responded_at=ago(1) if amt else None)

        # ---- Suppliers & imports ----
        sups = [Supplier.objects.create(name=n_, country=c_, currency=cur, contact_person=p_, email=e_, supplies=s_, lead_time_days=lt, is_manufacturer=m_)
                for n_, c_, cur, p_, e_, s_, lt, m_ in SUPPLIERS]
        by_sku = {p.sku: p for p in Product.objects.all()}

        def po(num, sup, stage, ship, eta_days, lines, charges, created_days, vessel="", container=""):
            o = PurchaseOrder.objects.create(number=num, supplier=sup, currency=sup.currency, exchange_rate=FX[sup.currency], stage=stage, shipping_status=ship,
                                             eta=(timezone.localdate() + timedelta(days=eta_days)) if eta_days is not None else None, vessel=vessel, container_number=container,
                                             warehouse=whs[1], created_at=ago(created_days), **charges)
            for sku, q, u in lines:
                PurchaseOrderLine.objects.create(po=o, product=by_sku[sku], quantity=q, unit_price_fx=u, received_qty=q if stage >= 4 else None)
            if stage >= 2:
                for kind, _ in ImportDocument.KINDS:
                    ImportDocument.objects.create(po=o, kind=kind, received=stage >= 3 or kind in ("commercial_invoice", "packing_list"), reference=f"{kind[:3].upper()}-{num[-3:]}")
            return o

        p12 = po("PO-2026-012", sups[1], 5, "delivered", -12, [("TY-110", 120, 2600), ("TY-111", 80, 2300), ("TY-112", 100, 1900)],
                 dict(freight_kes=310000, insurance_kes=18000, port_charges_kes=42000, clearing_kes=55000, transport_kes=24000), 48, "MSC Ayala", "MSCU 448120-6")
        p12.posted_at = ago(12)
        p12.save()
        po("PO-2026-013", sups[2], 3, "customs", -1, [("SP-203", 100, 9.5), ("SP-211", 400, 2.1), ("SP-206", 40, 22)],
           dict(freight_kes=95000, insurance_kes=6500, port_charges_kes=18000, clearing_kes=35000, transport_kes=12000), 26, "Maersk Kensington", "MSKU 784512-3")
        po("PO-2026-014", sups[0], 3, "at_sea", 15, [("TY-106", 200, 22), ("TY-117", 40, 165), ("TY-119", 60, 52)],
           dict(freight_kes=420000, insurance_kes=22000, port_charges_kes=60000, clearing_kes=70000, transport_kes=30000), 20, "CMA CGM Tage", "CMAU 553901-2")
        po("PO-2026-015", sups[3], 1, "awaiting", None, [("SP-224", 30, 48), ("SP-203", 60, 8)], {}, 1)

        # ---- Expenses ----
        today = timezone.localdate()
        month_start = today.replace(day=1)
        prev = (month_start - timedelta(days=1)).replace(day=1)
        exps = [(prev, "rent", "Shop & warehouse rent", 180000, "bank"), (month_start, "rent", "Shop & warehouse rent", 180000, "bank"),
                (month_start - timedelta(days=1), "salaries", "Staff salaries (9 staff)", 420000, "bank"),
                (today - timedelta(days=20), "utilities", "Electricity, workshop & shop", 18400, "mpesa"), (today - timedelta(days=18), "utilities", "Water", 3200, "mpesa"),
                (today - timedelta(days=15), "internet", "Fibre internet & phones", 6500, "mpesa"), (today - timedelta(days=12), "marketing", "Social media ads", 12000, "card"),
                (today - timedelta(days=9), "disposal", "Scrap tyre collection (NEMA licensed)", 4000, "cash"), (today - timedelta(days=7), "consumables", "Patches, valves, wheel weights", 9600, "mpesa"),
                (today - timedelta(days=3), "bank_charges", "M-Pesa paybill charges", 5800, "mpesa"), (today - timedelta(days=25), "licences", "County single business permit", 15000, "bank")]
        for d in range(0, 30, 4):
            exps.append((today - timedelta(days=d), "fuel", "Delivery van fuel", rnd.choice([4000, 5500, 6500, 8000]), "mpesa"))
        for d, cat, desc, amt, m in exps:
            Expense.objects.create(date=d, category=cat, description=desc, amount=amt, method=m)

        User = get_user_model()
        if not User.objects.filter(username="admin").exists():
            User.objects.create_superuser("admin", "", "admin12345")
            self.stdout.write("Created superuser admin / admin12345 (development only, change it).")
        self.stdout.write(self.style.SUCCESS(f"Seeded {Product.objects.count()} products, {Order.objects.count()} orders, {JobCard.objects.count()} job cards, {PurchaseOrder.objects.count()} purchase orders."))
