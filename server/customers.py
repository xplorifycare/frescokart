"""Customer accounts for the marketplace app.

Nobody has to log in to look around or fill a basket. A customer logs in with a mobile number and a 6-digit code, at the
start or when placing the first order, and then the places they named, their orders and their saved items follow them to any phone.

JSON routes under /api/m/, called from market.handle(). The login travels in the X-FK-Auth header:
  POST here             {lat, lng, pins}: the delivery area around a position, and how far it is from some PIN codes. Nothing is stored
  POST me/code          {phone}: sends a code
  POST me/login         {phone, code, keep}: logs in; keep is what the phone remembered before: {name, places, orders, saved}
  GET  me               name, places, orders and saved items
  POST me/save          {name} or {saved}
  POST me/place         {place}: adds a place, or changes the one with that id
  POST me/place-remove  {id}
  POST me/delete        {sure: true}: deletes the account

Login needs a company that sends the SMS, and none is chosen yet. Until then FK_M_LOGIN stays empty: the apps never show a login
and orders work as before. FK_M_LOGIN=test turns it on with a pretend code that the app shows on its own screen. That is for a test
copy on your own computer, and the live site ignores it."""
import hashlib
import hmac
import json
import os
import re
import secrets
import time

LOGIN = os.environ.get("FK_M_LOGIN", "").strip().lower()
CODE_SECS = 600      # a code works for ten minutes
CODE_TRIES = 5       # wrong guesses at one code
CODES_AN_HOUR = int(os.environ.get("FK_M_CODES_AN_HOUR", "5"))      # to one number
CODES_A_DAY = int(os.environ.get("FK_M_CODES_A_DAY", "300"))        # to all numbers together: each SMS costs money, and bots like to waste it
STAY_DAYS = 365
MAX_PLACES = 12
MAX_ORDERS = 30
MAX_SAVED = 60
FAR_KM = 12          # farther than this from every PIN area we know: not one of our districts


def mode(core):
    """"" when there is no login, "test" for the pretend code."""
    return "test" if LOGIN == "test" and not core.ON_VERCEL else ""


def send_code(core, phone, code):
    """Sends the code by SMS and says whether it went. There is no SMS company yet, so only the test way works."""
    return mode(core) == "test"


def _sign(core, text):
    return hmac.new(core.secret().encode(), text.encode(), hashlib.sha256).hexdigest()


def _token(core, r):
    body = "cust.%d.%d" % (r["id"], int(time.time()) + STAY_DAYS * 86400)
    return body + "." + _sign(core, body + "." + r["stamp"])[:32]


def who(core, c, token):
    """The customer behind a login, or None."""
    p = (token or "").split(".")
    if len(p) != 4 or p[0] != "cust" or not re.fullmatch(r"[0-9]{1,15}", p[1]) or not re.fullmatch(r"[0-9]{1,12}", p[2]) or int(p[2]) < time.time():
        return None
    r = c.execute("SELECT * FROM m_customers WHERE id=?", (int(p[1]),)).fetchone()
    return r if r and hmac.compare_digest(_sign(core, ".".join(p[:3]) + "." + r["stamp"])[:32].encode(), p[3].encode()) else None


# ---------------------------------------------------------------- places

def spot(d):
    """(lat, lng) of a position in or near Kerala, or (None, None)."""
    try:
        lat, lng = float(d.get("lat")), float(d.get("lng"))
    except (TypeError, ValueError):
        return None, None
    return (round(lat, 6), round(lng, 6)) if 8 <= lat <= 13 and 74.5 <= lng <= 77.8 else (None, None)


def read_place(core, d):
    """A place as the phone sends it, checked: (fields, ""), or (None, what is wrong)."""
    d = d if isinstance(d, dict) else {}
    pin, address, phone = core.market.postal(d.get("pin")), core.clean(d.get("address"), 240), core.norm_phone(d.get("phone"))
    if pin not in core.demand.ZONES:
        return None, "Choose the place first."
    if len(address) < 6:
        return None, "Add the house or flat number and the street."
    if d.get("phone") and not phone:
        return None, "Check the number of the person who receives it."
    lat, lng = spot(d)
    return {"label": core.clean(d.get("label"), 24) or "Home", "area": core.market.place_name(core, pin, d.get("area")), "pin": pin, "address": address,
            "landmark": core.clean(d.get("landmark"), 80), "who": core.clean(d.get("who"), 60), "phone": phone or "",
            "note": core.clean(d.get("note"), 110), "lat": lat, "lng": lng}, ""


