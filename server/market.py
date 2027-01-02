"""FrescoKart marketplace pilot: food from shops near the customer, one basket, one rider.

Three phone web apps use this module:
  /market/   customers browse shops, fill one basket from several shops, pay the rider on delivery and follow the order
  /partner/  shop owners take orders, pack and weigh, and set today's prices
  /rider/    riders go online, take a job, pick up from each shop and deliver with the customer's code

JSON routes, all under /api/m/ (on Vercel they reach api/market.py through a rewrite):
  public  GET catalog, POST orders, GET order?id=&t=, POST order-cancel
  login   POST login {role: "shop" | "rider", phone, pin}
  shop    GET shop/me, GET shop/orders, POST shop/order, POST shop/open, GET shop/items, POST shop/items, GET shop/money
  timer   GET tick  (Authorization: Bearer CRON_SECRET) sends the alerts for shops that do not answer, see unanswered()
  rider   GET rider/me, POST rider/online, GET rider/jobs, POST rider/job, GET rider/money
The admin page /admin/market (same password as /admin) adds shops and riders, can follow or cancel any order, and
records the money: payouts to shops and riders, cash handed in by riders, and UPI payments seen in the bank.

The fees and the rider pay below are pilot examples. Change them with the FK_M_* settings, not in the code.
UPI at the door needs FK_M_UPI_ID (FrescoKart's UPI ID) and, optionally, FK_M_UPI_NAME. Without an ID, customers can
only choose cash. The QR picture needs the segno package; without it the rider sees the UPI ID and the amount.
This module never imports server.app: app.py passes itself in as `core`, so a script run and a Vercel import
share one set of settings.
"""
import hashlib
import hmac
import html
import json
import os
import re
import secrets
import time
from contextlib import closing
from datetime import datetime, timedelta, timezone
from urllib.parse import quote, urlencode


def _num(name, default):
    try:
        return float(os.environ.get(name, "") or default)
    except ValueError:
        return float(default)


DELIVERY_FEE = _num("FK_M_DELIVERY_FEE", 30)       # one shop
EXTRA_SHOP_FEE = _num("FK_M_EXTRA_SHOP_FEE", 10)   # each extra shop in the same order
FREE_DELIVERY_OVER = _num("FK_M_FREE_OVER", 1599)  # basket value that makes delivery free
SHOP_FEE_PCT = _num("FK_M_SHOP_FEE_PCT", 10)       # FrescoKart's share of each shop's sales
FREE_DAYS = int(_num("FK_M_FREE_DAYS", 30))        # a new shop pays no fee for this many days, counted from its first order
ANSWER_SECS = max(20, int(_num("FK_M_ANSWER_SECS", 120)))  # a shop that has not answered by then sets off a Telegram to the owner
RIDER_TRIP_PAY = _num("FK_M_RIDER_TRIP", 40)
RIDER_EXTRA_PICKUP = _num("FK_M_RIDER_EXTRA", 10)
AREAS = [a.strip() for a in (os.environ.get("FK_M_AREAS") or "Edappally,Palarivattom,Kaloor").split(",") if a.strip()]
KINDS = ("fish", "meat", "veg", "grocery")
UNITS = ("kg", "each", "pack", "bunch")
READY_MINS = (10, 15, 20, 30)
MAX_TIP = 500                                      # the largest tip the app takes; every rupee of it is the rider's
REJECT_REASONS = ("An item is out of stock", "Too busy right now", "Closing soon")
LIMIT_ORDERS = int(os.environ.get("FK_M_LIMIT_ORDERS", "12"))   # new orders per visitor per hour
LIMIT_STATUS = int(os.environ.get("FK_M_LIMIT_STATUS", "900"))  # live-order checks per visitor per hour
IST = timezone(timedelta(hours=5, minutes=30))
TOKEN_DAYS = 30
UPI_ID = os.environ.get("FK_M_UPI_ID", "").strip()
if not re.fullmatch(r"[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}", UPI_ID):
    UPI_ID = ""  # a mistyped ID must not reach a customer's payment app
UPI_NAME = os.environ.get("FK_M_UPI_NAME", "").strip() or "FrescoKart"

SCHEMA_SQLITE = """
CREATE TABLE IF NOT EXISTS m_shops(
  id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, area TEXT NOT NULL,
  address TEXT, phone TEXT NOT NULL UNIQUE, pin_hash TEXT NOT NULL, is_open INTEGER NOT NULL DEFAULT 0,
  fee_pct REAL NOT NULL DEFAULT 10, min_order REAL NOT NULL DEFAULT 0, fssai TEXT,
  active INTEGER NOT NULL DEFAULT 1, demo INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS m_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id INTEGER NOT NULL, name TEXT NOT NULL, local_name TEXT, section TEXT,
  unit TEXT NOT NULL, price REAL NOT NULL, in_stock INTEGER NOT NULL DEFAULT 1, cuts TEXT, img TEXT,
  sort INTEGER NOT NULL DEFAULT 0, updated_at TEXT);
CREATE INDEX IF NOT EXISTS m_items_shop ON m_items(shop_id);
CREATE TABLE IF NOT EXISTS m_riders(
  id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL, online INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, demo INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS m_orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, status TEXT NOT NULL,
  name TEXT, phone TEXT NOT NULL, area TEXT NOT NULL, address TEXT NOT NULL, notes TEXT, pay_mode TEXT NOT NULL,
  subtotal REAL NOT NULL, delivery_fee REAL NOT NULL, total REAL NOT NULL, rider_id INTEGER, rider_pay REAL,
  code TEXT NOT NULL, cancel_reason TEXT, delivered_at TEXT, cash_collected REAL, ip_hash TEXT, ua TEXT,
  demo INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS m_orders_status ON m_orders(status);
CREATE INDEX IF NOT EXISTS m_orders_rider ON m_orders(rider_id);
CREATE TABLE IF NOT EXISTS m_order_shops(
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL, shop_id INTEGER NOT NULL, status TEXT NOT NULL,
  ready_mins INTEGER, pin TEXT NOT NULL, subtotal REAL NOT NULL, packed_total REAL, reject_reason TEXT,
  accepted_at TEXT, ready_at TEXT, picked_at TEXT);
CREATE INDEX IF NOT EXISTS m_os_order ON m_order_shops(order_id);
CREATE INDEX IF NOT EXISTS m_os_shop ON m_order_shops(shop_id, status);
CREATE TABLE IF NOT EXISTS m_order_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL, shop_id INTEGER NOT NULL, item_id INTEGER,
  name TEXT NOT NULL, local_name TEXT, unit TEXT NOT NULL, qty REAL NOT NULL, price REAL NOT NULL, cut TEXT,
  line REAL NOT NULL, packed_qty REAL, is_out INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS m_oi_order ON m_order_items(order_id);
CREATE TABLE IF NOT EXISTS m_money(
  id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, party TEXT NOT NULL, party_id INTEGER NOT NULL,
  kind TEXT NOT NULL, order_id INTEGER, amount REAL NOT NULL, gross REAL, fee REAL, ref TEXT, checked_at TEXT,
  void_at TEXT, demo INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS m_money_once ON m_money(kind, party, party_id, order_id);
CREATE INDEX IF NOT EXISTS m_money_party ON m_money(party, party_id);
CREATE TABLE IF NOT EXISTS m_tips(order_id INTEGER PRIMARY KEY, amount REAL NOT NULL);
CREATE TABLE IF NOT EXISTS m_terms(shop_id INTEGER PRIMARY KEY, free_days INTEGER NOT NULL, free_from TEXT);
CREATE TABLE IF NOT EXISTS m_alerts(
  order_id INTEGER NOT NULL, shop_id INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, tried_at TEXT, sent_at TEXT,
  PRIMARY KEY(order_id, shop_id));
"""
SCHEMA_PG = SCHEMA_SQLITE.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "BIGSERIAL PRIMARY KEY").replace(" REAL", " DOUBLE PRECISION")
TABLES = ("m_shops", "m_items", "m_riders", "m_orders", "m_order_shops", "m_order_items", "m_money", "m_tips", "m_terms", "m_alerts")

# Starting items for a new shop, by kind. Shops change prices and add their own items in the partner app.
# The fish carry their photo here; other items find one through photo_for() below, by name.
STARTER = {
    "fish": [
        ("Seer fish", "Neymeen", "Fish", "kg", 1080, ["Curry cut", "Fry slices", "Whole, cleaned"], "/img/seer.webp"),
        ("Mackerel", "Ayala", "Fish", "kg", 240, ["Whole, cleaned", "Curry cut", "Fry cut"], "/img/mackerel.webp"),
        ("Sardine", "Mathi", "Fish", "kg", 180, ["Whole, cleaned", "Head off"], "/img/sardine.webp"),
        ("Pomfret", "Avoli", "Fish", "kg", 860, ["Whole, cleaned", "Curry cut", "Fry cut"], "/img/pomfret.webp"),
        ("Pearl spot", "Karimeen", "Fish", "kg", 700, ["Whole, cleaned", "Scored for fry"], "/img/karimeen.webp"),
        ("Tuna", "Choora", "Fish", "kg", 320, ["Curry cut", "Steaks"], "/img/tuna.webp"),
        ("Prawns, medium", "Chemmeen", "Prawns and squid", "kg", 520, ["Cleaned and deveined", "Whole"], "/img/prawns.webp"),
        ("Squid", "Koonthal", "Prawns and squid", "kg", 400, ["Rings", "Cleaned, whole"], "/img/squid.webp"),
        ("Crab", "Njandu", "Prawns and squid", "kg", 560, ["Cleaned, halved", "Whole"], "/img/crab.webp"),
    ],
    "meat": [
        ("Chicken, curry cut", "Kozhi", "Chicken", "kg", 260, ["Small pieces", "Large pieces"], None),
        ("Chicken, boneless", "Kozhi", "Chicken", "kg", 380, ["Cubes", "Strips"], None),
        ("Mutton, curry cut", "Aadu", "Mutton", "kg", 900, ["Small pieces", "Large pieces"], None),
        ("Eggs, 12", "Mutta", "Eggs", "pack", 84, [], None),
    ],
    "veg": [
        ("Tomato", "Thakkali", "Vegetables", "kg", 40, [], None),
        ("Shallots", "Cheriya ulli", "Vegetables", "kg", 90, [], None),
        ("Onion", "Savala", "Vegetables", "kg", 45, [], None),
        ("Green chilli, 100 g", "Pacha mulaku", "Vegetables", "pack", 10, [], None),
        ("Ginger, 100 g", "Inji", "Vegetables", "pack", 16, [], None),
        ("Coriander leaves", "Malli ila", "Leaves", "bunch", 10, [], None),
        ("Curry leaves", "Kariveppila", "Leaves", "bunch", 5, [], None),
        ("Coconut", "Thenga", "Fruits and coconut", "each", 45, [], None),
        ("Nendran banana", "Ethappazham", "Fruits and coconut", "kg", 70, [], None),
    ],
    "grocery": [
        ("Matta rice, 5 kg", "Kuthari", "Rice and oil", "pack", 340, [], None),
        ("Coconut oil, 1 litre", "Velichenna", "Rice and oil", "pack", 220, [], None),
        ("Fish masala, 100 g", "Meen masala", "Masalas", "pack", 48, [], None),
        ("Chilli powder, 250 g", "Mulaku podi", "Masalas", "pack", 90, [], None),
        ("Turmeric powder, 100 g", "Manjal podi", "Masalas", "pack", 30, [], None),
        ("Tea powder, 250 g", "Chaya podi", "Everyday", "pack", 130, [], None),
    ],
}

