"""The admin pages of the shops marketplace, in the sign-ups page's look (admin_shell.py).

/admin/market           five views by address: #orders #shops #riders #money #setup
/admin/market/shop?id=  one shop: its price list, its items and its details

Both are written whole by the server. Every change is a POST to /admin/market/api (market.admin_api); after it, and every 30
seconds, the page asks for itself again and swaps only the parts (data-part) that changed. A person who may only look gets the
same pages without the buttons and forms, and the server refuses their changes anyway."""
import html
import os
import re
from contextlib import closing
from datetime import datetime, timezone

try:
    from . import admin_shell as shell, market as m, price_list, team
except ImportError:
    import admin_shell as shell
    import market as m
    import price_list
    import team

esc, icon = html.escape, shell.icon
ART = {"fish": "shop-fish", "meat": "shop-meat", "veg": "shop-veg", "grocery": "shop-grocery"}
TINT = {"fish": "sky", "meat": "blush", "veg": "mint2", "grocery": "sand"}
ORDER_WORDS = {"placed": "New", "accepted": "Packing", "ready": "Packed", "picked": "On the way", "delivered": "Delivered", "cancelled": "Cancelled"}
SHOP_WORDS = {"new": "Waiting", "accepted": "Packing", "ready": "Packed", "picked": "Collected", "rejected": "Said no"}
TABS = (("#orders", "bag", "Orders"), ("#shops", "shop", "Shops"), ("#riders", "bike", "Riders"), ("#money", "rs", "Money"), ("#setup", "set", "Setup"))


# ---------------------------------------------------------------- small helpers

def inr(x):
    """₹1,50,000 with Indian commas; paise only when there are any."""
    x = float(x or 0)
    whole, _, rest = ("%.2f" % abs(x)).partition(".")
    if len(whole) > 3:
        whole = re.sub(r"(?<=\d)(?=(\d\d)+$)", ",", whole[:-3]) + "," + whole[-3:]
    return ("-" if x < 0 else "") + "₹" + whole + ("" if rest == "00" else "." + rest)


def count(n, one, many):
    return "%d %s" % (n, one if n == 1 else many)


def phone_text(p):
    return re.sub(r"^\+91(\d{5})(\d{5})$", r"+91 \1 \2", p or "")