COLS = ("label", "area", "pin", "address", "landmark", "who", "phone", "note", "lat", "lng")


def places_of(c, cid):
    return [dict({k: r[k] for k in COLS}, id=r["id"]) for r in c.execute("SELECT * FROM m_cplaces WHERE customer_id=? ORDER BY id", (cid,)).fetchall()]


def _add_place(c, cid, p):
    return c.insert_id("INSERT INTO m_cplaces(customer_id,%s) VALUES(?%s)" % (",".join(COLS), ",?" * len(COLS)), (cid,) + tuple(p[k] for k in COLS))


def save_place(core, c, me, d):
    p, wrong = read_place(core, d)
    if wrong:
        return core.market.bad("place", wrong)
    have, pid = places_of(c, me["id"]), d.get("id") if type(d.get("id")) is int else 0
    if any(x["label"].lower() == p["label"].lower() and x["id"] != pid for x in have):
        return core.market.bad("label", "You already have a place called %s. Give this one another name." % p["label"])
    if pid:
        n = c.execute("UPDATE m_cplaces SET %s WHERE id=? AND customer_id=?" % ",".join(k + "=?" for k in COLS), tuple(p[k] for k in COLS) + (pid, me["id"])).rowcount
        if not n:
            return 404, {"ok": False, "error": "not_found", "message": "That place is not on your list any more."}
    elif len(have) >= MAX_PLACES:
        return core.market.bad("place", "You can keep %d places. Remove one first." % MAX_PLACES)
    else:
        pid = _add_place(c, me["id"], p)
    c.commit()
    return 200, {"ok": True, "id": pid, "places": places_of(c, me["id"])}


# ---------------------------------------------------------------- the account

def orders_of(core, c, cid):
    """The customer's newest orders, in the shape the app keeps them on a phone."""
    m = core.market
    rows = c.execute("SELECT o.id, o.code, o.created_at, o.total, o.status FROM m_corders k JOIN m_orders o ON o.id=k.order_id"
                     " WHERE k.customer_id=? ORDER BY o.id DESC LIMIT %d" % MAX_ORDERS, (cid,)).fetchall()
    if not rows:
        return []
    ids = tuple(r["id"] for r in rows)
    marks, shops, items = ",".join("?" * len(ids)), {}, {}
    for s in c.execute("SELECT os.order_id, s.id, s.name, s.kind FROM m_order_shops os JOIN m_shops s ON s.id=os.shop_id WHERE os.order_id IN (%s) ORDER BY os.id" % marks, ids).fetchall():
        shops.setdefault(s["order_id"], []).append(s)
    for i in c.execute("SELECT oi.*, i.img AS img FROM m_order_items oi LEFT JOIN m_items i ON i.id=oi.item_id WHERE oi.order_id IN (%s) ORDER BY oi.id" % marks, ids).fetchall():
        fish = any(s["id"] == i["shop_id"] and s["kind"] == "fish" for s in shops.get(i["order_id"], ()))
        items.setdefault(i["order_id"], []).append({"item_id": i["item_id"], "q": i["qty"], "cut": i["cut"] or "", "name": (i["local_name"] if fish else "") or i["name"],
                                                    "img": i["img"] or m.photo_for(i["name"], i["local_name"]), "unit": i["unit"]})
    return [{"id": r["id"], "t": m.order_token(core, r["id"]), "ref": m.ref_of(r["id"]), "code": r["code"], "at": r["created_at"], "total": m.money(r["total"]),
             "status": r["status"], "shops": [s["name"] for s in shops.get(r["id"], ())], "items": items.get(r["id"], [])} for r in rows]


def view(core, c, me):
    return {"name": me["name"] or "", "phone": me["phone"], "places": places_of(c, me["id"]), "orders": orders_of(core, c, me["id"]), "saved": json.loads(me["saved"] or "[]")}


def saved_ids(v):
    return list(dict.fromkeys(x for x in (v if isinstance(v, list) else []) if type(x) is int and 0 < x < 2 ** 62))[:MAX_SAVED]