DEMO_SHOPS = [
    ("Sea Pearl Fish Mart (demo)", "fish", "Edappally", "Stall 14, Edappally market", "+919000000001"),
    ("Green Leaf Vegetables (demo)", "veg", "Edappally", "Near the market gate, Edappally", "+919000000002"),
    ("Fresh Cuts Meat and Chicken (demo)", "meat", "Palarivattom", "Palarivattom junction", "+919000000003"),
    ("Mariya Stores (demo)", "grocery", "Kaloor", "Kaloor stadium road", "+919000000004"),
]
DEMO_RIDER = ("Arun (demo)", "+919000000009")
DEMO_PIN = "1234"


# ---------------------------------------------------------------- small helpers

def money(x):
    return round(float(x) + 1e-9, 2)


def rupees(x):
    """Whole rupees, halves rounded up, so nobody hands over paise."""
    return float(int(float(x) + 0.5 + 1e-9))


def pin_hash(pin):
    salt = secrets.token_hex(8)
    return "p1$%s$%s" % (salt, hashlib.pbkdf2_hmac("sha256", pin.encode(), salt.encode(), 60000).hex())


def pin_ok(pin, stored):
    try:
        _, salt, digest = (stored or "").split("$")
    except ValueError:
        return False
    return hmac.compare_digest(hashlib.pbkdf2_hmac("sha256", pin.encode(), salt.encode(), 60000).hex(), digest)


def valid_pin(pin):
    return isinstance(pin, str) and re.fullmatch(r"\d{4,6}", pin) is not None


def ref_of(oid):
    return "FM-%06d" % oid


def order_token(core, oid):
    return hmac.new(core.secret().encode(), ("morder:%d" % oid).encode(), hashlib.sha256).hexdigest()[:24]


def make_token(core, role, uid, stored_hash):
    exp = int(time.time()) + TOKEN_DAYS * 86400
    body = "%s.%d.%d" % (role, uid, exp)
    # The stored PIN hash is part of the signature, so a new PIN logs out every phone that used the old one.
    sig = hmac.new(core.secret().encode(), (body + "." + stored_hash[-16:]).encode(), hashlib.sha256).hexdigest()[:32]
    return body + "." + sig


def read_token(core, c, token, role):
    parts = (token or "").split(".")
    if len(parts) != 4 or parts[0] != role or not parts[1].isdigit() or not parts[2].isdigit():
        return None
    if int(parts[2]) < time.time():
        return None
    table = "m_shops" if role == "shop" else "m_riders"
    row = c.execute("SELECT * FROM %s WHERE id=? AND active=1" % table, (int(parts[1]),)).fetchone()
    if not row:
        return None
    body = ".".join(parts[:3])
    want = hmac.new(core.secret().encode(), (body + "." + row["pin_hash"][-16:]).encode(), hashlib.sha256).hexdigest()[:32]
    return row if hmac.compare_digest(want.encode(), parts[3].encode()) else None


def today_start_utc():
    start = datetime.now(IST).replace(hour=0, minute=0, second=0, microsecond=0)
    return start.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def ago_utc(seconds):
    return (datetime.now(timezone.utc) - timedelta(seconds=seconds)).strftime("%Y-%m-%dT%H:%M:%SZ")


def bad(code, message):
    return 400, {"ok": False, "error": code, "message": message}


def tip_of(c, oid):
    row = c.execute("SELECT amount FROM m_tips WHERE order_id=?", (oid,)).fetchone()
    return money(row[0]) if row else 0


def delivery_fee_for(subtotal, shop_count):
    if shop_count <= 0:
        return 0.0
    if subtotal >= FREE_DELIVERY_OVER:
        return 0.0
    return money(DELIVERY_FEE + EXTRA_SHOP_FEE * (shop_count - 1))


def qty_ok(unit, qty):
    if unit == "kg":
        return 0.25 <= qty <= 10 and abs(qty * 4 - round(qty * 4)) < 1e-6
    return 1 <= qty <= 20 and abs(qty - round(qty)) < 1e-6


# A photo in web/img for an item that has none, matched on its English or Malayalam name, so the items a shop
# types in itself ("Chicken", "Thakkali") get a picture too. First match wins: specific words come before broad ones.
PHOTOS = tuple((re.compile(p), "/img/" + f + ".webp") for p, f in (
    (r"(chicken|kozhi).*bone ?less|bone ?less.*(chicken|kozhi)", "chicken-boneless"),
    (r"chicken|kozhi", "chicken-curry-cut"),
    (r"mutton|goat|\baadu\b|lamb", "mutton-curry-cut"),
    (r"\beggs?\b|mutta", "eggs"),
    (r"tomato|thakkali", "tomato"),
    (r"shallot|cheriya ?ulli|small onion|kunjulli", "shallots"),
    (r"onion|savala|sabola", "onion"),
    (r"chill?i powder|chili powder|mulaku ?podi", "chilli-powder"),
    (r"turmeric|manjal", "turmeric-powder"),
    (r"green chill?i|pacha ?mulaku", "green-chilli"),
    (r"ginger|\binji\b|garlic|vel(l|lu|uth)ulli", "ginger-garlic"),
    (r"coriander leaves|malli ?ila|cilantro", "coriander"),
    (r"curry leaves|kariveppil", "curry-leaves"),
    (r"\bmint\b|pudina|puthina", "mint"),
    (r"coconut oil|velichenna", "coconut-oil"),
    (r"coconut|thenga|nalikeram", "coconut"),
    (r"banana|nendran|ethappazham|ethakka", "nendran-banana"),
    (r"raw mango|pacha ?manga|\bmaa?nga\b", "raw-mango"),
    (r"matta|kuthari|red rice", "matta-rice"),
))


MADE = re.compile(r"masala|powder|podi|paste|pickle|achar|sauce|milk|stock|cube|chips|\boil\b")  # "Chicken masala" is a spice
MADE_OK = ("/img/chilli-powder.webp", "/img/turmeric-powder.webp", "/img/coconut-oil.webp")


def photo_for(name, local=""):
    text = ((name or "") + " " + (local or "")).lower()
    made = MADE.search(text)
    for pattern, path in PHOTOS:
        if pattern.search(text) and (not made or path in MADE_OK):
            return path
    return ""


def item_dict(r):
    return {"id": r["id"], "name": r["name"], "local": r["local_name"] or "", "section": r["section"] or "",
            "unit": r["unit"], "price": money(r["price"]), "in_stock": bool(r["in_stock"]),
            "cuts": json.loads(r["cuts"] or "[]"), "img": r["img"] or photo_for(r["name"], r["local_name"])}


def add_items(c, core, shop_id, kind):
    for i, (name, local, section, unit, price, cuts, img) in enumerate(STARTER.get(kind, [])):
        c.execute("INSERT INTO m_items(shop_id,name,local_name,section,unit,price,in_stock,cuts,img,sort,updated_at)"
                  " VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                  (shop_id, name, local, section, unit, price, 1, json.dumps(cuts), img, i, core.now_iso()))


# ---------------------------------------------------------------- order state

def recompute(c, core, oid):
    """Work out the order's status and totals from its shops. Call after any shop or rider change."""
    o = c.execute("SELECT * FROM m_orders WHERE id=?", (oid,)).fetchone()
    if not o or o["status"] in ("delivered", "cancelled"):
        return
    shops = c.execute("SELECT * FROM m_order_shops WHERE order_id=?", (oid,)).fetchall()
    live = [s for s in shops if s["status"] != "rejected"]
    reason = None
    if not live:
        status, reason = "cancelled", "The shops could not take this order"
    elif any(s["status"] == "new" for s in live):
        status = "placed"
    elif all(s["status"] == "picked" for s in live):
        status = "picked"
    elif all(s["status"] in ("ready", "picked") for s in live):
        status = "ready"
    else:
        status = "accepted"
    goods = money(sum(s["packed_total"] if s["packed_total"] is not None else s["subtotal"] for s in live))
    fee = delivery_fee_for(money(sum(s["subtotal"] for s in live)), len(live))
    pay = money(RIDER_TRIP_PAY + RIDER_EXTRA_PICKUP * max(0, len(live) - 1)) if live else 0
    c.execute("UPDATE m_orders SET status=?, cancel_reason=COALESCE(?, cancel_reason), subtotal=?, delivery_fee=?, total=?,"
              " rider_pay=?, updated_at=? WHERE id=?",
              (status, reason, goods, fee, money(goods + fee + tip_of(c, oid)), pay, core.now_iso(), oid))


def order_detail(c, oid, viewer):
    """The order as one viewer may see it: 'customer', 'rider' or 'admin'."""
    o = c.execute("SELECT * FROM m_orders WHERE id=?", (oid,)).fetchone()
    if not o:
        return None
    shops = c.execute("SELECT os.*, s.name AS shop_name, s.address AS shop_address, s.phone AS shop_phone, s.area AS shop_area,"
                      " s.kind AS shop_kind FROM m_order_shops os JOIN m_shops s ON s.id=os.shop_id WHERE os.order_id=? ORDER BY os.id",
                      (oid,)).fetchall()
    items = c.execute("SELECT oi.*, i.img AS img FROM m_order_items oi LEFT JOIN m_items i ON i.id=oi.item_id"
                      " WHERE oi.order_id=? ORDER BY oi.id", (oid,)).fetchall()
    rider = None
    if o["rider_id"]:
        r = c.execute("SELECT id, name, phone FROM m_riders WHERE id=?", (o["rider_id"],)).fetchone()
        if r:
            rider = {"name": r["name"], "phone": r["phone"]}
    out_shops = []
    for s in shops:
        lines = []
        for it in items:
            if it["shop_id"] != s["shop_id"]:
                continue
            lines.append({"id": it["id"], "name": it["name"], "local": it["local_name"] or "", "unit": it["unit"],
                          "qty": it["qty"], "price": money(it["price"]), "cut": it["cut"] or "", "line": money(it["line"]),
                          "packed": it["packed_qty"], "out": bool(it["is_out"]), "img": it["img"] or photo_for(it["name"], it["local_name"])})
        entry = {"shop_id": s["shop_id"], "name": s["shop_name"], "kind": s["shop_kind"], "status": s["status"],
                 "ready_mins": s["ready_mins"], "accepted_at": s["accepted_at"], "ready_at": s["ready_at"], "picked_at": s["picked_at"],
                 "subtotal": money(s["subtotal"]), "packed_total": None if s["packed_total"] is None else money(s["packed_total"]),
                 "reject_reason": s["reject_reason"] or "", "items": lines}
        if viewer in ("rider", "admin"):
            entry.update(address=s["shop_address"] or "", area=s["shop_area"], phone=s["shop_phone"], pin=s["pin"])
        out_shops.append(entry)
    d = {"id": oid, "ref": ref_of(oid), "status": o["status"], "created_at": o["created_at"], "updated_at": o["updated_at"],
         "area": o["area"], "pay_mode": o["pay_mode"], "subtotal": money(o["subtotal"]), "delivery_fee": money(o["delivery_fee"]),
         "tip": tip_of(c, oid), "total": money(o["total"]), "cancel_reason": o["cancel_reason"] or "", "delivered_at": o["delivered_at"],
         "rider": rider, "shops": out_shops}
    if viewer == "customer":
        d.update(code=o["code"], can_cancel=o["status"] == "placed" and not any(s["status"] != "new" for s in shops))
    if viewer in ("rider", "admin"):
        d.update(name=o["name"] or "", phone=o["phone"], address=o["address"], notes=o["notes"] or "", rider_pay=money(o["rider_pay"] or 0))
    if viewer == "admin":
        d.update(code=o["code"], rider_id=o["rider_id"], demo=bool(o["demo"]))
    return d


# ---------------------------------------------------------------- the shop's fee
#
# A new shop pays nothing for its first FREE_DAYS days, then its normal fee (m_shops.fee_pct). The days start with the first order
# a rider collects, not on the day it joined, so a shop that waits a week for its first order loses none of them. Day 1 is the day
# of that order in India, and the fee starts at midnight after the last free day. A shop with no row in m_terms always pays its fee.

def _ist_date(iso):
    return datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).astimezone(IST).date()