def when(iso):
    """('2 Jan, 9:05 pm', '6 min ago')"""
    try:
        t = datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return iso or "", ""
    d, s = t.astimezone(m.IST), (datetime.now(timezone.utc) - t).total_seconds()
    ago = "just now" if s < 60 else "%d min ago" % (s // 60) if s < 3600 else "%d h ago" % (s // 3600) if s < 86400 else "%d d ago" % (s // 86400)
    return "%d %s, %d:%s" % (d.day, d.strftime("%b"), d.hour % 12 or 12, d.strftime("%M ") + ("am" if d.hour < 12 else "pm")), ago


def attrs(**k):
    return "".join(' data-%s="%s"' % (n.replace("_", "-"), esc(str(v))) for n, v in k.items() if v is not None)


def button(text, cls="btn", **data):
    return '<button type="button" class="%s"%s>%s</button>' % (cls, attrs(**data), text)


def reach(phone, who):
    """Call and WhatsApp, as two round buttons."""
    n = esc(re.sub(r"[^\d+]", "", phone or ""))
    return ('<span class="rc"><a href="tel:%s" aria-label="Call %s">%s</a><a class="w" href="https://wa.me/%s" target="_blank" rel="noopener" aria-label="WhatsApp %s">%s</a></span>'
            % (n, esc(who), icon("call"), n.lstrip("+"), esc(who), icon("chat")))


def chip(text, tone=""):
    return '<span class="cp %s">%s</span>' % (tone, text)


def initials(name):
    return esc("".join(w[0] for w in re.findall(r"\w+", name or "")[:2]).upper()) or "?"


def more_menu(label, *rows):
    return ('<details class="pop mm"><summary aria-label="More for %s">%s</summary><div class="pop-in">%s</div></details>' % (esc(label), icon("dots"), "".join(r for r in rows if r)))


def fee_text(f):
    if not f["free"]:
        return "%g%% fee" % f["after"]
    day = datetime.strptime(f["last"], "%Y-%m-%d") if f["last"] else None
    return "No fee until %d %s, then %g%%" % (day.day, day.strftime("%b"), f["after"]) if day else "No fee for %d days from the first order, then %g%%" % (f["days"], f["after"])


def qty_text(line):
    def n(q):
        return "%g" % q
    q, unit = line["qty"], line["unit"]
    if unit == "kg":
        size = "%s kg" % n(q) if line["packed"] is None or line["packed"] == q else "%s kg, packed %s kg" % (n(q), n(line["packed"]))
    else:
        size = n(q) if unit == "each" else count(int(q), unit, {"pack": "packs", "bunch": "bunches"}.get(unit, unit)) if q == int(q) else "%s %s" % (n(q), unit)
    text = "%s, %s%s" % (esc(line["name"]), size, " (%s)" % esc(line["cut"]) if line["cut"] else "")
    return "<s>%s</s> sold out" % text if line["out"] else text


# ---------------------------------------------------------------- orders

def order_shops(o, late):
    rows = ""
    for s in o["shops"]:
        quiet = s["status"] == "new" and o["status"] != "cancelled" and o["created_at"] <= late
        word = chip("No answer", "r") if quiet else chip(SHOP_WORDS.get(s["status"], esc(s["status"])), {"ready": "g", "picked": "g", "rejected": "r"}.get(s["status"], "a"))
        pin = '<span class="pn">Pickup PIN <b>%s</b></span>' % esc(s["pin"]) if s["status"] in ("accepted", "ready") and o["status"] != "cancelled" else ""
        rows += ('<li><div class="os-h"><b>%s</b><span class="am">%s</span></div><p>%s</p>%s<div class="os-f">%s%s</div></li>'
                 % (esc(s["name"]), inr(s["packed_total"] if s["packed_total"] is not None else s["subtotal"]), " · ".join(qty_text(i) for i in s["items"]),
                    '<p class="why">%s</p>' % esc(s["reject_reason"]) if s["reject_reason"] else "", word, pin))
        if quiet:
            rows = rows[:-11] + '<a class="btn mini call" href="tel:%s">%sCall the shop</a></div></li>' % (esc(s["phone"]), icon("call"))
    return '<ul class="os">%s</ul>' % rows


def order_body(o, late):
    fee = "delivery %s" % inr(o["delivery_fee"]) if o["delivery_fee"] else "free delivery"
    return ('<div class="oc"><span class="av customer">%s</span><div class="who"><b>%s</b><span>%s</span><span class="ad">%s%s, %s</span>%s%s</div>%s</div>%s'
            '<div class="om"><b>%s</b><span>%s%s, pays by %s</span><span class="cd">Door code <b>%s</b></span></div>'
            % (initials(o["name"]), esc(o["name"] or "No name"), esc(phone_text(o["phone"])), esc(o["address"]), ", " + esc(o["landmark"]) if o["landmark"] else "", esc((o["area"] + " " + o["postal"]).strip()),
               '<span class="nt">Ordered by %s, %s</span>' % (esc(o["by"]["name"] or "a customer"), esc(phone_text(o["by"]["phone"]))) if o["by"] else "",
               "".join('<span class="nt">“%s”</span>' % esc(x) for x in (o["notes"], o["door_note"]) if x), reach(o["phone"], o["name"] or "the customer"), order_shops(o, late),
               inr(o["total"]), fee, ", tip %s" % inr(o["tip"]) if o["tip"] else "", "UPI" if o["pay_mode"] == "upi" else "cash", esc(o["code"])))


def live_order(o, late, riders, edit):
    at, ago = when(o["created_at"])
    step = {"placed": 1, "accepted": 2, "ready": 3, "picked": 4}.get(o["status"], 1)
    name = next((r["name"] for r in riders if r["id"] == o["rider_id"]), "")
    if edit:
        opts = '<option value="">No rider yet</option>' + "".join(
            '<option value="%d"%s>%s%s</option>' % (r["id"], " selected" if r["id"] == o["rider_id"] else "", esc(r["name"]), "" if r["online"] else " (offline)")
            for r in riders if r["active"] or r["id"] == o["rider_id"])
        foot = ('<div class="or"><label class="st"><span class="sr">Rider for %s</span><select data-rider="%d">%s</select></label>%s</div>'
                % (o["ref"], o["id"], opts, button("Cancel order", "btn bad", do="cancel_order", id=o["id"], name=o["ref"])))
    else:
        foot = '<div class="or"><span class="sub">%s</span></div>' % ("Rider: " + esc(name) if name else "No rider yet")
    return ('<article class="tile white od" id="o%d"><div class="oh"><div><h2>%s</h2><p class="sub">%s, %s</p></div>%s%s</div>'
            '<div class="trk" role="img" aria-label="Step %d of 5: %s">%s</div>%s%s</article>'
            % (o["id"], o["ref"], at, ago, chip("demo") if o["demo"] else "", chip(ORDER_WORDS.get(o["status"], esc(o["status"])), "l"), step, ORDER_WORDS.get(o["status"], ""),
               "".join('<i class="%s"></i>' % ("on" if i <= step else "") for i in range(1, 6)), order_body(o, late), foot))


def done_order(o, late, rider_names):
    at, _ = when(o["created_at"])
    ok = o["status"] == "delivered"
    return ('<li><details id="d%d"><summary><span class="dt"><b>%s</b><span>%s</span></span><span class="dw"><b>%s</b><span>%s</span></span>%s<b class="am">%s</b>%s</summary><div class="db">%s%s</div></details></li>'
            % (o["id"], o["ref"], at, esc(o["name"] or "No name"), esc(", ".join(s["name"] for s in o["shops"])), chip("Delivered", "g") if ok else chip("Cancelled", "r"), inr(o["total"]),
               '<svg class="i ch" aria-hidden="true"><use href="#i-chev"/></svg>',
               '<p class="why">%s</p>' % esc(o["cancel_reason"]) if o["cancel_reason"] else "",
               order_body(o, late) + ('<p class="sub" style="margin-top:12px">Rider: %s</p>' % esc(rider_names[o["rider_id"]]) if o["rider_id"] in rider_names else "")))


def orders_view(D, edit):
    live, late = D["live"], D["late"]
    quiet = [(o, s) for o in live for s in o["shops"] if s["status"] == "new" and o["created_at"] <= late]
    waiting = [o for o in live if o["status"] == "ready" and not o["rider_id"]]
    go = '<a class="btn-go" href="%s">%s<span class="go">%s</span></a>'
    if quiet:
        o, s = quiet[0]
        big, text = ("A shop is not answering." if len(quiet) == 1 else "%d shops are not answering." % len(quiet)), "%s got order <span class=nb>%s</span> %s." % (esc(s["name"]), o["ref"], when(o["created_at"])[1])
        act = go % ("tel:" + esc(s["phone"]), "Call the shop", icon("call"))
    elif waiting:
        big, text = ("An order needs a rider." if len(waiting) == 1 else "%d orders need a rider." % len(waiting)), "<span class=nb>%s</span> is packed and waiting." % waiting[0]["ref"]
        act = button('See the order<span class="go">%s</span>' % icon("go"), "btn-go", to="o%d" % waiting[0]["id"])
    elif live:
        big, text, act = count(len(live), "order", "orders") + " on the go.", "Every shop has answered.", ""
    elif not [s for s in D["shops"] if s["active"] and not s["demo"]]:
        big, text = "Add your first shop.", "Its name, its place, then paste its price list."
        act = button('Add a shop<span class="go">%s</span>' % icon("plus"), "btn-go", do="add_shop") if edit else ""
    else:
        big, text, act = "All quiet.", "New orders show here by themselves.", ""
    open_n, on = sum(1 for s in D["shops"] if s["active"] and s["is_open"]), sum(1 for r in D["riders"] if r["active"] and r["online"])
    nums = ('<div class="quad"><div class="tile num lime"><span class="l">Orders today</span><b>%d</b><span class="m">%s in all</span></div>'
            '<div class="tile num sand"><span class="l">Worth today</span><b class="rs">%s</b><span class="m">Cancelled ones left out</span></div>'
            '<a class="tile num blush" href="#shops"><span class="l">Shops open</span><b>%d</b><span class="m">of %d</span><img src="/img/home/shop-veg.webp" alt="" width="360" height="330"></a>'
            '<a class="tile num mint2" href="#riders"><span class="l">Riders online</span><b>%d</b><span class="m">of %d</span><img class="a-rider" src="/img/home/rider.webp" alt="" width="506" height="754"></a></div>'
            % (D["today_n"], "{:,d}".format(D["all_n"]), inr(D["today_sum"]), open_n, sum(1 for s in D["shops"] if s["active"]), on, sum(1 for r in D["riders"] if r["active"])))
    todo = "".join('<li><%s><span class="d">%s</span><span><b>%s</b><span>%s</span></span>%s</%s></li>' % (('a href="%s"' % to) if to else "div", icon(ic), t, x, icon("go") if to else "", "a" if to else "div")
                   for ic, t, x, to in D["todo"])
    done = "".join(done_order(o, late, D["rider_names"]) for o in D["done"])
    return ('<div class="bento"><div class="tile hero w7"><div class="hero-t"><h1><i>Right now.</i><b>%s</b></h1><p>%s</p>%s</div>'
            '<img class="hero-line" src="/img/home/line-low.webp" alt="" width="1065" height="290"><img class="hero-art" src="/img/home/rider.webp" alt="" width="506" height="754"></div>%s</div>'
            '%s<div class="bento" style="margin-top:var(--gap)"><div class="tile white w8"><div class="th"><div><h2>Finished</h2><p class="sub">The newest 60 orders are kept on this page</p></div></div>%s</div>'
            '<div class="tile ink w4"><div class="th"><h2>Worth doing next</h2></div><ul class="todo">%s</ul></div></div>'
            % (big, text, act, nums,
               '<h2 class="sec">On the go</h2><div class="ods">%s</div>' % "".join(live_order(o, late, D["riders"], edit) for o in live) if live else "",
               '<ul class="dn">%s</ul>' % done if done else '<div class="empty"><b>No finished orders yet</b>Delivered and cancelled orders move here.</div>',
               todo or '<li><div><span class="d">%s</span><span><b>Everything is in order</b><span>Nothing needs you now</span></span></div></li>' % icon("ok")))


# ---------------------------------------------------------------- shops and riders

def shop_menu(s, edit):
    """The less common things to do with a shop."""
    if not edit:
        return ""
    k = {"id": s["id"], "name": s["name"]}
    return more_menu(s["name"], button("New login PIN<small>If the owner forgot it</small>", "", do="shop_pin", **k), button("Days with no fee", "", do="shop_free", **k),
                     button("Turn off<small>Customers no longer see it</small>", "bad", do="shop_active", on=0, **k) if s["active"] else button("Turn on again", "", do="shop_active", on=1, **k))


def open_switch(s, edit):
    if not s["active"]:
        return chip("Turned off", "r")
    if not edit:
        return chip("Open", "g") if s["is_open"] else chip("Closed")
    return ('<button type="button" class="sw" role="switch" aria-checked="%s" aria-label="%s is open"%s><i></i><span>%s</span></button>'
            % ("true" if s["is_open"] else "false", esc(s["name"]), attrs(do="shop_open", id=s["id"], name=s["name"], on=0 if s["is_open"] else 1, nolicence=None if m.fssai_of(s) or s["demo"] else 1), "Open" if s["is_open"] else "Closed"))


def shop_card(s, D, edit):
    place = (s["area"] + " " + (D["shop_pins"].get(s["id"]) or m.OLD_AREAS.get(s["area"], ""))).strip()
    fix = [] if s["demo"] else [x for x, bad in (("No FSSAI number", not m.fssai_of(s)), ("No items yet", not s["n_items"])) if bad]
    tags = ["all", "off" if not s["active"] else "open" if s["is_open"] else "closed"] + (["fix"] if fix else [])
    return ('<article class="tile sc %s%s" data-f="%s" data-q="%s"><img src="/img/home/%s.webp" alt="" loading="lazy" width="360" height="330"><h2><a href="/admin/market/shop?id=%d">%s</a></h2>'
            '<p class="sub">%s, %s</p><div class="cps">%s%s%s</div><p class="fe">%s</p><div class="sb2">%s%s%s</div></article>'
            % (TINT[s["kind"]], "" if s["active"] else " offed", " ".join(tags), esc(" ".join((s["name"], m.KIND_NAMES[s["kind"]], place, s["phone"], s["address"] or "")).lower()), ART[s["kind"]],
               s["id"], esc(s["name"]), m.KIND_NAMES[s["kind"]], esc(place), chip("demo") if s["demo"] else "", chip(count(s["n_items"], "item", "items")) if s["n_items"] else "", "".join(chip(x, "r") for x in fix),
               esc(fee_text(D["fees"][s["id"]])), open_switch(s, edit), reach(s["phone"], s["name"]), shop_menu(s, edit)))


def shops_view(D, edit):
    L = D["shops"]
    n_open, off = sum(1 for s in L if s["active"] and s["is_open"]), sum(1 for s in L if not s["active"])
    closed = len(L) - n_open - off
    head = "No shops yet." if not L else "%d open%s." % (n_open, ", %d closed" % closed if closed else "")
    cards = "".join(shop_card(s, D, edit) for s in sorted(L, key=lambda s: (not s["active"], -s["id"])))
    return ('<div class="vh"><h1><i>Your shops.</i><b>%s</b></h1></div>%s<div class="scs">%s</div><p class="empty none" hidden><b>No shop like that</b>Try another name, place or PIN code.</p>'
            % (head, "", cards) if L else
            '<div class="vh"><h1><i>Your shops.</i><b>None yet.</b></h1></div><div class="empty"><b>Add the first one</b>It takes its name, its place and its price list.</div>')


def rider_card(r, D, edit):
    pin, k = D["rider_pins"].get(r["id"]), {"id": r["id"], "name": r["name"]}
    owed, cash = D["rider_money"][r["id"]]
    state = chip("Turned off", "r") if not r["active"] else chip("Online", "g") if r["online"] else chip("Offline")
    place = '<p class="wf">Works from <b>%s %s</b></p>' % (esc(m.place_name(D["core"], pin)), esc(pin)) if pin else '<p class="wf bad">No place set, so this rider is offered every order.</p>'
    money = " · ".join(x for x in ("you owe %s" % inr(owed) if owed > 0 else "", "holds %s cash" % inr(cash) if cash > 0 else "") if x)
    menu = more_menu(r["name"], button("Change place", "", do="rider_place", pin=pin, **k), button("New login PIN", "", do="rider_pin", **k),
                     button("Turn off<small>They can no longer log in</small>", "bad", do="rider_active", on=0, **k) if r["active"] else button("Turn on again", "", do="rider_active", on=1, **k)) if edit else ""
    return ('<article class="tile rc1%s"><div class="oc"><span class="av rider">%s</span><div class="who"><b>%s</b><span>%s</span></div>%s</div>%s<p class="fe">%s</p><div class="sb2">%s%s%s</div></article>'
            % ("" if r["active"] else " offed", initials(r["name"]), esc(r["name"]), esc(phone_text(r["phone"])), chip("demo") + state if r["demo"] else state, place,
               '<a class="lk" href="#money">%s</a>' % (money[:1].upper() + money[1:]) if money else "Nothing to settle",
               button("Set place", "btn pri", do="rider_place", **k) if edit and not pin and r["active"] else "<span></span>", reach(r["phone"], r["name"]), menu))


def riders_view(D, edit):
    L = D["riders"]
    on = sum(1 for r in L if r["active"] and r["online"])
    return ('<div class="vh vh-r"><h1><i>Your riders.</i><b>%s</b></h1></div>%s'
            % ("%d online now." % on if L else "None yet.",
               '<div class="scs">%s</div>' % "".join(rider_card(r, D, edit) for r in sorted(L, key=lambda r: (not r["active"], not r["online"], r["name"]))) if L else
               '<div class="empty"><b>Add the first rider</b>A rider is offered orders from shops within %g km of the place they work from.</div>' % m.RIDER_KM))


# ---------------------------------------------------------------- money and setup

def money_view(D, edit):
    dues = D["dues"]
    shops, riders, cash = (sum(d[3] for d in dues if d[0] == "shop" and d[3] > 0), sum(d[3] for d in dues if d[0] == "rider" and d[3] > 0), sum(d[4] for d in dues))
    rows = ""
    for party, pid, name, owed, held, kind in sorted(dues, key=lambda d: (d[0] != "shop", -d[3])):
        if not owed and not held:
            continue
        k = {"id": pid, "name": name}
        b = button("Cash received", "btn", do="cash_in", amount="%g" % held, **k) if edit and held >= 1 else ""
        b += button("Mark paid", "btn pri", do="pay", party=party, amount="%g" % owed, **k) if edit and owed >= 1 else ""
        says = ["You owe <b>%s</b>" % inr(owed) if owed > 0 else "Paid <b>%s</b> ahead" % inr(-owed) if owed < 0 else "", ("holds" if owed else "Holds") + " <b>%s</b> cash" % inr(held) if held > 0 else ""]
        face = '<span class="fc %s"><img src="/img/home/%s.webp" alt="" width="360" height="330"></span>' % (TINT[kind], ART[kind]) if party == "shop" else '<span class="av rider">%s</span>' % initials(name)
        rows += '<li>%s<div class="who"><b>%s</b><span>%s</span></div><div class="mb">%s</div></li>' % (face, esc(name), ", ".join(x for x in says if x), b)
    upi = "".join('<li><div class="who"><b>%s</b><span>%s, %s, %s</span></div>%s</li>'
                  % (inr(r["amount"]), m.ref_of(r["order_id"]), esc(D["rider_names"].get(r["party_id"], "")), when(r["created_at"])[0], button("Seen in bank", "btn mini", do="upi_seen", id=r["id"]) if edit else "") for r in D["upi_open"])
    paid = "".join('<li><div class="who"><b>%s</b><span>%s%s, %s</span></div>%s</li>'
                   % (inr(r["amount"]), ("To " if r["kind"] == "payout" else "Cash from ") + esc((D["shop_names"] if r["party"] == "shop" else D["rider_names"]).get(r["party_id"], "")),
                      ", " + esc(r["ref"]) if r["ref"] else "", when(r["created_at"])[0], button("Undo", "btn mini", do="undo_money", id=r["id"], name=inr(r["amount"])) if edit else "") for r in D["paid"])
    owe = shops + riders
    return ('<div class="vh"><h1><i>Money to settle.</i><b>%s</b></h1></div><div class="bento">'
            '<div class="tile num lime"><span class="l">To shops</span><b class="rs">%s</b><span class="m">Sales, less your fee</span></div><div class="tile num mint2"><span class="l">To riders</span><b class="rs">%s</b><span class="m">Trips and tips</span></div>'
            '<div class="tile num sand"><span class="l">Cash riders hold</span><b class="rs">%s</b><span class="m">Yours, from customers</span></div><div class="tile num sky"><span class="l">UPI to check</span><b>%d</b><span class="m">Paid at the door</span></div>'
            '<div class="tile white w7"><div class="th"><div><h2>Shops and riders</h2><p class="sub">Pay from your bank or UPI app first, then press Mark paid.</p></div></div>%s</div>'
            '<div class="stack w5"><div class="tile"><div class="th"><div><h2>UPI to check</h2><p class="sub">%s</p></div></div>%s</div><div class="tile"><div class="th"><div><h2>Recent payments</h2></div></div>%s</div></div></div>'
            % ("You owe %s." % inr(owe) if owe > 0 else "All settled.", inr(shops), inr(riders), inr(cash), len(D["upi_open"]),
               '<ul class="ml">%s</ul>' % rows if rows else '<div class="empty"><b>Nothing to settle</b>It fills as orders are delivered.</div>',
               "Find each one in your bank, then press Seen in bank." if m.UPI_ID else "UPI is off, so customers pay cash.",
               '<ul class="ml">%s</ul>' % upi if upi else '<p class="nobody">None waiting.</p>', '<ul class="ml">%s</ul>' % paid if paid else '<p class="nobody">None yet.</p>'))


def setup_view(D, core, who, edit):
    def rows(*r):
        return '<ul class="rows kv">%s</ul>' % "".join("<li><b>%s</b><span class=v>%s</span>%s</li>" % (a, b, '<span class="x2">%s</span>' % c if c else "") for a, b, c in r)
    wait = "%d minutes" % (m.ANSWER_SECS // 60) if m.ANSWER_SECS >= 120 and m.ANSWER_SECS % 60 == 0 else "%d seconds" % m.ANSWER_SECS
    setup = ' Connect it in <a class="lk" href="/admin/leads#setup">Sign-ups, Setup</a>.' if team.allowed(who, "setup") else ""
    demo_ok, has_demo = not core.ON_VERCEL or os.environ.get("FK_M_DEMO") == "1", any(x["demo"] for x in D["shops"] + D["riders"])
    demo = ""
    if edit and (demo_ok or has_demo):
        demo = ('<div class="tile sand"><div class="th"><div><h2>Pretend shops</h2></div></div><p class="sub" style="margin-bottom:14px">Four shops and a rider marked “demo”, to try the three apps. Their mobiles are 90000 00001 to 90000 00004, and 90000 00009 for the rider; the login PIN is %s. Remove them before real customers arrive.</p><div class="acts">%s%s</div></div>'
                % (m.DEMO_PIN, button("Add them", do="demo_add") if demo_ok else "", button("Remove them", "btn bad", do="demo_remove") if has_demo else ""))
    return ('<div class="vh"><h1><i>How it</i><b>runs now.</b></h1></div><div class="bento"><div class="tile mint w7"><div class="th"><div><h2>Prices and pay</h2><p class="sub">Examples to start with. Change them with the FK_M_ settings in Vercel.</p></div></div>%s</div>'
            '<div class="stack w5"><div class="tile %s"><div class="th"><h2>When a shop is silent</h2></div><p>%s</p></div><div class="tile %s"><div class="th"><h2>Complaints</h2></div><p>%s</p></div><div class="tile %s"><div class="th"><h2>UPI at the door</h2></div><p>%s</p></div>%s%s</div></div>'
            % (rows(("Delivery from one shop", inr(m.DELIVERY_FEE), ""), ("Each extra shop in the order", inr(m.EXTRA_SHOP_FEE), ""), ("Free delivery from", inr(m.FREE_DELIVERY_OVER), ""),
                    ("Shop fee", "%g%%" % m.SHOP_FEE_PCT, "Nothing for the first %d days" % m.FREE_DAYS), ("Rider pay for a trip", inr(m.RIDER_TRIP_PAY), "And %s for each extra pickup" % inr(m.RIDER_EXTRA_PICKUP)),
                    ("For each km after %g" % m.RIDER_KM_FREE, inr(m.RIDER_KM_PAY), "From the farthest shop, past the others, to the door. An estimate from the PIN codes"),
                    ("A home sees shops within", "%g km" % m.RANGE_KM, "In a straight line"), ("A rider is offered orders within", "%g km" % m.RIDER_KM, "From the place they work from, in a straight line")),
               "sky" if D["alerts_on"] else "blush", "If a shop does not answer in %s, FrescoKart sends you a Telegram." % wait if D["alerts_on"] else "Telegram is not connected, so nobody is told when a shop does not answer." + setup,
               "sky" if m.HELP_NAME else "blush", "The customer app says <b>%s</b> answers complaints." % esc(m.HELP_NAME) if m.HELP_NAME else "No name yet. Set FK_M_HELP_NAME in Vercel to the person who answers complaints, and the customer app shows it.",
               "sky" if m.UPI_ID else "blush", "Customers can pay the rider by UPI. It goes to <b>%s</b>." % esc(m.UPI_ID) if m.UPI_ID else "UPI is off, so customers can choose only cash. Set FK_M_UPI_ID in Vercel to offer it.",
               '<div class="tile"><div class="th"><h2>Open an app</h2></div><div class="acts">%s</div></div>' % "".join('<a class="btn" href="%s" target="_blank" rel="noopener">%s</a>' % (to, name) for name, to in shell.APPS), demo))


# ---------------------------------------------------------------- the page with the five views

def look(core):
    """Everything the page shows, read once."""
    m.unanswered(core)
    with closing(core.db()) as c:
        m.book(c, core)
        shops = [dict(s) for s in c.execute("SELECT s.*, (SELECT COUNT(*) FROM m_items i WHERE i.shop_id=s.id) AS n_items FROM m_shops s ORDER BY s.id").fetchall()]
        riders = [dict(r) for r in c.execute("SELECT * FROM m_riders ORDER BY id").fetchall()]
        # every order still running, however old, and the newest 60
        ids = [r["id"] for r in c.execute("SELECT id FROM m_orders WHERE status NOT IN ('delivered','cancelled') ORDER BY id DESC LIMIT 200").fetchall()]
        new = [r["id"] for r in c.execute("SELECT id FROM m_orders ORDER BY id DESC LIMIT 60").fetchall()]
        orders = [m.order_detail(c, i, "admin") for i in sorted(set(ids + new), reverse=True)]
        today = c.execute("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS t FROM m_orders WHERE status!='cancelled' AND created_at>=?", (m.today_start_utc(),)).fetchone()
        rider_money = {r["id"]: (m.rider_owed(c, r["id"]), m.rider_cash(c, r["id"])) for r in riders}
        D = {"core": core, "shops": shops, "riders": riders, "rider_money": rider_money, "late": m.ago_utc(m.ANSWER_SECS),
             "live": [o for o in orders if o["status"] not in ("delivered", "cancelled")], "done": [o for o in orders if o["status"] in ("delivered", "cancelled")][:60],
             "today_n": today["n"], "today_sum": today["t"], "all_n": c.execute("SELECT COUNT(*) AS n FROM m_orders").fetchone()["n"],
             "dues": [("shop", s["id"], s["name"], m.shop_owed(c, s["id"]), 0.0, s["kind"]) for s in shops] + [("rider", r["id"], r["name"]) + rider_money[r["id"]] + ("",) for r in riders],
             "upi_open": c.execute("SELECT * FROM m_money WHERE kind='upi' AND checked_at IS NULL ORDER BY id DESC LIMIT 60").fetchall(),
             "paid": c.execute("SELECT * FROM m_money WHERE kind IN ('payout','cash_in') AND void_at IS NULL ORDER BY id DESC LIMIT 30").fetchall(),
             "fees": {s["id"]: m.fee_view(core, m.terms_of(c, s["id"]), s["fee_pct"]) for s in shops},
             "shop_pins": m.pins_of(c, "shop"), "rider_pins": m.pins_of(c, "rider")}
        tg = core.demand
        D["alerts_on"] = bool(tg.TG_TOKEN and tg._tg_chat(tg.settings(c)))
    D["rider_names"], D["shop_names"] = {r["id"]: r["name"] for r in riders}, {s["id"]: s["name"] for s in shops}
    real = [s for s in shops if s["active"] and not s["demo"]]
    lic, empty, lost = [s for s in real if not m.fssai_of(s)], [s for s in real if not s["n_items"]], [r for r in riders if r["active"] and r["id"] not in D["rider_pins"]]
    demos = [s for s in shops if s["demo"] and s["active"]]
    D["todo"] = [t for t in (
        lic and ("warn", "%s no FSSAI number" % (esc(lic[0]["name"]) + " has" if len(lic) == 1 else "%d shops have" % len(lic)), "The law asks for it before a shop sells online", "/admin/market/shop?id=%d" % lic[0]["id"] if len(lic) == 1 else "#shops"),
        empty and ("sheet", "%s no items" % (esc(empty[0]["name"]) + " has" if len(empty) == 1 else "%d shops have" % len(empty)), "Paste the price list", "/admin/market/shop?id=%d#list" % empty[0]["id"] if len(empty) == 1 else "#shops"),
        lost and ("pin", "%s no place" % (esc(lost[0]["name"]) + " has" if len(lost) == 1 else "%d riders have" % len(lost)), "So every order is offered to them", "#riders"),
        D["upi_open"] and ("rs", "%s to check" % count(len(D["upi_open"]), "UPI payment", "UPI payments"), "Find it in your bank", "#money"),
        demos and ("shop", "Pretend shops are on", "Real customers near them can see them", "#setup"),
        not D["alerts_on"] and ("bell", "Telegram is not connected", "Nobody is told when a shop is silent", "#setup"),
    ) if t]
    return D


def render_admin(core, who):
    edit, D = team.allowed(who, "shops", "edit"), look(core)
    note = "" if edit else '<p class="tile sand ro-note"><b>View only.</b> The main admin decides who can change things here.</p>'
    n, fix = {k: sum(1 for s in D["shops"] if t(s)) for k, t in (("all", lambda s: True), ("open", lambda s: s["active"] and s["is_open"]), ("closed", lambda s: s["active"] and not s["is_open"]), ("off", lambda s: not s["active"]))}, 0
    fix = sum(1 for s in D["shops"] if not s["demo"] and (not m.fssai_of(s) or not s["n_items"]))
    chips = "".join('<button type="button" class="chip" data-show="%s" aria-pressed="%s">%s <em>%d</em></button>' % (k, "true" if k == "all" else "false", t, x)
                    for k, t, x in (("all", "All", n["all"]), ("open", "Open", n["open"]), ("closed", "Closed", n["closed"]), ("fix", "Something missing", fix), ("off", "Turned off", n["off"])) if x or k == "all")
    tools = '<div class="fil one"><div class="srch">%s<input class="in" type="search" id="q" placeholder="Name, place or PIN code" aria-label="Search shops" autocomplete="off"></div></div>' % icon("find")
    views = (("orders", orders_view(D, edit)), ("shops", shops_view(D, edit)), ("riders", riders_view(D, edit)), ("money", money_view(D, edit)), ("setup", setup_view(D, core, who, edit)))
    main = note
    for key, body in views:
        if key == "shops" and D["shops"]:  # the search box stays put while the cards below it change
            i = body.index('<div class="scs">')
            body = '<div data-part id="p_sh">%s</div><div class="scroll" id="chips" data-part role="group" aria-label="Which shops">%s</div>%s<div data-part id="p_sc">%s</div>' % (body[:i], chips, tools, body[i:])
        else:
            body = '<div data-part id="p_%s">%s</div>' % (key, body)
        main += '<section class="view" id="v_%s"%s>%s</section>' % (key, "" if key == "orders" else " hidden", body)
    quiet = sum(1 for o in D["live"] for s in o["shops"] if s["status"] == "new" and o["created_at"] <= D["late"])
    main += '<div data-part id="p_n" hidden><span id="quiet">%s</span></div>' % (quiet or "")
    add = '<button type="button" class="add" id="add" data-do="add_shop" aria-label="Add shop">%s<span>Add shop</span></button>' % icon("plus") if edit else ""
    return shell.page(who, "Shops", "FrescoKart shops", main, tabs=[(to, ic, name, i == 0) for i, (to, ic, name) in enumerate(TABS)], add=add, css=CSS, js=ACTIONS_JS + LIST_JS, extra=add_sheets() if edit else "")


def kind_picks(now="fish"):
    return '<fieldset class="kds"><legend class="lab">What it sells</legend>%s</fieldset>' % "".join(
        '<label class="%s"><input type="radio" name="kind" value="%s"%s><img src="/img/home/%s.webp" alt="" width="360" height="330"><span>%s</span></label>'
        % (TINT[k], k, " checked" if k == now else "", ART[k], {"meat": "Meat", "veg": "Vegetables"}.get(k, m.KIND_NAMES[k])) for k in m.KINDS)


def field(label, name, value="", more="", hint="", cls=""):
    return ('<label class="fl %s"><span>%s%s</span><input class="in" name="%s" value="%s" autocomplete="off" %s></label>'
            % (cls, label, " <small>%s</small>" % hint if hint else "", name, esc(str(value)), more))


def pin_field(value="", label="Postal PIN code"):
    """A PIN box that says which place it is, and finds the PIN when a place name is typed."""
    return ('<div class="pf"><label class="fl"><span>%s <small>or type the place name</small></span><input class="in" name="pincode" value="%s" maxlength="40" autocomplete="off" placeholder="691001" data-pinbox></label><div class="ph" role="status"></div></div>'
            % (label, esc(str(value))))


def add_sheets():
    def sheet(sid, title, sub, inner, go):
        return ('<dialog class="sheet" id="%s" aria-labelledby="%s_h"><form class="sh-in" novalidate data-form="%s"><div class="th" style="margin:0"><div><h2 id="%s_h" style="font-size:26px">%s</h2><p class="sub">%s</p></div>'
                '<button type="button" class="x" data-close aria-label="Close">%s</button></div>%s<span class="msg no" role="alert"></span>'
                '<button type="submit" class="btn-go">%s<span class="go">%s</span></button></form></dialog>' % (sid, sid, sid, sid, title, sub, icon("x"), inner, go, icon("go")))
    login = field("Login PIN for the app", "pin", "", 'inputmode="numeric" maxlength="6" placeholder="4 to 6 digits"', "the owner types it")
    return (sheet("add_shop", "Add a shop", "Next comes its price list. It stays closed until you open it.",
                  field("Shop name", "name", "", 'maxlength="80"') + kind_picks() + pin_field()
                  + field("Place customers know", "place", "", 'maxlength="40" placeholder="Chinnakada"', "if different")
                  + field("Street and landmark", "address", "", 'maxlength="160"') + '<div class="two">%s%s</div>' % (field("Owner's mobile", "phone", "", 'inputmode="tel" type="tel"'), login.replace(' <small>the owner types it</small>', "").replace("Login PIN for the app", "Login PIN"))
                  + field("FSSAI number", "fssai", "", 'inputmode="numeric" placeholder="14 digits"', "customers can see it")
                  + '<details class="how"><summary>Fee and smallest order</summary><div class="two three">%s%s%s</div></details>' % (
                      field("Fee %", "fee_pct", "%g" % m.SHOP_FEE_PCT, 'inputmode="decimal"'), field("Free days", "free_days", m.FREE_DAYS, 'inputmode="numeric"'), field("Min. order ₹", "min_order", 0, 'inputmode="numeric"')),
                  "Add, then its prices")
            + sheet("add_rider", "Add a rider", "The rider is offered orders from shops within %g km of this place." % m.RIDER_KM,
                    field("Name", "name", "", 'maxlength="60"') + field("Mobile", "phone", "", 'inputmode="tel" type="tel"', "used to log in") + pin_field(label="PIN code they work from") + login.replace("the owner types it", "the rider types it"), "Add the rider"))


# ---------------------------------------------------------------- one shop

def render_shop(core, sid, who):
    """The page of one shop, or "" when there is no such shop."""
    edit = team.allowed(who, "shops", "edit")
    with closing(core.db()) as c:
        s = c.execute("SELECT * FROM m_shops WHERE id=?", (sid,)).fetchone()
        if not s:
            return ""
        s = dict(s)
        items = c.execute("SELECT * FROM m_items WHERE shop_id=? ORDER BY section, sort, id", (sid,)).fetchall()
        row = c.execute("SELECT pin FROM m_places WHERE party='shop' AND party_id=?", (sid,)).fetchone()
        fee, owed = m.fee_view(core, m.terms_of(c, sid), s["fee_pct"]), m.shop_owed(c, sid)
    pin = row["pin"] if row else m.OLD_AREAS.get(s["area"], "")
    sees = sorted({m.place_name(core, p) for p in m.POINTS if m.near(p, pin, m.RANGE_KM)})
    example = {(n, p) for n, _, _, _, p, _, _ in m.STARTER[s["kind"]]}
    untouched, out = sum((i["name"], i["price"]) in example for i in items), sum(not i["in_stock"] for i in items)
    untouched *= untouched * 2 >= len(items)  # one or two can match by chance: that is no reason to warn
    lic = m.fssai_of(s)
    fixes = [x for x in (not lic and ("No FSSAI number", "The law asks for it before a shop sells online. Add it under Details."), not items and ("No items yet", "Paste or type the price list below."),
                         not pin and ("No postal PIN code", "No home can see this shop until it has one. Add it under Details."),
                         untouched and ("%s FrescoKart's example price" % ("1 item still has" if untouched == 1 else "%d items still have" % untouched), "Check them with the shop.")) if x]
    state = ('<div class="tile blush"><div class="th"><h2>%s</h2></div><ul class="rows fx">%s</ul></div>' % ("Worth fixing" if s["is_open"] else "Before it opens", "".join("<li><b>%s</b><span>%s</span></li>" % x for x in fixes))) if fixes \
        else '<div class="tile lime"><div class="th"><h2>Ready to sell</h2></div><p>%s, and the FSSAI number is in.</p></div>' % count(len(items), "item", "items")
    hero = ('<div class="tile hero sh %s w7"><div class="hero-t"><h1><i>%s in %s</i><b>%s</b></h1><div class="cps">%s%s%s%s</div><p class="fe">%s</p><div class="sb2">%s%s%s</div></div><img class="hero-art" src="/img/home/%s.webp" alt="" width="360" height="330"></div>'
            % (TINT[s["kind"]], m.KIND_NAMES[s["kind"]], esc(s["area"]), esc(s["name"]), chip("demo") if s["demo"] else "", chip("%s%s" % (count(len(items), "item", "items"), ", %d sold out" % out if out else "")),
               chip("FSSAI " + lic, "g") if lic else "", chip("You owe " + inr(owed), "a") if owed > 0 else "", esc(fee_text(fee)), open_switch(s, edit), reach(s["phone"], s["name"]), shop_menu(s, edit), ART[s["kind"]]))
    seen = ('<div class="tile"><div class="th"><div><h2>Who sees this shop</h2><p class="sub">%s</p></div></div><div class="see">%s</div></div>'
            % ("Homes in these places. If one looks wrong, check the PIN code." if sees else "Nobody yet: it has no postal PIN code.", "".join(chip(esc(x)) for x in sees)))
    groups = {}
    for i in items:
        groups.setdefault(i["section"] or "Other", []).append(i)
    now = "".join('<h3>%s</h3><ul class="ni">%s</ul>' % (esc(sec), "".join('<li data-q="%s"%s><span class="who"><b>%s</b><span>%s</span></span>%s<b class="am">%s<small>%s</small></b></li>'
                  % (esc((i["name"] + " " + (i["local_name"] or "")).lower()), "" if i["in_stock"] else ' class="so"', esc(i["name"]), esc(i["local_name"] or ""), "" if i["in_stock"] else chip("Sold out"), inr(m.money(i["price"])), {"kg": " a kg", "each": " each"}.get(i["unit"], " a " + esc(i["unit"]))) for i in rows))
                  for sec, rows in groups.items())
    now = '<div class="tile white w7" id="p_now" data-part><div class="th"><div><h2>Items now</h2><p class="sub">What customers see</p></div></div>%s</div>' % (now or '<div class="empty"><b>No items yet</b>They show here after you save the price list.</div>')
    editor = details = ""
    if edit:
        editor = ('<div class="tile white pl2" id="list"><div class="th"><div><h2>Price list</h2><p class="sub">Paste it from WhatsApp or Excel, or type it: one item on each line. Nothing is saved until you check it and press Save.</p></div></div>'
                  '<textarea class="in" id="text" rows="7" aria-label="Price list" spellcheck="false" placeholder="Ayala 240&#10;Tomato 40/kg&#10;Chilli powder 250g 90"></textarea>'
                  '<div class="acts" style="margin-top:12px"><button type="button" class="btn pri" id="read">Read the list</button><button type="button" class="btn" id="common">Start from common items</button>'
                  '<button type="button" class="btn" id="all"%s>Edit the items it has</button><label class="btn">Open a CSV file<input type="file" id="file" accept=".csv,.txt,text/csv,text/plain" class="sr"></label></div>'
                  '<p class="msg" id="msg" role="status"></p><div id="rows"></div>'
                  '<div id="save" hidden><label id="onlyl"><input type="checkbox" id="only"><span id="onlyt"></span></label><button type="button" class="btn-go" id="go"><span id="got">Save</span><span class="go">%s</span></button></div><datalist id="secs">%s</datalist></div>'
                  % ("" if items else " hidden", icon("ok"), "".join("<option>%s</option>" % esc(x) for x in dict.fromkeys([x for _, x in price_list.SECTIONS[s["kind"]]] + [i["section"] for i in items if i["section"]]))))
        details = ('<form class="tile w5 self form" id="shop" novalidate><div class="th" style="margin:0"><h2>Details</h2></div>%s%s%s%s%s%s%s<div class="two">%s%s</div><span class="msg no" role="alert"></span>'
                   '<button type="submit" class="btn-go">Save details<span class="go">%s</span></button></form>'
                   % (field("Shop name", "name", s["name"], 'maxlength="80"'), kind_picks(s["kind"]), pin_field(pin), field("Place customers see", "place", s["area"], 'maxlength="40"'), field("Street and landmark", "address", s["address"] or "", 'maxlength="160"'),
                      field("Owner's mobile", "phone", s["phone"], 'inputmode="tel" type="tel"', "used to log in"), field("FSSAI number", "fssai", s["fssai"] or "", 'inputmode="numeric" placeholder="14 digits"', "customers can see it"),
                      field("Fee %", "fee_pct", "%g" % s["fee_pct"], 'inputmode="decimal"'), field("Min. order ₹", "min_order", "%g" % s["min_order"], 'inputmode="numeric"'), icon("ok")))
    main = (('' if edit else '<p class="tile sand ro-note"><b>View only.</b> The main admin decides who can change things here.</p>')
            + '<p class="bk"><a class="btn" href="/admin/market#shops">%sAll shops</a></p><div class="bento" data-part id="p_top">%s<div class="stack w5">%s%s</div></div><div class="bento" style="margin-top:var(--gap)">%s%s%s</div>'
            % (icon("back"), hero, state, seen, editor, now, details))
    tabs = [("/admin/market" + to, ic, name, name == "Shops") for to, ic, name in TABS]
    return shell.page(who, "Shops", s["name"] + " | FrescoKart shops", main, tabs=tabs, css=CSS, js="var ID=%d;" % sid + ACTIONS_JS + SHOP_JS if edit else ACTIONS_JS)


def no_shop(who):
    return shell.page(who, "Shops", "No such shop", '<div class="vh"><h1><i>That shop</i><b>is not in the list.</b></h1></div><a class="btn" href="/admin/market#shops">%sAll shops</a>' % icon("back"),
                      tabs=[("/admin/market" + to, ic, name, name == "Shops") for to, ic, name in TABS], css=CSS)


CSS = r"""
.cp{display:inline-flex;align-items:center;min-height:26px;padding:2px 10px;border-radius:99px;background:rgba(15,35,25,.07);font-size:12.5px;line-height:1.35;font-weight:700;color:var(--ink2);white-space:nowrap}
.cp.g{background:#CFEBD6;color:#0B5A36}.cp.a{background:#F6E3B4;color:#694600}.cp.r{background:#F8D5C9;color:#8F2604}.cp.l{background:var(--lime);color:var(--ink);font-size:13.5px;min-height:32px;padding:2px 14px}
.cps{display:flex;flex-wrap:wrap;gap:6px}
.am{font-variant-numeric:tabular-nums;font-weight:800;white-space:nowrap}
.sec{margin:26px 8px 14px;font-size:25px}
.num .rs{font-size:min(8.6vw,38px);margin-top:11px}
.num.sand .m,.num.lime .m{max-width:none}
.rc{display:inline-flex;gap:7px;flex:none}
.rc a{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:#fff;box-shadow:inset 0 0 0 1.5px #D5DED3;transition:background-color .2s,box-shadow .2s}.rc a.w{background:var(--green);color:#fff;box-shadow:none}.rc svg{width:18px;height:18px}
.hero h1 b{max-width:9em}
.ods{display:grid;gap:var(--gap)}
.od{grid-column:auto;min-width:0;scroll-margin-top:100px;display:flex;flex-direction:column;gap:16px}
.oh{display:flex;align-items:flex-start;gap:8px}.oh>div{flex:1;min-width:0}.oh .sub{margin-top:3px}
.trk{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}.trk i{height:7px;border-radius:9px;background:#E3E9E0}.trk .on{background:var(--green)}
.oc{display:flex;align-items:center;gap:12px}.oc .who{flex:1}.oc .who .ad,.oc .who .nt{white-space:normal}.oc .who .nt{color:var(--ink2);font-weight:600}.oc .av{align-self:flex-start}
.os{display:grid;border-radius:20px;background:var(--tile);padding:3px 15px}
.os li{padding:12px 0;border-top:1px solid rgba(15,35,25,.09)}.os li:first-child{border-top:0}
.os-h{display:flex;align-items:baseline;gap:12px}.os-h>b{flex:1;min-width:0;font-size:15px;line-height:1.3;overflow-wrap:anywhere}
.os-f{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin-top:9px}.nb{white-space:nowrap}
.os p{margin-top:4px;font-size:13.5px;line-height:1.5;color:var(--muted)}.os s{opacity:.7}.why{color:#8F2604!important;font-weight:700}
.pn{font-size:13px;font-weight:600;color:var(--ink2)}.pn b,.cd b{font:800 15px/1 var(--body);letter-spacing:.06em}
.call{margin-left:auto;background:var(--ink);color:#fff;box-shadow:none;min-height:44px}
.om{display:flex;flex-wrap:wrap;align-items:baseline;gap:3px 12px;font-size:13.5px;font-weight:600;color:var(--muted)}.om>b{font:800 25px/1 var(--display);letter-spacing:-.04em;color:var(--ink)}.om .cd{margin-left:auto;color:var(--ink2)}
.or{display:flex;gap:8px;margin-top:auto}.or .st{flex:1}.or .st select{max-width:none;height:48px}.or .btn{min-height:48px}
.dn{display:grid}.dn li{border-top:1px solid var(--line)}.dn li:first-child{border-top:0}
.dn summary{list-style:none;display:grid;grid-template-columns:minmax(0,1fr) auto 20px;gap:4px 12px;align-items:center;padding:13px 0;cursor:pointer;-webkit-tap-highlight-color:transparent}.dn summary::-webkit-details-marker{display:none}
.dn .dt,.dn .dw{min-width:0}.dn summary b{display:block;font-size:15px;line-height:1.35}.dn summary span>span{display:block;font-size:13px;line-height:1.4;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dn .dw{grid-row:2;grid-column:1}.dn .cp{justify-self:end;grid-column:2;grid-row:2;align-self:start}.dn .am{text-align:right;grid-column:2;grid-row:1}.dn .ch{grid-column:3;grid-row:1;width:18px;height:18px;color:var(--muted);transition:transform .25s}.dn details[open] .ch{transform:rotate(180deg)}
.db{display:grid;gap:14px;padding:4px 0 20px}
.todo .d{flex:none}

.scs{display:grid;gap:var(--gap)}
.fil.one{grid-template-columns:minmax(0,1fr);max-width:520px}
.sc,.rc1{display:flex;flex-direction:column;gap:10px;min-height:196px;grid-column:auto}
.sc>img{position:absolute;right:10px;top:12px;width:104px;filter:drop-shadow(0 12px 12px rgba(15,35,25,.16));pointer-events:none}
.sc h2{padding-right:112px;font-size:22px;overflow-wrap:anywhere}.sc h2 a{text-decoration:none}.sc h2 a::after{content:"";position:absolute;inset:0;border-radius:28px}
.sc .sub{margin-top:-5px;padding-right:112px;color:var(--ink2)}
.sc .cps{padding-right:60px}
.fe{font-size:13.5px;line-height:1.45;color:var(--ink2);font-weight:600}
.sb2{position:relative;z-index:1;display:flex;align-items:center;gap:7px;margin-top:auto;padding-top:6px;pointer-events:none}.sb2>*{pointer-events:auto}.sb2>:first-child{margin-right:auto}
.offed{background:var(--tile)}.offed>img{filter:grayscale(1);opacity:.5}
.sw{display:inline-flex;align-items:center;gap:9px;min-height:44px;padding:0 16px 0 7px;border-radius:99px;background:#fff;font-weight:700;font-size:14px}
.sw i{position:relative;width:46px;height:30px;border-radius:99px;background:#C6CFC4;transition:background-color .25s}.sw i::after{content:"";position:absolute;left:3px;top:3px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 2px 5px rgba(15,35,25,.25);transition:transform .3s var(--spring)}
.sw[aria-checked=true] i{background:var(--green)}.sw[aria-checked=true] i::after{transform:translateX(16px)}.sw[disabled]{opacity:.55}
.mm>summary{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:#fff;box-shadow:inset 0 0 0 1.5px #D5DED3}.mm .pop-in{left:auto;right:0;top:auto;bottom:calc(100% + 8px);width:236px}
.sc:has(.mm[open]),.rc1:has(.mm[open]),.hero:has(.mm[open]){z-index:5;overflow:visible}
.rc1{min-height:0}.rc1 .oc .av{align-self:center}.wf{font-size:14px;line-height:1.45;color:var(--ink2)}.wf.bad{color:#8F2604;font-weight:700}
.ml{display:grid}.ml li{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px;padding:13px 0;border-top:1px solid rgba(15,35,25,.09)}.ml li:first-child{border-top:0;padding-top:0}.ml li:last-child{padding-bottom:0}
.ml .who{flex:1 1 150px}.ml .who b,.ml .who span{white-space:normal;overflow-wrap:anywhere}.ml .who span b{display:inline;font-size:inherit;color:var(--ink);font-weight:800}
.fc{flex:none;display:grid;place-items:center;width:46px;height:46px;border-radius:15px;overflow:hidden}.fc img{width:42px}
.mb{display:flex;gap:7px}.mb:empty{display:none}
.kv li{grid-template-columns:minmax(0,1fr) auto}.kv .v{font:800 21px/1.2 var(--display);letter-spacing:-.03em;color:var(--ink);font-size:21px}.kv .x2{grid-column:1/-1}
.ro-note{margin-bottom:var(--gap)}
.vh .acts{margin-top:14px}.top-end>.live:last-child{margin-right:12px}

.pop-in .fl{padding:0}
.kds{border:0;margin:0;padding:0;min-width:0;display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.kds legend{margin-bottom:8px}
.kds label{position:relative;display:grid;justify-items:center;gap:3px;padding:10px 4px 11px;border-radius:20px;font-weight:700;font-size:12.5px;line-height:1.2;cursor:pointer;transition:box-shadow .2s}.kds img{height:46px;width:auto}
.kds input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;cursor:pointer}.kds label:has(:checked){box-shadow:inset 0 0 0 2.5px var(--ink)}.kds label:has(:focus-visible){outline:3px solid var(--focus);outline-offset:2px}
.three{grid-template-columns:repeat(3,1fr)}.two{align-items:end}
.ph{display:grid;gap:6px;font-size:13.5px;font-weight:700;line-height:1.4}.ph:not(:empty){margin-top:8px}.ph .ok{color:var(--green)}.ph .no{color:var(--bad)}
.ph button{display:flex;justify-content:space-between;gap:10px;min-height:44px;align-items:center;padding:0 16px;border-radius:15px;background:var(--mint);font-weight:700;text-align:left}.ph button span{color:var(--muted);font-weight:600}
.sheet .in,.box .in{background-color:#fff}

.bk{margin:0 0 12px}.fx li{display:block;padding:11px 0}.fx li:last-child{padding-bottom:0}.fx span{display:block;margin-top:2px}#p_now{align-self:start}
.sh{min-height:0}.sh .hero-art{width:136px;right:8px;bottom:auto;top:16px}.sh h1{padding-right:0;max-width:none}.sh h1 i{display:flex;align-items:flex-end;max-width:none;padding-right:130px;min-height:112px}.sh h1 b{font-size:.86em;overflow-wrap:anywhere;max-width:none}.sh .cps{margin:16px 0 10px}.sh .sb2{align-self:stretch;margin-top:auto;padding-top:20px}.sh .fe{margin:0 0 4px;max-width:none;font-size:14px}
.see{display:flex;flex-wrap:wrap;gap:6px;max-height:196px;overflow:auto}
.pl2{scroll-margin-top:90px}#text{font-size:16px;line-height:1.55;min-height:170px}#msg{margin-top:14px}
.acts label.btn{cursor:pointer;position:relative}.acts label.btn:focus-within{outline:3px solid var(--focus);outline-offset:2px}
.it{display:grid;grid-template-columns:30px repeat(6,minmax(0,1fr));gap:8px;align-items:center;padding:14px 0;border-top:1px solid var(--line)}
.it .in{height:46px;border-radius:14px;padding:0 12px}.it select.in{padding-right:28px;background-position:right 10px center}.it .p{text-align:right;font-weight:800}
.it .k,#save input{width:24px;height:24px;margin:0;accent-color:var(--green)}
.it .n,.it .lo{grid-column:2/6}.it .p,.it .u{grid-column:6/8}.it .lo{grid-row:2}.it .u{grid-row:2}.it .se{grid-column:2/5}.it .cu{grid-column:5/8}.it .nt{grid-column:2/8;font-size:13px;font-weight:600;color:var(--muted)}.it .nt.r{color:var(--bad);font-weight:700}
.it .mr{grid-column:2/5}.it .mkr{grid-column:5/8}.it:not(.pk) :is(.mr,.mkr){display:none}
.it.off .in{opacity:.5}.it.need .p{box-shadow:inset 0 0 0 2px var(--bad);background-color:#FDF0EB}.it.h{display:none}
#save{position:sticky;z-index:6;bottom:calc(86px + env(safe-area-inset-bottom));margin:16px -8px -8px;padding:8px 8px 8px 14px;border-radius:30px;background:rgba(255,255,255,.94);box-shadow:0 10px 34px rgba(15,35,25,.18),0 0 0 1px rgba(15,35,25,.06);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 14px}
#save label{display:flex;align-items:center;gap:10px;min-height:40px;font-size:14px;font-weight:600;line-height:1.35}#save .btn-go{margin-left:auto}#save .btn-go:disabled{opacity:.45}
#p_now h3{margin:18px 0 2px;font-size:13.5px;font-weight:700;color:var(--muted)}#p_now .th+h3{margin-top:0}
.ni li{display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid var(--line)}.ni li:first-child{border-top:0}.ni .who{flex:1}.ni .who b{white-space:normal}.ni .am small{font-weight:600;font-size:12.5px;color:var(--muted)}.ni .so .who,.ni .so .am{opacity:.5}
@media (hover:hover){.rc a:hover{box-shadow:inset 0 0 0 1.5px var(--ink)}.rc a.w:hover{background:#00593C}.mm>summary:hover{box-shadow:inset 0 0 0 1.5px var(--ink)}.sc{transition:transform .3s var(--out)}.sc>img{transition:transform .5s var(--spring)}.sc:hover>img{transform:translateY(-4px) scale(1.05)}.dn summary:hover b{color:var(--green)}}
.quad{display:contents}
@media (min-width:600px){.scs{grid-template-columns:1fr 1fr}.it{grid-template-columns:30px minmax(150px,1.5fr) 100px 92px minmax(110px,1fr)}.it :is(.n,.p,.u,.lo){grid-column:auto;grid-row:auto}.it .se{grid-column:2}.it .cu{grid-column:3/6}.it .mr{grid-column:2}.it .mkr{grid-column:3/6}.it .nt{grid-column:2/6}}
@media (min-width:720px){.num .rs{font-size:33px;margin-top:14px}.dn summary{grid-template-columns:118px minmax(0,1fr) 92px 92px 20px;gap:14px}.dn :is(.dt,.dw,.cp,.am,.ch){grid-row:1;grid-column:auto}.dn .cp{align-self:center;justify-self:start}.sh .hero-art{width:210px;right:14px}.sh h1 i{min-height:0;padding-right:0}.sh h1{padding-right:220px}.pl2{padding:26px}}
@media (min-width:1000px){.quad{display:grid;grid-column:span 5;grid-template-columns:1fr 1fr;gap:var(--gap)}.quad .num{grid-column:auto;min-height:0}.quad .num b{font-size:56px}.quad .num .rs,.num .rs{font-size:38px;margin-top:12px}.quad .num img{width:128px}.quad .num .a-rider{width:92px}
  .ods{grid-template-columns:1fr 1fr}.scs{grid-template-columns:repeat(3,minmax(0,1fr))}.sb2{padding-top:12px}.hero h1{max-width:8.4em}.sh h1{max-width:none}.sh .hero-art{width:250px;right:18px;top:20px}.sh h1 i{padding-right:0;min-height:0}.sh h1{padding-right:250px}.sh h1 b{font-size:48px}.sh{min-height:330px}
  #save{bottom:18px;padding-left:20px}.see{max-height:none}
  .it{grid-template-columns:30px minmax(150px,1.5fr) 104px 96px minmax(110px,1fr) minmax(110px,1fr) minmax(130px,1.3fr) 128px;padding:8px 0}.it :is(.lo,.se,.cu,.nt){grid-column:auto}.it .nt{grid-column:8;grid-row:1}.it .mr{grid-column:2;grid-row:2}.it .mkr{grid-column:3/7;grid-row:2}.it.h{display:grid;padding:14px 0 6px;border:0;font-size:12.5px;font-weight:700;color:var(--muted)}.it.h span{padding-left:12px}}
"""

# What the buttons do (data-do), on both pages.
ACTIONS_JS = r"""
function api(d){return post("/admin/market/api",d)}
function did(text){return function(j){if(j.ok){toast(text);refresh()}else toast(j.message||"Could not save. Try again.",true);return j}}
function quietly(text){return function(j){if(j.ok){toast(text);refresh()}return j}}
function rs(x){return"₹"+(+x).toLocaleString("en-IN")}
var DO={
shop_open:function(d,b){function go(){b.disabled=true;api({action:"shop_open",id:d.id,on:d.on}).then(did(d.name+(d.on?" is open":" is closed"))).then(function(){b.disabled=false})}
  if(d.on&&b.dataset.nolicence)sure("Open without an FSSAI number?","The law asks for it before a shop sells food online. It is safer to wait for the number.","Open anyway",go);else go()},
shop_active:function(d){function go(){api({action:"shop_active",id:d.id,on:d.on}).then(did(d.name+(d.on?" is on again":" is turned off")))}if(d.on)go();else sure("Turn off "+d.name+"?","Customers will no longer see it. Its items stay, and you can turn it on again.","Turn off",go)},
rider_active:function(d){function go(){api({action:"rider_active",id:d.id,on:d.on}).then(did(d.name+(d.on?" can ride again":" is turned off")))}if(d.on)go();else sure("Turn off "+d.name+"?","This rider can no longer log in. You can turn it on again.","Turn off",go)},
shop_pin:function(d){newPin(d,"shop_pin","the owner")},rider_pin:function(d){newPin(d,"rider_pin","the rider")},
shop_free:function(d){ask({title:"Days with no fee",text:d.name+". The days count from its first order.",fields:[{label:"Days, from 0 to 365",name:"free_days",more:'inputmode="numeric" maxlength="3"'}],go:"Save",then:function(v){return api({action:"shop_free",id:d.id,free_days:v.free_days}).then(quietly("Saved for "+d.name))}})},
rider_place:function(d,b){ask({title:"Where does "+d.name+" work from?",text:"Orders from shops near this place are offered.",fields:[],html:PINBOX.replace('value=""','value="'+esc(b.dataset.pin||"")+'"'),go:"Save the place",ready:function(f){pinbox(f.querySelector("[data-pinbox]"))},then:function(v){return api({action:"rider_place",id:d.id,pincode:v.pincode}).then(quietly("Saved for "+d.name))}})},
cancel_order:function(d){ask({title:"Cancel "+d.name+"?",text:"The customer sees the reason. This cannot be undone.",fields:[{label:"Reason",name:"reason",more:'maxlength="120"'}],go:"Cancel the order",then:function(v){return api({action:"cancel_order",id:d.id,reason:v.reason}).then(quietly(d.name+" is cancelled"))}})},
pay:function(d,b){ask({title:"Paid "+d.name,text:"You owe "+rs(b.dataset.amount)+". Send it from your bank or UPI app first, then write it here.",fields:[{label:"Amount you paid, ₹",name:"amount",value:Math.floor(b.dataset.amount),more:'inputmode="numeric"'},{label:"UPI reference, or write cash",name:"ref",more:'maxlength="60"'}],go:"Mark as paid",then:function(v){return api({action:"pay",party:b.dataset.party,id:d.id,amount:v.amount,ref:v.ref}).then(quietly(rs(v.amount)+" to "+d.name+" is written down"))}})},
cash_in:function(d,b){ask({title:"Cash from "+d.name,text:"This rider holds "+rs(b.dataset.amount)+" of yours.",fields:[{label:"Cash you received, ₹",name:"amount",value:Math.floor(b.dataset.amount),more:'inputmode="numeric"'}],go:"Cash received",then:function(v){return api({action:"cash_in",id:d.id,amount:v.amount}).then(quietly(rs(v.amount)+" from "+d.name+" is written down"))}})},
upi_seen:function(d,b){b.disabled=true;api({action:"upi_seen",id:d.id}).then(did("Checked")).then(function(){b.disabled=false})},
undo_money:function(d){sure("Undo "+d.name+"?","Use this when the payment was written down by mistake. It does not move any money.","Undo it",function(){api({action:"undo_money",id:d.id}).then(did("Undone"))})},
demo_add:function(d,b){b.disabled=true;api({action:"demo_add"}).then(did("Pretend shops are ready")).then(function(){b.disabled=false})},
demo_remove:function(){sure("Remove the pretend shops?","Every demo shop, demo rider and demo order is deleted. Real ones stay.","Remove them",function(){api({action:"demo_remove"}).then(did("Removed"))})}
};
function newPin(d,act,who){ask({title:"New login PIN",text:d.name+". Ask "+who+" to type it. The old PIN stops working.",fields:[{label:"New PIN, 4 to 6 digits",name:"pin",more:'inputmode="numeric" maxlength="6"'}],go:"Save the PIN",then:function(v){return api({action:act,id:d.id,pin:v.pin}).then(quietly("New PIN saved for "+d.name))}})}
document.addEventListener("click",function(e){var b=e.target.closest("[data-do]");if(b&&DO[b.dataset.do]){DO[b.dataset.do]({id:+b.dataset.id,on:b.dataset.on==="1",name:b.dataset.name||""},b);return}
  b=e.target.closest("[data-to]");if(b&&$(b.dataset.to))$(b.dataset.to).scrollIntoView({behavior:"smooth",block:"start"})});

// a PIN box that knows the places: type a name and pick, or type the PIN and see where it is
var PINBOX='<div class="pf"><label class="fl"><span>Postal PIN code <small>or type the place name</small></span><input class="in" name="pincode" value="" maxlength="40" autocomplete="off" placeholder="691001" data-pinbox></label><div class="ph" role="status"></div></div>';
// everyday names that are not a post office's own: the same list as PLACE_ALSO in web/app/market.js
var ALSO={"Trivandrum":"695001","Thiruvananthapuram":"695001","Thampanoor":"695001","Statue":"695001","East Fort":"695023","Palayam":"695034","Kowdiar":"695003","Vellayambalam":"695010","Kesavadasapuram":"695004","Ulloor":"695011","Technopark":"695581","Quilon":"691001","Chinnakada":"691001","Pallimukku":"691010","Alleppey":"688001","Kayamkulam":"690502","Kochi":"682011","Cochin":"682011","Marine Drive":"682031","Fort Kochi":"682001","Kadavanthra":"682020","Vazhakkala":"682021","Alwaye":"683101"};
var PLACES=null,placesP=null,OURS=["Thiruvananthapuram","Kollam","Alappuzha","Ernakulam"];
function places(){if(!placesP)placesP=fetch("/join/data/places.json").then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(P){PLACES=P.places.map(function(p){var z=P.zones[p[1]],n=p[0].replace(/ SO .*$/,"");return{n:n,pin:z[1],d:P.districts[p[2]][1],k:sound(n),m:p[0]===z[0]?0:1}}).filter(function(p){return OURS.indexOf(p.d)>=0});for(var n in ALSO){var at=PLACES.find(function(p){return p.pin===ALSO[n]});if(at)PLACES.push({n:n,pin:at.pin,d:at.d,k:sound(n),m:2})}}).catch(function(){placesP=null});return placesP}
function sound(s){return s.toLowerCase().replace(/[^a-z0-9]/g,"").replace(/zh/g,"l").replace(/th/g,"t").replace(/dh/g,"d").replace(/oo/g,"u").replace(/ee/g,"i").replace(/ph/g,"f").replace(/w/g,"v").replace(/ck/g,"k").replace(/c(?!h)/g,"k").replace(/y/g,"i").replace(/(.)\1+/g,"$1")}
function pinbox(i){var box=i.closest(".pf").querySelector(".ph");function draw(){var q=i.value.trim(),num=q.replace(/\s/g,"");
    if(!PLACES||!q){box.innerHTML="";return}
    if(/^\d+$/.test(num)){if(num.length<6){box.innerHTML="";return}var z=PLACES.filter(function(p){return p.pin===num}).sort(function(a,b){return a.m-b.m})[0];box.innerHTML=z?'<span class="ok">'+esc(z.n===z.d?z.n:z.n+", "+z.d)+"</span>":'<span class="no">Not in the 4 districts. Check the number.</span>';return}
    var k=sound(q),l=k.length<2?[]:PLACES.filter(function(p){return p.k.indexOf(k)>=0}).sort(function(a,b){return(a.k===k?0:a.k.indexOf(k)?2:1)-(b.k===k?0:b.k.indexOf(k)?2:1)||a.m-b.m||a.n.length-b.n.length}).slice(0,5);
    box.innerHTML=l.length?l.map(function(p){return'<button type="button" data-p="'+p.pin+'" data-n="'+esc(p.n)+'">'+esc(p.n)+"<span>"+esc(p.d)+", "+p.pin+"</span></button>"}).join(""):k.length<2?"":'<span class="no">No place like that in the 4 districts. Type the PIN code.</span>'}
  i.oninput=function(){if(!PLACES)places().then(draw);draw()};box.onclick=function(e){var b=e.target.closest("[data-p]");if(b){i.value=b.dataset.p;draw();var pl=i.form&&i.form.elements.place;if(pl&&!pl.value.trim())pl.value=b.dataset.n;i.focus()}};places().then(draw)}
function pinOf(v){return String(v||"").replace(/\s/g,"")}
"""

LIST_JS = r"""
DO.add_shop=function(){if(VIEW==="riders")open2("add_rider");else open2("add_shop")};
function open2(id){var d=$(id);show(d);d.querySelector(".msg").textContent="";pinbox(d.querySelector("[data-pinbox]"));d.querySelector("input").focus()}
each(document.querySelectorAll("[data-form]"),function(f){f.onsubmit=function(e){e.preventDefault();var d={action:f.dataset.form},m=f.querySelector(".msg");new FormData(f).forEach(function(v,k){d[k]=v});d.pincode=pinOf(d.pincode);busy(f,true);
  api(d).then(function(j){busy(f,false);if(!j.ok){m.textContent=j.message||"Could not save. Try again.";m.scrollIntoView({block:"center"});return}
    if(j.id)location.href="/admin/market/shop?id="+j.id+"#list";else{f.reset();f.querySelector(".ph").innerHTML="";f.closest("dialog").close();toast(d.name+" is added");refresh()}})}});
document.addEventListener("change",function(e){var s=e.target.closest("[data-rider]");if(!s)return;var n=s.selectedOptions[0].textContent;s.blur();api({action:"assign_rider",id:+s.dataset.rider,rider_id:s.value?+s.value:null}).then(did(s.value?n+" has this order now":"The order has no rider now"))});

var SHOW="all";
function sift(){var q=($("q")?$("q").value:"").trim().toLowerCase(),n=0,c=document.querySelectorAll(".sc");each(c,function(x){var ok=x.dataset.f.split(" ").indexOf(SHOW)>=0&&q.split(/\s+/).every(function(w){return x.dataset.q.indexOf(w)>=0});x.hidden=!ok;n+=ok});
  each(document.querySelectorAll("[data-show]"),function(b){b.setAttribute("aria-pressed",b.dataset.show===SHOW)});var e=document.querySelector(".none");if(e)e.hidden=!c.length||n>0}
document.addEventListener("click",function(e){var b=e.target.closest("[data-show]");if(b){SHOW=b.dataset.show;sift()}});if($("q"))$("q").oninput=sift;
function count(){var n=+$("quiet").textContent||0;$("badge").hidden=!n;$("badge").textContent=n;document.title=(n?"("+n+") ":"")+"FrescoKart shops"}
window.onFresh=function(){if(SHOW!=="all"&&!document.querySelector('[data-show="'+SHOW+'"]'))SHOW="all";sift();count()};
window.onView=function(v){var a=$("add"),r=v==="riders";if(a){a.lastElementChild.textContent=r?"Add rider":"Add shop";a.setAttribute("aria-label",r?"Add rider":"Add shop")}};
count();route();setInterval(function(){if(!document.hidden)refresh()},30000);document.addEventListener("visibilitychange",function(){if(!document.hidden)refresh()});
"""

SHOP_JS = r"""
var ROWS=[],TOTAL=0;
function call(d){d.id=ID;return api(d)}
function say(t,bad){$("msg").textContent=t;$("msg").className="msg "+(bad?"no":"ok")}
function price(v){v=String(v==null?"":v).replace(/[^0-9.]/g,"");return v===""?null:+v}
function packed(r){return r.unit==="pack"||r.unit==="each"}  // only these can have an MRP
function note(r){var p=price(r.price),m=packed(r)?price(r.mrp):null;if(m!=null&&p!=null&&p>m)return["More than the MRP",1];if(r.note&&!/MRP$/.test(r.note))return[r.note,1];if(p==null)return["No price: left out",0];if(r.id==null)return["New",0];return p!==r.was?["Was "+rs(r.was),0]:["Same price",0]}
function line(r,i){var n=note(r);
  return'<div class="it'+(r.on?"":" off")+(packed(r)?" pk":"")+(r.on&&price(r.price)==null&&r.note?" need":"")+'" data-i="'+i+'"><input type="checkbox" class="k"'+(r.on?" checked":"")+' aria-label="Keep '+esc(r.name)+'">'
  +'<input class="in n" value="'+esc(r.name)+'" maxlength="60" aria-label="Name" placeholder="Name"><input class="in p" inputmode="decimal" value="'+(r.price==null?"":r.price)+'" aria-label="Price of '+esc(r.name)+'" placeholder="₹">'
  +'<select class="in u" aria-label="Sold by">'+["kg","each","pack","bunch"].map(function(u){return"<option"+(u===r.unit?" selected":"")+">"+u+"</option>"}).join("")+"</select>"
  +'<input class="in lo" value="'+esc(r.local)+'" maxlength="60" aria-label="Malayalam name" placeholder="Malayalam name"><input class="in se" value="'+esc(r.section)+'" maxlength="40" list="secs" aria-label="Section" placeholder="Section">'
  +'<input class="in cu" value="'+esc((r.cuts||[]).join(" / "))+'" aria-label="Cuts" placeholder="Cuts, with / between"><input class="in mr" inputmode="decimal" value="'+(r.mrp==null?"":r.mrp)+'" aria-label="MRP of '+esc(r.name)+'" placeholder="MRP, ₹"><input class="in mkr" value="'+esc(r.maker||"")+'" maxlength="120" aria-label="Made by" placeholder="Made by, as printed on the pack"><span class="nt'+(n[1]?" r":"")+'">'+esc(n[0])+"</span></div>"}
function draw(){$("rows").innerHTML=ROWS.length?'<div class="it h"><span></span><span>Name</span><span>Price, ₹</span><span>Sold by</span><span>Malayalam name</span><span>Section</span><span>Cuts</span><span></span></div>'+ROWS.map(line).join(""):"";$("save").hidden=!ROWS.length;count()}
function ready(){return ROWS.filter(function(r){return r.on&&price(r.price)!=null&&r.name.trim()})}
function count(){var n=ready().length,ids={};ready().forEach(function(r){if(r.id!=null)ids[r.id]=1});var others=TOTAL-Object.keys(ids).length;
  $("got").textContent="Save "+n+(n===1?" item":" items");$("go").disabled=!n;$("onlyl").hidden=others<1;$("onlyt").textContent="Also remove the shop's other "+others+(others===1?" item":" items");if(others<1)$("only").checked=false}
function load(d,done){say("Reading...");call(d).then(function(j){if(!j.ok){say(j.message||"Could not read it",1);return}
  TOTAL=j.total;ROWS=j.rows.map(function(r){r.on=!/^Twice/.test(r.note);return r});draw();
  say(!ROWS.length?"No items found in that text.":done(ROWS)+(j.left?" "+j.left+" more lines did not fit: save these, then paste the rest.":"")+(j.passed.length?" No price on "+(j.passed.length===1?"this line":"these "+j.passed.length+" lines")+", so left out: "+j.passed.slice(0,8).join("; ")+(j.passed.length>8?"...":"."):""),!ROWS.length);
  if(ROWS.length)$("msg").scrollIntoView({block:"center",behavior:"smooth"})})}
function found(R){var bad=R.filter(function(r){return r.note}).length;return R.length+(R.length===1?" item":" items")+" found. "+(bad?bad+" in red need a look. ":"")+"Check them, then save."}
$("read").onclick=function(){load({action:"items_read",text:$("text").value},found)};
$("common").onclick=function(){load({action:"items_common"},function(){return"Type a price next to what this shop sells. Items without a price are left out."})};
$("all").onclick=function(){load({action:"items_all"},function(R){return R.length+" items in the shop now. Change what you need, then save."})};
$("file").onchange=function(){var f=this.files[0],me=this;if(!f)return;if(f.size>300000){say("That file is too big. Paste part of the list instead.",1);return}
  var r=new FileReader();r.onload=function(){$("text").value=String(r.result).replace(/^\uFEFF/,"");me.value="";$("read").click()};r.readAsText(f)};
$("rows").addEventListener("input",function(e){var b=e.target.closest(".it[data-i]");if(!b)return;var r=ROWS[+b.dataset.i],c=e.target.classList,v=e.target.value;
  if(c.contains("k"))r.on=e.target.checked;else if(c.contains("n"))r.name=v;else if(c.contains("p")){r.price=price(v);r.note="";r.on=true;b.querySelector(".k").checked=true}
  else if(c.contains("u")){r.unit=v;b.classList.toggle("pk",packed(r))}else if(c.contains("mr"))r.mrp=price(v);else if(c.contains("mkr"))r.maker=v;else if(c.contains("lo"))r.local=v;else if(c.contains("se"))r.section=v;else if(c.contains("cu"))r.cuts=v.split("/").map(function(x){return x.trim()}).filter(Boolean);
  var n=note(r),t=b.querySelector(".nt");t.textContent=n[0];t.className="nt"+(n[1]?" r":"");b.classList.toggle("off",!r.on);if(r.price!=null)b.classList.remove("need");count()});
function saveList(){var only=$("only").checked;$("go").disabled=true;say("Saving...");call({action:"items_save",only:only,rows:ready().map(function(r){return{id:r.id,name:r.name,local:r.local,section:r.section,unit:r.unit,price:price(r.price),cuts:r.cuts,mrp:packed(r)?price(r.mrp):null,maker:packed(r)?r.maker||"":""}})}).then(function(j){
  if(!j.ok){$("go").disabled=false;say(j.message||"Could not save",1);return}
  ROWS=[];$("text").value="";$("only").checked=false;draw();$("all").hidden=false;say("Saved: "+j.added+" new, "+j.changed+" changed"+(j.removed?", "+j.removed+" removed":"")+".");toast("Price list saved");refresh().then(function(){$("list").scrollIntoView({block:"start"})})})}
$("go").onclick=function(){if($("only").checked)sure("Remove the others?",$("onlyt").textContent+". This cannot be undone.","Save and remove",saveList);else saveList()};
pinbox($("shop").querySelector("[data-pinbox]"));
$("shop").onsubmit=function(e){e.preventDefault();var f=this,d={action:"shop_save"},m=f.querySelector(".msg");new FormData(f).forEach(function(v,k){d[k]=v});d.pincode=pinOf(d.pincode);m.textContent="";busy(f,true);
  call(d).then(function(j){busy(f,false);if(!j.ok){m.textContent=j.message||"Could not save";return}toast("Details saved");refresh()})};
addEventListener("beforeunload",function(e){if(ROWS.length){e.preventDefault();e.returnValue=""}});
dot();if(location.hash==="#list")$("list").scrollIntoView({block:"start"});
setInterval(function(){if(!document.hidden)refresh()},60000);
"""