def ask_code(core, c, d, ip):
    phone = core.norm_phone(d.get("phone"))
    if not phone:
        return core.market.bad("phone", "Enter a 10-digit mobile number.")
    day = time.strftime("%Y-%m-%d", time.gmtime())
    sent = c.execute("SELECT COALESCE(SUM(sends),0) FROM m_codes WHERE day=?", (day,)).fetchone()[0]
    if not core.LIMITER.allow(("m-code-ip", ip), CODES_AN_HOUR * 4, 3600) or not core.LIMITER.allow(("m-code-phone", phone), CODES_AN_HOUR, 3600) or sent >= CODES_A_DAY:
        return 429, {"ok": False, "error": "rate", "message": "Too many codes for now. Wait an hour, or message us on WhatsApp."}
    code = "%06d" % secrets.randbelow(10 ** 6)
    c.execute("DELETE FROM m_codes WHERE day<?", (time.strftime("%Y-%m-%d", time.gmtime(time.time() - 86400)),))  # numbers that never logged in do not stay
    c.execute("INSERT INTO m_codes(phone,day,code_hash,made_at,tries,sends) VALUES(?,?,?,?,0,1) ON CONFLICT(phone) DO UPDATE SET"
              " sends=CASE WHEN m_codes.day=excluded.day THEN m_codes.sends+1 ELSE 1 END, day=excluded.day, code_hash=excluded.code_hash, made_at=excluded.made_at, tries=0",
              (phone, day, _sign(core, "code:%s:%s" % (phone, code)), int(time.time())))
    c.commit()
    if not send_code(core, phone, code):
        return 503, {"ok": False, "error": "sms", "message": "We could not send the code. Try again in a minute, or message us on WhatsApp."}
    return 200, dict({"ok": True, "phone": phone}, **({"test": code} if mode(core) == "test" else {}))


def log_in(core, c, d, ip):
    m, phone, code = core.market, core.norm_phone(d.get("phone")), re.sub(r"\D", "", str(d.get("code") or ""))
    if not phone or len(code) != 6:
        return m.bad("code", "Enter the 6 digits we sent you.")
    if not core.LIMITER.allow(("m-code-try", ip), 60, 3600):
        return 429, {"ok": False, "error": "rate", "message": "Too many tries. Wait an hour, or message us on WhatsApp."}
    # the try is counted before the code is compared, so guessing in parallel does not give more tries
    fresh = c.execute("UPDATE m_codes SET tries=tries+1 WHERE phone=? AND tries<? AND made_at>=?", (phone, CODE_TRIES, int(time.time()) - CODE_SECS)).rowcount
    c.commit()
    if not fresh:
        return 400, {"ok": False, "error": "old", "message": "That code does not work any more. Ask for a new one."}
    if not c.execute("UPDATE m_codes SET code_hash='', made_at=0 WHERE phone=? AND code_hash=?", (phone, _sign(core, "code:%s:%s" % (phone, code)))).rowcount:
        return m.bad("code", "That is not the code. Check it and try again.")
    now = core.now_iso()
    c.execute("INSERT INTO m_customers(created_at,seen_at,phone,name,saved,stamp) VALUES(?,?,?,?,?,?) ON CONFLICT(phone) DO UPDATE SET seen_at=excluded.seen_at",
              (now, now, phone, "", "[]", secrets.token_hex(8)))
    me = c.execute("SELECT * FROM m_customers WHERE phone=?", (phone,)).fetchone()
    _keep(core, c, me, d.get("keep") if isinstance(d.get("keep"), dict) else {})
    c.commit()
    me = c.execute("SELECT * FROM m_customers WHERE id=?", (me["id"],)).fetchone()
    return 200, {"ok": True, "token": _token(core, me), "me": view(core, c, me)}


def _keep(core, c, me, k):
    """Moves what the phone remembered from before the login into the account. What the account already has wins."""
    name = me["name"] or core.clean(k.get("name"), 60)
    saved = saved_ids(json.loads(me["saved"] or "[]") + saved_ids(k.get("saved")))
    c.execute("UPDATE m_customers SET name=?, saved=? WHERE id=?", (name, json.dumps(saved), me["id"]))
    have = places_of(c, me["id"])
    for d in (k.get("places") if isinstance(k.get("places"), list) else [])[:MAX_PLACES]:
        p, wrong = read_place(core, d)
        if wrong or len(have) >= MAX_PLACES or any(x["pin"] == p["pin"] and x["address"].lower() == p["address"].lower() for x in have):
            continue
        label, n = p["label"], 2
        while any(x["label"].lower() == p["label"].lower() for x in have):
            p["label"], n = "%s %d" % (label[:21], n), n + 1
        _add_place(c, me["id"], p)
        have.append(p)
    for o in (k.get("orders") if isinstance(k.get("orders"), list) else [])[:MAX_ORDERS]:
        oid = o.get("id") if isinstance(o, dict) and type(o.get("id")) is int else 0
        if 0 < oid < 2 ** 62 and hmac.compare_digest(str(o.get("t") or "").encode(), core.market.order_token(core, oid).encode()):  # only orders this phone placed
            c.execute("INSERT INTO m_corders(order_id,customer_id) SELECT id, ? FROM m_orders WHERE id=? ON CONFLICT DO NOTHING", (me["id"], oid))