def terms_of(c, shop_id):
    return c.execute("SELECT * FROM m_terms WHERE shop_id=?", (shop_id,)).fetchone()


def set_terms(c, shop_id, days):
    c.execute("INSERT INTO m_terms(shop_id,free_days) VALUES(?,?) ON CONFLICT(shop_id) DO UPDATE SET free_days=excluded.free_days", (shop_id, days))


def is_free(terms, at):
    return bool(terms and terms["free_days"] > 0 and (not terms["free_from"] or (_ist_date(at) - _ist_date(terms["free_from"])).days < terms["free_days"]))


def fee_on(terms, pct, at):
    """The fee, in percent, on a sale at this moment (a UTC time)."""
    return 0.0 if is_free(terms, at) else pct


def fee_view(core, terms, pct):
    """What the shop and the admin see: the fee now, the fee after the free days, and the last free day once they have started."""
    free = is_free(terms, core.now_iso())
    last = (_ist_date(terms["free_from"]) + timedelta(days=terms["free_days"] - 1)).isoformat() if terms and terms["free_from"] and terms["free_days"] > 0 else ""
    return {"now": 0.0 if free else pct, "after": pct, "free": free, "days": terms["free_days"] if terms else 0, "last": last}


# ---------------------------------------------------------------- a shop that does not answer

SWEEP_SECS = 10  # look for silent shops at most this often in one process
_swept = 0.0


def unanswered(core):
    """Telegram the owner, once, about each shop that has left an order unanswered for ANSWER_SECS. Returns how many were sent.

    Nothing on the server runs by itself, so the apps drive this: it is called whenever a customer, shop or rider app asks for
    news (every 8 seconds or so), when the admin page opens, and by /api/m/tick, which a timer can call every minute.
    The message has no customer details, only the shop, the order number and the amount. It never raises: a failed alert
    must not break the page that happened to trigger it."""
    global _swept
    dm = core.demand
    if not dm.TG_TOKEN or time.time() - _swept < SWEEP_SECS:
        return 0
    _swept = time.time()
    try:
        due = []
        with closing(core.db()) as c:
            rows = c.execute("SELECT os.order_id, os.shop_id, os.subtotal, o.created_at, s.name, s.phone,"
                             " (SELECT COUNT(*) FROM m_order_items i WHERE i.order_id=os.order_id AND i.shop_id=os.shop_id) AS n"
                             " FROM m_order_shops os JOIN m_orders o ON o.id=os.order_id JOIN m_shops s ON s.id=os.shop_id"
                             " LEFT JOIN m_alerts a ON a.order_id=os.order_id AND a.shop_id=os.shop_id"
                             " WHERE os.status='new' AND o.status NOT IN ('cancelled','delivered') AND o.created_at<=? AND o.created_at>=?"
                             " AND a.sent_at IS NULL AND COALESCE(a.tries,0)<5 ORDER BY os.id LIMIT 10",
                             (ago_utc(ANSWER_SECS), ago_utc(3 * 3600))).fetchall()
            chat = dm._tg_chat(dm.settings(c)) if rows else ""
            for r in rows if chat else ():
                key, now = (r["order_id"], r["shop_id"]), core.now_iso()
                c.execute("INSERT INTO m_alerts(order_id,shop_id) VALUES(?,?) ON CONFLICT DO NOTHING", key)
                # whoever moves tried_at sends it, so two requests at the same moment send one message; a failed one is tried again in a minute
                if c.execute("UPDATE m_alerts SET tries=tries+1, tried_at=? WHERE order_id=? AND shop_id=? AND sent_at IS NULL AND (tried_at IS NULL OR tried_at<=?)",
                             (now,) + key + (ago_utc(60),)).rowcount:
                    due.append(r)
            c.commit()
        sent = 0
        for r in due:
            mins = max(1, int((datetime.now(timezone.utc) - datetime.strptime(r["created_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)).total_seconds() // 60))
            text = "No answer from %s\nOrder %s has waited %d %s. Rs %s, %d %s.\nCall the shop: %s" % (
                r["name"], ref_of(r["order_id"]), mins, "minute" if mins == 1 else "minutes", "{:,.0f}".format(r["subtotal"]),
                r["n"], "item" if r["n"] == 1 else "items", r["phone"])
            if not dm.tg_send(core, chat, text, wait=True):
                break  # Telegram is not answering; the page that asked must not wait for the rest. All are tried again in a minute
            sent += 1
            with closing(core.db()) as c:
                c.execute("UPDATE m_alerts SET sent_at=? WHERE order_id=? AND shop_id=?", (core.now_iso(), r["order_id"], r["shop_id"]))
                c.commit()
        return sent
    except Exception:
        core.traceback.print_exc()
        return 0


# ---------------------------------------------------------------- money
#
# m_money is a record of every rupee, one row each, never edited. Amounts are whole rupees and always positive.
#   shop   sale     the shop's share of an order, written when the rider picks it up (gross - fee = amount)
#   shop   payout   FrescoKart paid the shop
#   rider  trip     the rider's pay for a delivery
#   rider  tip      the customer's tip, all of it the rider's (it is inside the cash or UPI amount too)
#   rider  payout   FrescoKart paid the rider
#   rider  cash     cash the rider took from a customer
#   rider  cash_in  cash the rider handed to FrescoKart
#   rider  upi      a UPI payment the rider saw at the door; checked_at is set once it is seen in the bank
# A mistake in a payout or a cash hand-in is undone by setting void_at, so the row stays on record.

def book(c, core):
    """Write the money rows that finished pickups and deliveries still lack, and commit. Safe to run any number of times."""
    sales = c.execute("SELECT os.order_id, os.shop_id, os.picked_at, os.subtotal, os.packed_total, s.fee_pct, o.demo FROM m_order_shops os"
                      " JOIN m_orders o ON o.id=os.order_id JOIN m_shops s ON s.id=os.shop_id"
                      " WHERE os.status='picked' AND o.status!='cancelled' AND NOT EXISTS (SELECT 1 FROM m_money m"
                      " WHERE m.kind='sale' AND m.party='shop' AND m.party_id=os.shop_id AND m.order_id=os.order_id) ORDER BY os.picked_at, os.id").fetchall()
    for r in sales:
        gross, at = rupees(r["packed_total"] if r["packed_total"] is not None else r["subtotal"]), r["picked_at"] or core.now_iso()
        c.execute("UPDATE m_terms SET free_from=? WHERE shop_id=? AND free_from IS NULL", (at, r["shop_id"]))  # the first order starts the free days
        fee = rupees(gross * fee_on(terms_of(c, r["shop_id"]), r["fee_pct"], at) / 100.0)  # the fee on the day of the sale; a later change leaves old sales alone
        c.execute("INSERT INTO m_money(created_at,party,party_id,kind,order_id,amount,gross,fee,demo) VALUES(?,?,?,?,?,?,?,?,?)"
                  " ON CONFLICT DO NOTHING", (at, "shop", r["shop_id"], "sale", r["order_id"], gross - fee, gross, fee, r["demo"]))
    trips = c.execute("SELECT o.id, o.rider_id, o.rider_pay, o.total, o.cash_collected, o.pay_mode, o.delivered_at, o.demo FROM m_orders o"
                      " WHERE o.status='delivered' AND o.rider_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM m_money m"
                      " WHERE m.kind='trip' AND m.order_id=o.id)").fetchall()
    for o in trips:
        at = o["delivered_at"] or core.now_iso()
        rows = [("trip", rupees(o["rider_pay"] or 0)),
                ("cash", rupees(o["cash_collected"] or o["total"])) if o["pay_mode"] == "cash" else ("upi", rupees(o["total"]))]
        tip = rupees(tip_of(c, o["id"]))
        if tip:
            rows.append(("tip", tip))
        for kind, amount in rows:
            c.execute("INSERT INTO m_money(created_at,party,party_id,kind,order_id,amount,demo) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING",
                      (at, "rider", o["rider_id"], kind, o["id"], amount, o["demo"]))
    if sales or trips:
        c.commit()


def money_sum(c, party, party_id, kind):
    return money(c.execute("SELECT COALESCE(SUM(amount),0) FROM m_money WHERE party=? AND party_id=? AND kind=? AND void_at IS NULL",
                           (party, party_id, kind)).fetchone()[0])


def shop_owed(c, shop_id):
    return money(money_sum(c, "shop", shop_id, "sale") - money_sum(c, "shop", shop_id, "payout"))


def rider_owed(c, rider_id):
    return money(money_sum(c, "rider", rider_id, "trip") + money_sum(c, "rider", rider_id, "tip") - money_sum(c, "rider", rider_id, "payout"))


def rider_cash(c, rider_id):
    return money(money_sum(c, "rider", rider_id, "cash") - money_sum(c, "rider", rider_id, "cash_in"))


def money_entries(c, party, party_id):
    rows = c.execute("SELECT * FROM m_money WHERE party=? AND party_id=? AND void_at IS NULL AND kind!='upi' ORDER BY created_at DESC, id DESC LIMIT 60",
                     (party, party_id)).fetchall()
    return [{"id": r["id"], "kind": r["kind"], "at": r["created_at"], "ref": ref_of(r["order_id"]) if r["order_id"] else "",
             "pay_ref": r["ref"] or "", "amount": money(r["amount"]),
             "gross": None if r["gross"] is None else money(r["gross"]), "fee": None if r["fee"] is None else money(r["fee"])} for r in rows]


def upi_request(oid, total):
    """What the rider's screen needs so the customer can pay this order by UPI. The QR is empty if segno is missing."""
    link = "upi://pay?" + urlencode({"pa": UPI_ID, "pn": UPI_NAME, "am": "%.2f" % total, "cu": "INR", "tn": ref_of(oid)},
                                    quote_via=quote, safe="@")
    try:
        import segno
        qr = segno.make(link, error="m", micro=False).svg_data_uri(scale=6, border=3, dark="#000", light="#fff")
    except ImportError:
        qr = ""
    return {"id": UPI_ID, "name": UPI_NAME, "amount": money(total), "link": link, "qr": qr}


# ---------------------------------------------------------------- public routes

def catalog(core):
    with closing(core.db()) as c:
        shops = c.execute("SELECT * FROM m_shops WHERE active=1 ORDER BY is_open DESC, id").fetchall()
        items = c.execute("SELECT i.* FROM m_items i JOIN m_shops s ON s.id=i.shop_id WHERE s.active=1 ORDER BY i.shop_id, i.sort, i.id").fetchall()
    by_shop = {}
    for it in items:
        by_shop.setdefault(it["shop_id"], []).append(item_dict(it))
    return 200, {"ok": True, "areas": AREAS, "upi": bool(UPI_ID), "tips": MAX_TIP,
                 "fees": {"delivery": DELIVERY_FEE, "extra_shop": EXTRA_SHOP_FEE, "free_over": FREE_DELIVERY_OVER},
                 "shops": [{"id": s["id"], "name": s["name"], "kind": s["kind"], "area": s["area"], "address": s["address"] or "",
                            "open": bool(s["is_open"]), "min_order": money(s["min_order"]), "demo": bool(s["demo"]),
                            "items": by_shop.get(s["id"], [])} for s in shops]}


def place_order(core, d, ip, ua):
    if core.clean(d.get("hp"), 20):  # honeypot: look successful, store nothing
        return 200, {"ok": True, "id": 0, "ref": ref_of(0), "token": "", "code": "0000"}
    phone = core.norm_phone(d.get("phone"))
    if not phone:
        return bad("phone", "Enter a valid 10-digit mobile number.")
    area = core.clean(d.get("area"), 40)
    if area not in AREAS:
        return bad("area", "We deliver only in %s for now." % ", ".join(AREAS))
    address = core.clean(d.get("address"), 240)
    if len(address) < 6:
        return bad("address", "Add your house or flat number and the street, so the rider can find you.")
    if d.get("consent") is not True:
        return bad("consent", "Please tick the box so the shop and the rider can contact you about this order.")
    pay_mode = d.get("pay_mode") if d.get("pay_mode") in ("cash", "upi") else None
    if not pay_mode:
        return bad("pay_mode", "Choose cash or UPI to the rider.")
    if pay_mode == "upi" and not UPI_ID:
        return bad("pay_mode", "UPI is not ready yet. Please choose cash.")
    tip = d.get("tip") or 0
    if type(tip) is not int or not 0 <= tip <= MAX_TIP:
        return bad("tip", "Choose a tip from Rs 0 to Rs %d." % MAX_TIP)
    raw = d.get("items")
    if not isinstance(raw, list) or not 1 <= len(raw) <= 40:
        return bad("items", "Your basket is empty.")
    wanted = []
    for it in raw:
        if not isinstance(it, dict) or type(it.get("item_id")) is not int:
            return bad("items", "Something in your basket is not on the menu any more. Please check it.")
        try:
            qty = float(it.get("qty"))
        except (TypeError, ValueError):
            return bad("items", "Check the amounts in your basket.")
        wanted.append((it["item_id"], qty, core.clean(it.get("cut"), 60)))
    with closing(core.db()) as c:
        ids = sorted({w[0] for w in wanted})
        rows = c.execute("SELECT i.*, s.name AS shop_name, s.is_open, s.active, s.min_order FROM m_items i JOIN m_shops s ON s.id=i.shop_id"
                         " WHERE i.id IN (%s)" % ",".join("?" * len(ids)), tuple(ids)).fetchall()
        found = {r["id"]: r for r in rows}
        groups = {}
        for iid, qty, cut in wanted:
            r = found.get(iid)
            if not r or not r["active"]:
                return bad("items", "Something in your basket is not on the menu any more. Please check it.")
            if not r["is_open"]:
                return bad("closed", "%s has just closed. Remove its items to order from the others." % r["shop_name"])
            if not r["in_stock"]:
                return bad("stock", "%s at %s just sold out. Please remove it." % (r["name"], r["shop_name"]))
            if not qty_ok(r["unit"], qty):
                return bad("items", "Check the amount of %s." % r["name"])
            cuts = json.loads(r["cuts"] or "[]")
            if cuts and cut not in cuts:
                cut = cuts[0]
            if not cuts:
                cut = ""
            groups.setdefault(r["shop_id"], {"name": r["shop_name"], "min": r["min_order"], "lines": []})["lines"].append(
                (r, qty, cut, rupees(r["price"] * qty)))
        for g in groups.values():
            sub = money(sum(line for _, _, _, line in g["lines"]))
            if sub < g["min"]:
                return bad("min_order", "%s takes orders from Rs %g. Add a little more from there." % (g["name"], g["min"]))
            g["subtotal"] = sub
        subtotal = money(sum(g["subtotal"] for g in groups.values()))
        fee = delivery_fee_for(subtotal, len(groups))
        total = money(subtotal + fee + tip)
        recent = c.execute("SELECT id, code FROM m_orders WHERE phone=? AND total=? AND created_at>=? AND status NOT IN ('cancelled','delivered') ORDER BY id DESC LIMIT 1",
                           (phone, total, ago_utc(120))).fetchone()
        if recent:  # a double tap or a retry after a lost reply
            return 200, {"ok": True, "id": recent["id"], "ref": ref_of(recent["id"]), "token": order_token(core, recent["id"]),
                         "code": recent["code"], "duplicate": True}
        now = core.now_iso()
        demo = 1 if any("(demo)" in g["name"] for g in groups.values()) else 0
        oid = c.insert_id("INSERT INTO m_orders(created_at,updated_at,status,name,phone,area,address,notes,pay_mode,subtotal,delivery_fee,"
                          "total,rider_pay,code,ip_hash,ua,demo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                          (now, now, "placed", core.clean(d.get("name"), 60), phone, area, address, core.clean(d.get("notes"), 200),
                           pay_mode, subtotal, fee, total, money(RIDER_TRIP_PAY + RIDER_EXTRA_PICKUP * (len(groups) - 1)),
                           "%04d" % (1000 + secrets.randbelow(9000)), core.ip_hash(ip), core.clean(ua, 200), demo))
        if tip:
            c.execute("INSERT INTO m_tips(order_id,amount) VALUES(?,?)", (oid, tip))
        for shop_id, g in groups.items():
            c.execute("INSERT INTO m_order_shops(order_id,shop_id,status,pin,subtotal) VALUES(?,?,?,?,?)",
                      (oid, shop_id, "new", "%04d" % (1000 + secrets.randbelow(9000)), g["subtotal"]))
            for r, qty, cut, line in g["lines"]:
                c.execute("INSERT INTO m_order_items(order_id,shop_id,item_id,name,local_name,unit,qty,price,cut,line)"
                          " VALUES(?,?,?,?,?,?,?,?,?,?)", (oid, shop_id, r["id"], r["name"], r["local_name"], r["unit"], qty, r["price"], cut, line))
        code = c.execute("SELECT code FROM m_orders WHERE id=?", (oid,)).fetchone()[0]
        c.commit()
    core.notify("New shop order %s: %s, %s, %s. Rs %g from %s." % (ref_of(oid), core.clean(d.get("name"), 60) or "no name", phone, area,
                                                                    total, ", ".join(g["name"] for g in groups.values())))
    return 200, {"ok": True, "id": oid, "ref": ref_of(oid), "token": order_token(core, oid), "code": code}


def customer_order(core, oid, token):
    if not 0 < oid < 2 ** 62 or not hmac.compare_digest((token or "").encode(), order_token(core, oid).encode()):
        return 404, {"ok": False, "error": "not_found"}
    with closing(core.db()) as c:
        d = order_detail(c, oid, "customer")
    return (200, {"ok": True, "order": d}) if d else (404, {"ok": False, "error": "not_found"})


def customer_cancel(core, d):
    oid = d.get("id") if type(d.get("id")) is int else 0
    if not 0 < oid < 2 ** 62 or not hmac.compare_digest(str(d.get("t") or "").encode(), order_token(core, oid).encode()):
        return 404, {"ok": False, "error": "not_found"}
    with closing(core.db()) as c:
        busy = c.execute("SELECT COUNT(*) FROM m_order_shops WHERE order_id=? AND status!='new'", (oid,)).fetchone()[0]
        n = c.execute("UPDATE m_orders SET status='cancelled', cancel_reason=?, updated_at=? WHERE id=? AND status='placed'",
                      ("You cancelled before the shops started", core.now_iso(), oid)).rowcount if not busy else 0
        if n:
            # its own status, so the shop's "turned down" count only holds orders the shop said no to
            c.execute("UPDATE m_order_shops SET status='cancelled', reject_reason='Customer cancelled' WHERE order_id=? AND status='new'", (oid,))
        c.commit()
    if not n:
        return 409, {"ok": False, "error": "too_late", "message": "A shop has already started on it. Call us to change it."}
    core.notify("Shop order %s was cancelled by the customer." % ref_of(oid))
    return 200, {"ok": True}


def login(core, d):
    role = d.get("role")
    phone = core.norm_phone(d.get("phone"))
    pin = d.get("pin")
    if role not in ("shop", "rider") or not phone or not valid_pin(pin):
        return bad("login", "Enter the mobile number and the PIN FrescoKart gave you.")
    table = "m_shops" if role == "shop" else "m_riders"
    if not core.LIMITER.allow(("m-login-phone", phone), 8, 900):
        return 429, {"ok": False, "error": "rate", "message": "Too many tries. Wait 15 minutes, or call FrescoKart for a new PIN."}
    with closing(core.db()) as c:
        row = c.execute("SELECT * FROM %s WHERE phone=? AND active=1" % table, (phone,)).fetchone()
    if not row or not pin_ok(pin, row["pin_hash"]):
        return 401, {"ok": False, "error": "login", "message": "That number and PIN do not match."}
    return 200, {"ok": True, "token": make_token(core, role, row["id"], row["pin_hash"]), "name": row["name"]}


# ---------------------------------------------------------------- shop routes

def shop_me(core, c, shop):
    fee = fee_view(core, terms_of(c, shop["id"]), shop["fee_pct"])
    since = today_start_utc()
    done = c.execute("SELECT amount, gross, fee FROM m_money WHERE party='shop' AND party_id=? AND kind='sale' AND void_at IS NULL"
                     " AND created_at>=?", (shop["id"], since)).fetchall()
    rejected = c.execute("SELECT COUNT(*) FROM m_order_shops os JOIN m_orders o ON o.id=os.order_id"
                         " WHERE os.shop_id=? AND os.status='rejected' AND o.created_at>=?", (shop["id"], since)).fetchone()[0]
    return {"id": shop["id"], "name": shop["name"], "kind": shop["kind"], "area": shop["area"], "open": bool(shop["is_open"]),
            "fee_pct": fee["now"], "fee": fee, "demo": bool(shop["demo"]),
            "today": {"orders": len(done), "sales": money(sum(r["gross"] for r in done)), "fee": money(sum(r["fee"] for r in done)),
                      "payout": money(sum(r["amount"] for r in done)), "rejected": rejected}}


def shop_orders(c, shop):
    since = ago_utc(18 * 3600)
    rows = c.execute("SELECT os.*, o.created_at AS o_created, o.status AS o_status, o.area AS o_area, o.notes AS o_notes, o.rider_id"
                     " FROM m_order_shops os JOIN m_orders o ON o.id=os.order_id WHERE os.shop_id=? AND o.created_at>=?"
                     " ORDER BY o.id DESC LIMIT 80", (shop["id"], since)).fetchall()
    out = []
    for r in rows:
        items = c.execute("SELECT oi.*, i.img AS img FROM m_order_items oi LEFT JOIN m_items i ON i.id=oi.item_id"
                          " WHERE oi.order_id=? AND oi.shop_id=? ORDER BY oi.id", (r["order_id"], shop["id"])).fetchall()
        rider = None
        if r["rider_id"]:
            rr = c.execute("SELECT name FROM m_riders WHERE id=?", (r["rider_id"],)).fetchone()
            rider = rr["name"] if rr else None
        status = r["status"]
        if r["o_status"] == "cancelled" and status not in ("picked",):
            status = "cancelled"
        out.append({"order_id": r["order_id"], "ref": ref_of(r["order_id"]), "status": status, "created_at": r["o_created"],
                    "accepted_at": r["accepted_at"], "ready_at": r["ready_at"], "picked_at": r["picked_at"], "ready_mins": r["ready_mins"],
                    "pin": r["pin"] if status in ("accepted", "ready", "picked") else "", "area": r["o_area"], "notes": r["o_notes"] or "",
                    "subtotal": money(r["subtotal"]), "packed_total": None if r["packed_total"] is None else money(r["packed_total"]),
                    "rider": rider, "reject_reason": r["reject_reason"] or "",
                    "items": [{"id": i["id"], "name": i["name"], "local": i["local_name"] or "", "unit": i["unit"], "qty": i["qty"],
                               "price": money(i["price"]), "cut": i["cut"] or "", "line": money(i["line"]), "packed": i["packed_qty"],
                               "out": bool(i["is_out"]), "img": i["img"] or photo_for(i["name"], i["local_name"])} for i in items]})
    return out


def shop_pack(c, shop_id, order_id, packs):
    """Save packed amounts. packs: [{id, packed, out}]. Returns an error message or None."""
    items = {i["id"]: i for i in c.execute("SELECT * FROM m_order_items WHERE order_id=? AND shop_id=?", (order_id, shop_id)).fetchall()}
    if not isinstance(packs, list):
        return "Send the packed amounts as a list."
    for p in packs:
        if not isinstance(p, dict) or p.get("id") not in items:
            return "That item is not in this order."
        it = items[p["id"]]
        out = bool(p.get("out"))
        packed = None
        if not out:
            try:
                packed = float(p.get("packed"))
            except (TypeError, ValueError):
                return "Enter the packed amount of %s." % it["name"]
            if it["unit"] == "kg":
                if not 0.05 <= packed <= it["qty"] * 1.1 + 1e-9:
                    return "%s: pack between 50 g and %g kg." % (it["name"], round(it["qty"] * 1.1, 2))
            elif abs(packed - round(packed)) > 1e-6 or not 1 <= packed <= it["qty"]:
                return "%s: pack between 1 and %g." % (it["name"], it["qty"])
        c.execute("UPDATE m_order_items SET packed_qty=?, is_out=? WHERE id=?", (packed, 1 if out else 0, it["id"]))
    rows = c.execute("SELECT * FROM m_order_items WHERE order_id=? AND shop_id=?", (order_id, shop_id)).fetchall()
    total = money(sum(0 if r["is_out"] else rupees(r["price"] * (r["packed_qty"] if r["packed_qty"] is not None else r["qty"])) for r in rows))
    c.execute("UPDATE m_order_shops SET packed_total=? WHERE order_id=? AND shop_id=?", (total, order_id, shop_id))
    return None


def shop_action(core, c, shop, d):
    oid = d.get("order_id") if type(d.get("order_id")) is int else 0
    action = d.get("action")
    row = c.execute("SELECT os.*, o.status AS o_status FROM m_order_shops os JOIN m_orders o ON o.id=os.order_id"
                    " WHERE os.order_id=? AND os.shop_id=?", (oid, shop["id"])).fetchone()
    if not row:
        return 404, {"ok": False, "error": "not_found"}
    if row["o_status"] == "cancelled":
        return 409, {"ok": False, "error": "cancelled", "message": "This order was cancelled."}
    now = core.now_iso()
    if action == "accept":
        mins = d.get("ready_mins")
        if row["status"] != "new":
            return 409, {"ok": False, "error": "state", "message": "This order is already %s." % row["status"]}
        if mins not in READY_MINS:
            return bad("ready_mins", "Choose when it will be packed.")
        c.execute("UPDATE m_order_shops SET status='accepted', ready_mins=?, accepted_at=? WHERE id=?", (mins, now, row["id"]))
    elif action == "reject":
        if row["status"] != "new":
            return 409, {"ok": False, "error": "state", "message": "You have already accepted this order."}
        reason = d.get("reason") if d.get("reason") in REJECT_REASONS else REJECT_REASONS[0]
        c.execute("UPDATE m_order_shops SET status='rejected', reject_reason=? WHERE id=?", (reason, row["id"]))
    elif action in ("pack", "ready"):
        if row["status"] not in ("accepted", "ready"):
            return 409, {"ok": False, "error": "state", "message": "Accept the order first."}
        if d.get("items") is not None:
            err = shop_pack(c, shop["id"], oid, d.get("items"))
            if err:
                return bad("items", err)
        if action == "ready":
            if c.execute("SELECT COUNT(*) FROM m_order_items WHERE order_id=? AND shop_id=? AND is_out=0", (oid, shop["id"])).fetchone()[0] == 0:
                c.execute("UPDATE m_order_shops SET status='rejected', reject_reason='Everything was out of stock' WHERE id=?", (row["id"],))
            else:
                if row["packed_total"] is None and d.get("items") is None:
                    shop_pack(c, shop["id"], oid, [])
                c.execute("UPDATE m_order_shops SET status='ready', ready_at=? WHERE id=?", (now, row["id"]))
    else:
        return bad("action", "Unknown action.")
    recompute(c, core, oid)
    c.commit()
    return 200, {"ok": True}


def shop_items_save(core, c, shop, d):
    changes = d.get("changes") or []
    if not isinstance(changes, list) or len(changes) > 200:
        return bad("changes", "Too many changes at once.")
    mine = {r["id"] for r in c.execute("SELECT id FROM m_items WHERE shop_id=?", (shop["id"],)).fetchall()}
    now = core.now_iso()
    for ch in changes:
        if not isinstance(ch, dict) or ch.get("id") not in mine:
            return bad("item", "That item is not in your shop.")
        if "price" in ch:
            try:
                price = float(ch["price"])
            except (TypeError, ValueError):
                return bad("price", "Prices must be numbers.")
            if not 1 <= price <= 50000:
                return bad("price", "Prices must be between Rs 1 and Rs 50,000.")
            c.execute("UPDATE m_items SET price=?, updated_at=? WHERE id=?", (money(price), now, ch["id"]))
        if "in_stock" in ch:
            c.execute("UPDATE m_items SET in_stock=?, updated_at=? WHERE id=?", (1 if ch["in_stock"] else 0, now, ch["id"]))
    new = d.get("add")
    if isinstance(new, dict):
        name = core.clean(new.get("name"), 60)
        unit = new.get("unit") if new.get("unit") in UNITS else None
        try:
            price = float(new.get("price"))
        except (TypeError, ValueError):
            price = 0
        if not name or not unit or not 1 <= price <= 50000:
            return bad("add", "Give the new item a name, a unit and a price.")
        cuts = [core.clean(x, 40) for x in (new.get("cuts") or []) if core.clean(x, 40)][:6] if isinstance(new.get("cuts"), list) else []
        c.execute("INSERT INTO m_items(shop_id,name,local_name,section,unit,price,in_stock,cuts,img,sort,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                  (shop["id"], name, core.clean(new.get("local"), 60), core.clean(new.get("section"), 40) or "More",
                   unit, money(price), 1, json.dumps(cuts), None, 999, now))
    c.commit()
    return 200, {"ok": True}


# ---------------------------------------------------------------- rider routes

def rider_me(c, rider):
    since = today_start_utc()
    rows = c.execute("SELECT kind, amount FROM m_money WHERE party='rider' AND party_id=? AND kind IN ('trip','tip') AND void_at IS NULL AND created_at>=?",
                     (rider["id"], since)).fetchall()
    return {"id": rider["id"], "name": rider["name"], "online": bool(rider["online"]), "demo": bool(rider["demo"]),
            "today": {"trips": sum(1 for r in rows if r["kind"] == "trip"), "pay": money(sum(r["amount"] for r in rows))},
            "pay_owed": rider_owed(c, rider["id"]), "cash_held": rider_cash(c, rider["id"])}  # all days, not only today


def rider_jobs(c, rider):
    cur = c.execute("SELECT id FROM m_orders WHERE rider_id=? AND status IN ('placed','accepted','ready','picked') ORDER BY id LIMIT 1",
                    (rider["id"],)).fetchone()
    current = order_detail(c, cur["id"], "rider") if cur else None
    if current and current["status"] == "picked" and UPI_ID:
        current["upi"] = upi_request(current["id"], current["total"])
    offers = []
    if rider["online"] and not current:
        for o in c.execute("SELECT id FROM m_orders WHERE rider_id IS NULL AND status IN ('accepted','ready') AND created_at>=?"
                           " ORDER BY id LIMIT 10", (ago_utc(6 * 3600),)).fetchall():
            d = order_detail(c, o["id"], "rider")
            live = [s for s in d["shops"] if s["status"] != "rejected"]
            offers.append({"id": d["id"], "ref": d["ref"], "status": d["status"], "area": d["area"], "rider_pay": d["rider_pay"], "tip": d["tip"],
                           "pay_mode": d["pay_mode"], "total": d["total"],
                           "shops": [{"name": s["name"], "area": s["area"], "status": s["status"], "ready_mins": s["ready_mins"],
                                      "accepted_at": s["accepted_at"]} for s in live]})
    return {"current": current, "offers": offers}


def rider_action(core, c, rider, d):
    oid = d.get("order_id") if type(d.get("order_id")) is int else 0
    action = d.get("action")
    now = core.now_iso()
    if action == "claim":
        if not rider["online"]:
            return 409, {"ok": False, "error": "offline", "message": "Go online first."}
        if c.execute("SELECT COUNT(*) FROM m_orders WHERE rider_id=? AND status IN ('placed','accepted','ready','picked')",
                     (rider["id"],)).fetchone()[0]:
            return 409, {"ok": False, "error": "busy", "message": "Finish your current order first."}
        n = c.execute("UPDATE m_orders SET rider_id=?, updated_at=? WHERE id=? AND rider_id IS NULL AND status IN ('accepted','ready')",
                      (rider["id"], now, oid)).rowcount
        c.commit()
        return (200, {"ok": True}) if n else (409, {"ok": False, "error": "taken", "message": "Another rider took this one."})
    o = c.execute("SELECT * FROM m_orders WHERE id=? AND rider_id=?", (oid, rider["id"])).fetchone()
    if not o:
        return 404, {"ok": False, "error": "not_found"}
    if o["status"] in ("delivered", "cancelled"):
        return 409, {"ok": False, "error": "state", "message": "This order is already %s." % o["status"]}
    if action == "picked":
        sid = d.get("shop_id") if type(d.get("shop_id")) is int else 0
        n = c.execute("UPDATE m_order_shops SET status='picked', picked_at=? WHERE order_id=? AND shop_id=? AND status='ready'",
                      (now, oid, sid)).rowcount
        if not n:
            return 409, {"ok": False, "error": "not_ready", "message": "The shop has not marked it ready yet."}
    elif action == "deliver":
        if o["status"] != "picked":
            return 409, {"ok": False, "error": "not_picked", "message": "Pick up from every shop first."}
        if not hmac.compare_digest(str(d.get("code") or "").encode(), o["code"].encode()):
            if not core.LIMITER.allow(("m-code", str(oid)), 6, 900):
                return 429, {"ok": False, "error": "rate", "message": "Too many wrong codes. Call FrescoKart."}
            return 400, {"ok": False, "error": "code", "message": "That code does not match. Ask the customer to read it from their app."}
        # the customer may change their mind at the door, so the rider says how they actually paid
        paid_by = d.get("paid_by") if d.get("paid_by") in ("cash", "upi") else o["pay_mode"]
        if paid_by == "upi" and not UPI_ID:
            return bad("paid_by", "UPI is not set up. Collect cash.")
        n = c.execute("UPDATE m_orders SET status='delivered', delivered_at=?, pay_mode=?, cash_collected=?, updated_at=?"
                      " WHERE id=? AND status='picked'", (now, paid_by, o["total"] if paid_by == "cash" else 0, now, oid)).rowcount
        c.commit()
        if n:
            book(c, core)
            core.notify("Shop order %s delivered by %s, paid by %s." % (ref_of(oid), rider["name"], paid_by))
        return 200, {"ok": True}
    elif action == "release":
        if c.execute("SELECT COUNT(*) FROM m_order_shops WHERE order_id=? AND status='picked'", (oid,)).fetchone()[0]:
            return 409, {"ok": False, "error": "picked", "message": "You already have items from a shop. Call FrescoKart to hand it over."}
        c.execute("UPDATE m_orders SET rider_id=NULL, updated_at=? WHERE id=?", (now, oid))
        c.commit()
        return 200, {"ok": True}
    else:
        return bad("action", "Unknown action.")
    recompute(c, core, oid)
    c.commit()
    book(c, core)
    return 200, {"ok": True}


# ---------------------------------------------------------------- routing

def handle(h, core, method, route):
    """Called by Handler.route for /api/m/<route>. `h` is the request handler."""
    ip = h.ip()
    try:
        if route == "catalog" and method in ("GET", "HEAD"):
            return h.send_json(*catalog(core))
        if route == "order" and method == "GET":
            q = core.parse_qs(core.urlparse(h.path).query)
            try:
                oid = int((q.get("id") or [""])[0])
            except ValueError:
                oid = 0
            if not core.LIMITER.allow(("m-status", ip), LIMIT_STATUS, 3600):
                return h.send_json(429, {"ok": False, "error": "rate"})
            out = customer_order(core, oid, (q.get("t") or [""])[0])
            unanswered(core)
            return h.send_json(*out)
        if route == "tick" and method in ("GET", "HEAD"):
            key = core.demand.CRON_SECRET
            if key and not hmac.compare_digest((h.headers.get("Authorization") or "").encode(), ("Bearer " + key).encode()):
                return h.send_json(401, {"ok": False, "error": "auth"})
            return h.send_json(200, {"ok": True, "sent": unanswered(core)})
        if method != "POST" and route in ("orders", "order-cancel", "login", "shop/order", "shop/open", "rider/online", "rider/job"):
            return h.send_json(405, {"ok": False, "error": "method"})
        if method == "POST":
            if h.headers.get("X-FK") != "1" or not (h.headers.get("Content-Type") or "").lower().startswith("application/json"):
                return h.send_json(400, {"ok": False, "error": "request"})
            data, err = h.read_json()
            if err or not isinstance(data, dict):
                return h.send_json(413 if err == "size" else 400, {"ok": False, "error": err or "json"})
        else:
            data = {}
        if route == "orders":
            if not core.LIMITER.allow(("m-orders", ip), LIMIT_ORDERS, 3600):
                return h.send_json(429, {"ok": False, "error": "rate", "message": "Too many orders from here. Please call us."})
            return h.send_json(*place_order(core, data, ip, h.headers.get("User-Agent", "")))
        if route == "order-cancel":
            return h.send_json(*customer_cancel(core, data))
        if route == "login":
            if not core.LIMITER.allow(("m-login", ip), 20, 900):
                return h.send_json(429, {"ok": False, "error": "rate", "message": "Too many tries. Wait 15 minutes."})
            return h.send_json(*login(core, data))
        role = "shop" if route.startswith("shop/") else "rider" if route.startswith("rider/") else None
        if not role:
            return h.send_json(404, {"ok": False, "error": "not_found"})
        with closing(core.db()) as c:
            who = read_token(core, c, h.headers.get("X-FK-Auth", ""), role)
            if not who:
                return h.send_json(401, {"ok": False, "error": "auth", "message": "Please log in again."})
            if route in ("shop/me", "shop/money", "rider/me", "rider/money"):
                book(c, core)  # catches up orders finished before the money record existed
            if route == "shop/me":
                return h.send_json(200, {"ok": True, "shop": shop_me(core, c, who)})
            if route == "shop/money":
                return h.send_json(200, {"ok": True, "owed": shop_owed(c, who["id"]), "entries": money_entries(c, "shop", who["id"])})
            if route == "rider/money":
                return h.send_json(200, {"ok": True, "pay_owed": rider_owed(c, who["id"]), "cash_held": rider_cash(c, who["id"]),
                                         "entries": money_entries(c, "rider", who["id"])})
            if route == "shop/orders":
                out = {"ok": True, "orders": shop_orders(c, who), "open": bool(who["is_open"]), "now": core.now_iso(), "answer_secs": ANSWER_SECS}
                unanswered(core)
                return h.send_json(200, out)
            if route == "shop/order":
                return h.send_json(*shop_action(core, c, who, data))
            if route == "shop/open":
                c.execute("UPDATE m_shops SET is_open=? WHERE id=?", (1 if data.get("open") else 0, who["id"]))
                c.commit()
                return h.send_json(200, {"ok": True, "open": bool(data.get("open"))})
            if route == "shop/items" and method == "GET":
                rows = c.execute("SELECT * FROM m_items WHERE shop_id=? ORDER BY sort, id", (who["id"],)).fetchall()
                return h.send_json(200, {"ok": True, "items": [item_dict(r) for r in rows]})
            if route == "shop/items":
                return h.send_json(*shop_items_save(core, c, who, data))
            if route == "rider/me":
                return h.send_json(200, {"ok": True, "rider": rider_me(c, who)})
            if route == "rider/online":
                c.execute("UPDATE m_riders SET online=? WHERE id=?", (1 if data.get("online") else 0, who["id"]))
                c.commit()
                return h.send_json(200, {"ok": True, "online": bool(data.get("online"))})
            if route == "rider/jobs":
                out = dict(ok=True, **rider_jobs(c, who))
                unanswered(core)
                return h.send_json(200, out)
            if route == "rider/job":
                return h.send_json(*rider_action(core, c, who, data))
        return h.send_json(404, {"ok": False, "error": "not_found"})
    except Exception:
        core.traceback.print_exc()
        return h.send_json(500, {"ok": False, "error": "server"})


# ---------------------------------------------------------------- admin

PHONE_HELP = "Check the mobile number: 10 digits, starting with 6, 7, 8 or 9 (a +91 in front is fine)."
PIN_HELP = "The PIN must be 4 to 6 digits, numbers only."


def admin_api(core, d):
    action = d.get("action")
    now = core.now_iso()
    if action == "demo_add" and core.ON_VERCEL and os.environ.get("FK_M_DEMO") != "1":
        # on the live site the customer app at /app/ would show the demo shops to real people
        return bad("demo", "Demo shops are for testing on your own computer: on the live site real customers would see them. "
                           "To allow them anyway, add the setting FK_M_DEMO=1 in Vercel.")
    with closing(core.db()) as c:
        if action == "add_shop":
            name, kind, area = core.clean(d.get("name"), 80), d.get("kind"), core.clean(d.get("area"), 40)
            phone, pin = core.norm_phone(d.get("phone")), d.get("pin")
            if not name:
                return bad("name", "Give the shop a name.")
            if kind not in KINDS:
                return bad("kind", "Choose what the shop sells.")
            if area not in AREAS:
                return bad("area", "Choose one of the pilot areas: %s." % ", ".join(AREAS))
            if not phone:
                return bad("phone", PHONE_HELP)
            if not valid_pin(pin):
                return bad("pin", PIN_HELP)
            if c.execute("SELECT id FROM m_shops WHERE phone=?", (phone,)).fetchone():
                return bad("phone", "Another shop already uses that number.")
            try:
                fee = float(d.get("fee_pct") if d.get("fee_pct") not in (None, "") else SHOP_FEE_PCT)
                min_order = float(d.get("min_order") or 0)
                free = int(d.get("free_days") if d.get("free_days") not in (None, "") else FREE_DAYS)
            except (TypeError, ValueError):
                return bad("fee", "The fee, the free days and the minimum order must be numbers.")
            if not 0 <= free <= 365:
                return bad("free_days", "Free days must be from 0 to 365.")
            sid = c.insert_id("INSERT INTO m_shops(created_at,name,kind,area,address,phone,pin_hash,is_open,fee_pct,min_order,fssai,active,demo)"
                              " VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                              (now, name, kind, area, core.clean(d.get("address"), 160), phone, pin_hash(pin), 0, fee, min_order,
                               core.clean(d.get("fssai"), 20), 1, 0))
            set_terms(c, sid, free)
            if d.get("starter"):
                add_items(c, core, sid, kind)
        elif action == "add_rider":
            name, phone, pin = core.clean(d.get("name"), 60), core.norm_phone(d.get("phone")), d.get("pin")
            if not name:
                return bad("name", "Give the rider a name.")
            if not phone:
                return bad("phone", PHONE_HELP)
            if not valid_pin(pin):
                return bad("pin", PIN_HELP)
            if c.execute("SELECT id FROM m_riders WHERE phone=?", (phone,)).fetchone():
                return bad("phone", "Another rider already uses that number.")
            c.insert_id("INSERT INTO m_riders(created_at,name,phone,pin_hash,online,active,demo) VALUES(?,?,?,?,?,?,?)",
                        (now, name, phone, pin_hash(pin), 0, 1, 0))
        elif action in ("shop_pin", "rider_pin"):
            if not valid_pin(d.get("pin")) or type(d.get("id")) is not int:
                return bad("pin", PIN_HELP)
            c.execute("UPDATE %s SET pin_hash=? WHERE id=?" % ("m_shops" if action == "shop_pin" else "m_riders"), (pin_hash(d["pin"]), d["id"]))
        elif action in ("shop_active", "rider_active"):
            if type(d.get("id")) is not int:
                return bad("id", "Which one?")
            c.execute("UPDATE %s SET active=? WHERE id=?" % ("m_shops" if action == "shop_active" else "m_riders"), (1 if d.get("on") else 0, d["id"]))
        elif action == "shop_open":
            if type(d.get("id")) is not int:
                return bad("id", "Which shop?")
            c.execute("UPDATE m_shops SET is_open=? WHERE id=?", (1 if d.get("on") else 0, d["id"]))
        elif action == "shop_free":
            days = str(d.get("free_days") or "").strip()
            if type(d.get("id")) is not int or not c.execute("SELECT id FROM m_shops WHERE id=?", (d["id"],)).fetchone():
                return bad("id", "Which shop?")
            if not re.fullmatch(r"[0-9]{1,3}", days) or int(days) > 365:
                return bad("free_days", "Enter a whole number of days, from 0 to 365.")
            set_terms(c, d["id"], int(days))
        elif action == "starter_items":
            s = c.execute("SELECT * FROM m_shops WHERE id=?", (d.get("id") if type(d.get("id")) is int else 0,)).fetchone()
            if not s:
                return bad("id", "Which shop?")
            add_items(c, core, s["id"], s["kind"])
        elif action == "cancel_order":
            oid = d.get("id") if type(d.get("id")) is int else 0
            n = c.execute("UPDATE m_orders SET status='cancelled', cancel_reason=?, updated_at=? WHERE id=? AND status NOT IN ('delivered','cancelled')",
                          (core.clean(d.get("reason"), 120) or "Cancelled by FrescoKart", now, oid)).rowcount
            if n:  # as before, a cancelled order owes the shops nothing, even after a pickup
                c.execute("UPDATE m_money SET void_at=? WHERE order_id=? AND kind='sale' AND void_at IS NULL", (now, oid))
        elif action in ("pay", "cash_in"):
            party = "rider" if action == "cash_in" else d.get("party")
            pid = d.get("id")
            if party not in ("shop", "rider") or type(pid) is not int:
                return bad("id", "Who is this for?")
            who = c.execute("SELECT * FROM %s WHERE id=?" % ("m_shops" if party == "shop" else "m_riders"), (pid,)).fetchone()
            if not who:
                return bad("id", "Who is this for?")
            book(c, core)
            due = rider_cash(c, pid) if action == "cash_in" else shop_owed(c, pid) if party == "shop" else rider_owed(c, pid)
            try:
                amount = float(str(d.get("amount") or "").replace(",", "").strip())
            except ValueError:
                return bad("amount", "Enter the amount in rupees.")
            # the range check comes first: it also turns away "nan" and "inf", and stops a second click paying twice
            if not (1 <= amount <= due + 0.001 and amount == int(amount)):
                return bad("amount", "Enter whole rupees, from 1 up to Rs %g, which is what is %s now." % (max(due, 0), "held" if action == "cash_in" else "owed"))
            ref = core.clean(d.get("ref"), 60)
            if action == "pay" and len(ref) < 3:
                return bad("ref", "Enter the UPI reference of the payment (or write cash).")
            c.execute("INSERT INTO m_money(created_at,party,party_id,kind,amount,ref,demo) VALUES(?,?,?,?,?,?,?)",
                      (now, party, pid, "cash_in" if action == "cash_in" else "payout", amount, ref, who["demo"]))
        elif action == "upi_seen":
            c.execute("UPDATE m_money SET checked_at=? WHERE id=? AND kind='upi' AND checked_at IS NULL",
                      (now, d.get("id") if type(d.get("id")) is int else 0))
        elif action == "undo_money":
            c.execute("UPDATE m_money SET void_at=? WHERE id=? AND kind IN ('payout','cash_in') AND void_at IS NULL",
                      (now, d.get("id") if type(d.get("id")) is int else 0))
        elif action == "assign_rider":
            oid, rid = d.get("id"), d.get("rider_id")
            if type(oid) is not int or not (rid is None or type(rid) is int):
                return bad("id", "Which order and rider?")
            c.execute("UPDATE m_orders SET rider_id=?, updated_at=? WHERE id=? AND status NOT IN ('delivered','cancelled')", (rid, now, oid))
        elif action == "demo_add":
            for name, kind, area, address, phone in DEMO_SHOPS:
                if c.execute("SELECT id FROM m_shops WHERE phone=?", (phone,)).fetchone():
                    continue
                sid = c.insert_id("INSERT INTO m_shops(created_at,name,kind,area,address,phone,pin_hash,is_open,fee_pct,min_order,active,demo)"
                                  " VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                                  (now, name, kind, area, address, phone, pin_hash(DEMO_PIN), 1, SHOP_FEE_PCT, 0, 1, 1))
                set_terms(c, sid, FREE_DAYS)
                add_items(c, core, sid, kind)
            if not c.execute("SELECT id FROM m_riders WHERE phone=?", (DEMO_RIDER[1],)).fetchone():
                c.insert_id("INSERT INTO m_riders(created_at,name,phone,pin_hash,online,active,demo) VALUES(?,?,?,?,?,?,?)",
                            (now, DEMO_RIDER[0], DEMO_RIDER[1], pin_hash(DEMO_PIN), 0, 1, 1))
        elif action == "demo_remove":
            ids = [r["id"] for r in c.execute("SELECT id FROM m_shops WHERE demo=1").fetchall()]
            for sid in ids:
                c.execute("DELETE FROM m_items WHERE shop_id=?", (sid,))
                c.execute("DELETE FROM m_terms WHERE shop_id=?", (sid,))
            for r in c.execute("SELECT id FROM m_orders WHERE demo=1").fetchall():
                for t in ("m_order_items", "m_order_shops", "m_tips", "m_alerts"):
                    c.execute("DELETE FROM %s WHERE order_id=?" % t, (r["id"],))
                c.execute("DELETE FROM m_orders WHERE id=?", (r["id"],))
            c.execute("DELETE FROM m_money WHERE demo=1")
            c.execute("DELETE FROM m_shops WHERE demo=1")
            c.execute("DELETE FROM m_riders WHERE demo=1")
        else:
            return bad("action", "Unknown action.")
        c.commit()
    return 200, {"ok": True}


ADMIN_EXTRA_CSS = """
form.row{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px;margin-top:10px}
form.row label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--muted)}
form.row input,form.row select{font:inherit;padding:7px 9px;border:1px solid #C9D3CC;border-radius:8px;min-width:120px}
button.b{font:inherit;font-weight:700;padding:8px 14px;border:0;border-radius:9px;background:var(--green);color:#fff;cursor:pointer}
button.l{font:inherit;padding:5px 10px;border:1px solid #C9D3CC;border-radius:8px;background:#fff;cursor:pointer}
.tag{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:700;background:#F3F5F4;color:#4F5D55}
.tag.g{background:#E6F5EC;color:#0B5A36}.tag.a{background:#FFF4E5;color:#7A4A00}.tag.r{background:#FEF3F2;color:#B42318}
.note{background:#FFF4E5;color:#5C3A00;border-radius:12px;padding:12px 14px;margin-top:14px;font-size:14px}
"""

ADMIN_MARKET_JS = """
function post(body){return fetch("/admin/market/api",{method:"POST",headers:{"Content-Type":"application/json","X-FK-Admin":"1"},body:JSON.stringify(body)})
 .then(function(r){return r.json()}).then(function(j){if(!j.ok){alert(j.message||j.error||"Could not save");return}location.reload()})
 .catch(function(){alert("Could not reach the server.")})}
document.addEventListener("submit",function(e){var f=e.target;if(!f.dataset.action)return;e.preventDefault();
 var d={action:f.dataset.action};new FormData(f).forEach(function(v,k){d[k]=v});
 if(f.querySelector("[name=starter]"))d.starter=f.querySelector("[name=starter]").checked;post(d)});
document.addEventListener("click",function(e){var b=e.target.closest("button[data-act]");if(!b)return;
 var d={action:b.dataset.act};if(b.dataset.id)d.id=+b.dataset.id;if(b.dataset.on)d.on=b.dataset.on==="1";
 if(b.dataset.ask){var v=prompt(b.dataset.ask);if(v===null)return;d[b.dataset.field||"pin"]=v}
 if(b.dataset.act==="assign_rider"){var s=document.getElementById("rs"+b.dataset.id);d.rider_id=s.value?+s.value:null}
 if(b.dataset.party)d.party=b.dataset.party;
 if(b.dataset.amount){var a=prompt(b.dataset.act==="pay"?"Amount you paid, in rupees":"Cash you received, in rupees",b.dataset.amount);if(a===null)return;d.amount=a;
  if(b.dataset.act==="pay"){var u=prompt("UPI reference number of the payment (or write cash)");if(u===null)return;d.ref=u}}
 if(b.dataset.confirm&&!confirm(b.dataset.confirm))return;post(d)});
setTimeout(function(){if(!document.querySelector("input:focus,select:focus"))location.reload()},30000);
"""


def render_admin(core):
    esc = html.escape
    unanswered(core)
    with closing(core.db()) as c:
        book(c, core)
        shops = c.execute("SELECT s.*, (SELECT COUNT(*) FROM m_items i WHERE i.shop_id=s.id) AS n_items FROM m_shops s ORDER BY s.id").fetchall()
        riders = c.execute("SELECT * FROM m_riders ORDER BY id").fetchall()
        orders = [order_detail(c, r["id"], "admin") for r in c.execute("SELECT id FROM m_orders ORDER BY id DESC LIMIT 60").fetchall()]
        dues = [("shop", s["id"], s["name"], shop_owed(c, s["id"]), 0.0) for s in shops]
        dues += [("rider", r["id"], r["name"], rider_owed(c, r["id"]), rider_cash(c, r["id"])) for r in riders]
        upi_open = c.execute("SELECT * FROM m_money WHERE kind='upi' AND checked_at IS NULL ORDER BY id DESC LIMIT 60").fetchall()
        paid = c.execute("SELECT * FROM m_money WHERE kind IN ('payout','cash_in') AND void_at IS NULL ORDER BY id DESC LIMIT 30").fetchall()
        fees = {s["id"]: fee_view(core, terms_of(c, s["id"]), s["fee_pct"]) for s in shops}
        tg = core.demand
        alerts_on = bool(tg.TG_TOKEN and tg._tg_chat(tg.settings(c)))
    rider_names = {r["id"]: r["name"] for r in riders}
    shop_names = {s["id"]: s["name"] for s in shops}
    tone = {"placed": "a", "accepted": "a", "ready": "a", "picked": "a", "delivered": "g", "cancelled": "r", "new": "a", "rejected": "r"}

    def tag(s):
        return '<span class="tag %s">%s</span>' % (tone.get(s, ""), esc(s))

    late = ago_utc(ANSWER_SECS)

    def shop_tag(o, s):  # a shop that has gone quiet on an order stands out
        if s["status"] == "new" and o["status"] != "cancelled" and o["created_at"] <= late:
            return '<span class="tag r">no answer</span> <a href="tel:%s">call %s</a>' % (esc(s["phone"]), esc(s["phone"]))
        return tag(s["status"])

    def fee_text(f):
        if not f["free"]:
            return "%g%%" % f["after"]
        day = datetime.strptime(f["last"], "%Y-%m-%d") if f["last"] else None
        until = "until %d %s" % (day.day, day.strftime("%b %Y")) if day else "for %d days from the first order" % f["days"]
        return "0%% %s, then %g%%" % (until, f["after"])

    order_rows = ""
    for o in orders:
        shops_txt = "<br>".join("%s %s · Rs %s%s" % (esc(s["name"]), shop_tag(o, s), "{:,.0f}".format(s["packed_total"] if s["packed_total"] is not None else s["subtotal"]),
                                                      (" · PIN " + esc(s["pin"])) if s["status"] in ("accepted", "ready") else "") for s in o["shops"])
        opts = '<option value="">No rider</option>' + "".join('<option value="%d"%s>%s</option>' % (r["id"], " selected" if r["id"] == o["rider_id"] else "", esc(r["name"])) for r in riders if r["active"])
        live = o["status"] not in ("delivered", "cancelled")
        actions = ('<select id="rs%d">%s</select> <button class=l data-act=assign_rider data-id=%d>Set rider</button> '
                   '<button class=l data-act=cancel_order data-id=%d data-ask="Why cancel? The customer sees this." data-field=reason>Cancel</button>'
                   % (o["id"], opts, o["id"], o["id"])) if live else ""
        order_rows += ("<tr><td><b>%s</b>%s<br><span class=muted>%s</span></td><td>%s<br><span class=muted>%s</span></td><td>%s<br>%s<br><span class=muted>%s · %s</span></td>"
                       "<td>%s</td><td class=num>Rs %s<br><span class=muted>%s</span></td><td>%s<br><span class=muted>code %s</span></td><td>%s</td></tr>"
                       % (o["ref"], " <span class=tag>demo</span>" if o["demo"] else "", esc(core.to_ist(o["created_at"])), tag(o["status"]), esc(o["cancel_reason"]),
                          esc(o["name"] or "No name"), esc(o["phone"]), esc(o["area"]), esc(o["address"]), shops_txt,
                          "{:,.0f}".format(o["total"]), "fee %g, %s%s" % (o["delivery_fee"], "tip %g, " % o["tip"] if o["tip"] else "", o["pay_mode"]),
                          esc(rider_names.get(o["rider_id"], "No rider yet")), esc(o["code"]), actions))
    shop_rows = "".join(
        "<tr><td><b>%s</b>%s<br><span class=muted>%s · %s</span></td><td>%s<br><span class=muted>%s</span></td><td>%s</td><td class=num>%d</td><td>%s</td><td>%s %s %s %s %s</td></tr>"
        % (esc(s["name"]), " <span class=tag>demo</span>" if s["demo"] else "", esc(s["kind"]), esc(s["area"]), esc(s["phone"]), esc(s["address"] or ""),
           esc(fee_text(fees[s["id"]])), s["n_items"], tag("open" if s["is_open"] else "closed") if s["active"] else tag("off"),
           '<button class=l data-act=shop_open data-id=%d data-on=%s>%s</button>' % (s["id"], "0" if s["is_open"] else "1", "Close" if s["is_open"] else "Open"),
           '<button class=l data-act=shop_pin data-id=%d data-ask="New 4 to 6 digit PIN for this shop">New PIN</button>' % s["id"],
           '<button class=l data-act=shop_free data-id=%d data-field=free_days data-ask="Days with no fee, counted from this shop\'s first order (0 to 365)">Free days</button>' % s["id"],
           '<button class=l data-act=starter_items data-id=%d data-confirm="Add the starter items for this kind of shop?">Add starter items</button>' % s["id"],
           '<button class=l data-act=shop_active data-id=%d data-on=%s>%s</button>' % (s["id"], "0" if s["active"] else "1", "Turn off" if s["active"] else "Turn on"))
        for s in shops)
    rider_rows = "".join(
        "<tr><td><b>%s</b>%s</td><td>%s</td><td>%s</td><td>%s %s</td></tr>"
        % (esc(r["name"]), " <span class=tag>demo</span>" if r["demo"] else "", esc(r["phone"]), tag("online" if r["online"] else "offline"),
           '<button class=l data-act=rider_pin data-id=%d data-ask="New 4 to 6 digit PIN for this rider">New PIN</button>' % r["id"],
           '<button class=l data-act=rider_active data-id=%d data-on=%s>%s</button>' % (r["id"], "0" if r["active"] else "1", "Turn off" if r["active"] else "Turn on"))
        for r in riders)
    area_opts = "".join("<option>%s</option>" % esc(a) for a in AREAS)
    kind_opts = "".join('<option value="%s">%s</option>' % (k, {"fish": "Fish", "meat": "Meat and chicken", "veg": "Vegetables", "grocery": "Groceries"}[k]) for k in KINDS)

    def table(head, rows, empty):
        if not rows:
            return '<div class="wrap"><div class=empty>%s</div></div>' % empty
        return '<div class="wrap"><table><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>' % ("".join("<th>%s</th>" % h for h in head), rows)

    def rs(x):
        return ("-Rs " if x < 0 else "Rs ") + "{:,.0f}".format(abs(x))

    due_rows = ""
    for party, pid, name, owed, cash in dues:
        if not owed and not cash:
            continue
        buttons = ""
        if cash > 0:
            buttons += '<button class=l data-act=cash_in data-id=%d data-amount=%d>Cash received</button> ' % (pid, cash)
        if owed > 0:
            buttons += '<button class=l data-act=pay data-party=%s data-id=%d data-amount=%d>Mark paid</button>' % (party, pid, owed)
        due_rows += ("<tr><td><b>%s</b><br><span class=muted>%s</span></td><td class=num>%s</td><td class=num>%s</td><td>%s</td></tr>"
                     % (esc(name), party, rs(owed) + (" (paid ahead)" if owed < 0 else ""), rs(cash) if party == "rider" else "", buttons))
    upi_rows = "".join(
        "<tr><td><b>%s</b></td><td class=num>%s</td><td>%s<br><span class=muted>%s</span></td><td><button class=l data-act=upi_seen data-id=%d>Seen in bank</button></td></tr>"
        % (ref_of(m["order_id"]), rs(m["amount"]), esc(rider_names.get(m["party_id"], "")), esc(core.to_ist(m["created_at"])), m["id"]) for m in upi_open)
    paid_rows = "".join(
        '<tr><td>%s</td><td><b>%s</b><br><span class=muted>%s</span></td><td class=num>%s</td><td>%s</td><td><button class=l data-act=undo_money data-id=%d data-confirm="Undo this entry?">Undo</button></td></tr>'
        % (esc(core.to_ist(m["created_at"])), esc((shop_names if m["party"] == "shop" else rider_names).get(m["party_id"], "")),
           "paid to " + m["party"] if m["kind"] == "payout" else "cash received from rider", rs(m["amount"]), esc(m["ref"] or ""), m["id"])
        for m in paid)
    upi_note = ("UPI at the door goes to <b>%s</b>." % esc(UPI_ID)) if UPI_ID else "UPI is off: set FK_M_UPI_ID to offer it. Customers can only choose cash."

    return """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>FrescoKart shops admin</title><style>%s%s</style>
<header><b>FrescoKart shops pilot</b><span><a href="/admin">Kit orders</a><a href="/market/">Customer app</a><a href="/partner/">Shop app</a><a href="/rider/">Rider app</a></span></header>
<main>
<div class="note">Pilot settings: delivery Rs %g for one shop, Rs %g more for each extra shop, free over Rs %g; shop fee %g%%, free for a new shop's first %d days; rider pay Rs %g a trip plus Rs %g for each extra pickup; areas %s. These are examples. Change them with the FK_M_ settings in Vercel.</div>
<h2>Orders</h2><p class="muted">%s</p>%s
<h2>Money to settle</h2><p class="muted">%s Pay from your bank or UPI app first, then press "Mark paid".</p>%s
<h2>UPI payments to check</h2>%s
<h2>Recent payments</h2>%s
<h2>Shops</h2>%s
<form class="row" data-action="add_shop">
<label>Shop name<input name="name" required></label><label>Kind<select name="kind">%s</select></label><label>Area<select name="area">%s</select></label>
<label>Address<input name="address"></label><label>Owner's mobile<input name="phone" required inputmode="tel"></label><label>PIN for the app<input name="pin" required inputmode="numeric" maxlength="6"></label>
<label>Fee %%<input name="fee_pct" value="%g" inputmode="decimal" style="min-width:60px;width:70px"></label><label>Free days<input name="free_days" value="%d" inputmode="numeric" style="min-width:60px;width:80px"></label><label>Min. order Rs<input name="min_order" value="0" inputmode="numeric" style="min-width:60px;width:80px"></label>
<label>FSSAI number<input name="fssai"></label><label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" name="starter" checked style="min-width:0">Add starter items</label>
<button class=b>Add shop</button></form>
<h2>Riders</h2>%s
<form class="row" data-action="add_rider"><label>Name<input name="name" required></label><label>Mobile<input name="phone" required inputmode="tel"></label>
<label>PIN for the app<input name="pin" required inputmode="numeric" maxlength="6"></label><button class=b>Add rider</button></form>
<h2>Demo data</h2>
<p class="muted">Adds four demo shops (marked "demo", PIN %s, mobiles 90000 00001 to 90000 00004) and a demo rider (90000 00009, PIN %s), so you can try the three apps. Remove them before real customers arrive.</p>
<p><button class=l data-act=demo_add>Add demo shops and rider</button> <button class=l data-act=demo_remove data-confirm="Delete every demo shop, demo rider and demo order?">Remove demo data</button></p>
<p class="muted">Times are in IST. The page refreshes every 30 seconds.</p>
</main><script>%s</script></html>""" % (
        core.ADMIN_CSS, ADMIN_EXTRA_CSS, DELIVERY_FEE, EXTRA_SHOP_FEE, FREE_DELIVERY_OVER, SHOP_FEE_PCT, FREE_DAYS, RIDER_TRIP_PAY, RIDER_EXTRA_PICKUP,
        esc(", ".join(AREAS)),
        "If a shop does not answer in %s, FrescoKart sends you a Telegram." % ("%d minutes" % (ANSWER_SECS // 60) if ANSWER_SECS >= 120 and ANSWER_SECS % 60 == 0 else "%d seconds" % ANSWER_SECS) if alerts_on
        else 'Telegram is not connected, so nobody is told when a shop does not answer. Connect it in <a href="/admin/leads#setup">Setup</a>.',
        table(["Order", "Status", "Customer", "Shops", "Total", "Rider", ""], order_rows, "No shop orders yet."),
        upi_note, table(["Who", "You owe them", "Cash they hold for you", ""], due_rows, "Nothing to settle."),
        table(["Order", "Amount", "Rider and time", ""], upi_rows, "No UPI payments waiting to be checked."),
        table(["Time", "Who", "Amount", "Reference", ""], paid_rows, "No payments recorded yet."),
        table(["Shop", "Owner", "Fee", "Items", "Status", ""], shop_rows, "No shops yet. Add the first one below."),
        kind_opts, area_opts, SHOP_FEE_PCT, FREE_DAYS,
        table(["Rider", "Mobile", "Status", ""], rider_rows, "No riders yet."),
        DEMO_PIN, DEMO_PIN, ADMIN_MARKET_JS)