def delete(core, c, me, d):
    """Deletes the account. The orders stay for the shops', riders' and our own accounts, without the name, number and address."""
    if d.get("sure") is not True:
        return core.market.bad("sure", "Say yes first.")
    mine = "SELECT order_id FROM m_corders WHERE customer_id=?"
    if c.execute("SELECT COUNT(*) FROM m_orders WHERE id IN (%s) AND status NOT IN ('delivered','cancelled')" % mine, (me["id"],)).fetchone()[0]:
        return 409, {"ok": False, "error": "live", "message": "You have an order on its way. Delete the account after it arrives."}
    c.execute("UPDATE m_orders SET name='', phone='', address='', notes='', ip_hash='', ua='' WHERE id IN (%s)" % mine, (me["id"],))
    c.execute("DELETE FROM m_doors WHERE order_id IN (%s)" % mine, (me["id"],))
    for t in ("m_corders", "m_cplaces"):
        c.execute("DELETE FROM %s WHERE customer_id=?" % t, (me["id"],))
    c.execute("DELETE FROM m_codes WHERE phone=?", (me["phone"],))
    c.execute("DELETE FROM m_customers WHERE id=?", (me["id"],))
    c.commit()
    return 200, {"ok": True}


# ---------------------------------------------------------------- where the phone is

def here(core, d):
    m = core.market
    lat, lng = spot(d)
    if lat is None:
        return 200, {"ok": True, "pin": "", "area": "", "km": {}}
    near = sorted((m.gap((lat, lng), at), pin) for pin, at in m.POINTS.items() if pin in core.demand.ZONES)[0]
    pins = [p for p in (d.get("pins") if isinstance(d.get("pins"), list) else [])[:MAX_PLACES] if isinstance(p, str) and p in m.POINTS]
    pin = near[1] if near[0] <= FAR_KM else ""
    return 200, {"ok": True, "pin": pin, "area": m.place_name(core, pin) if pin else "", "km": {p: round(m.gap((lat, lng), m.POINTS[p]), 1) for p in pins}}


# ---------------------------------------------------------------- routing

def handle(core, c, route, method, data, token, ip):
    """(status, answer) for here, me and me/...; None when the route is not one of these."""
    if route == "here" and method == "POST":
        if not core.LIMITER.allow(("m-here", ip), 120, 3600):
            return 429, {"ok": False, "error": "rate", "message": "Too many tries. Type your place instead."}
        return here(core, data)
    if route != "me" and not route.startswith("me/"):
        return None
    if not mode(core):
        return 404, {"ok": False, "error": "off", "message": "Login is not open yet."}
    if route in ("me/code", "me/login"):
        return ask_code(core, c, data, ip) if route == "me/code" else log_in(core, c, data, ip)
    me = who(core, c, token)
    if not me:
        return 401, {"ok": False, "error": "auth", "message": "Please log in again."}
    if route == "me" and method == "GET":
        out = {"ok": True, "me": view(core, c, me)}
        if int(token.split(".")[2]) - time.time() < STAY_DAYS * 43200:  # half of its time is gone: a new one, so a regular customer never logs in twice
            out["token"] = _token(core, me)
        if me["seen_at"][:10] != core.now_iso()[:10]:
            c.execute("UPDATE m_customers SET seen_at=? WHERE id=?", (core.now_iso(), me["id"]))
            c.commit()
        return 200, out
    if route == "me/save":
        if "name" in data:
            c.execute("UPDATE m_customers SET name=? WHERE id=?", (core.clean(data["name"], 60), me["id"]))
        if "saved" in data:
            c.execute("UPDATE m_customers SET saved=? WHERE id=?", (json.dumps(saved_ids(data["saved"])), me["id"]))
        c.commit()
        return 200, {"ok": True}
    if route == "me/place":
        return save_place(core, c, me, data.get("place") if isinstance(data.get("place"), dict) else {})
    if route == "me/place-remove":
        c.execute("DELETE FROM m_cplaces WHERE id=? AND customer_id=?", (data.get("id") if type(data.get("id")) is int else 0, me["id"]))
        c.commit()
        return 200, {"ok": True, "places": places_of(c, me["id"])}
    if route == "me/delete":
        return delete(core, c, me, data)
    return 404, {"ok": False, "error": "not_found"}
