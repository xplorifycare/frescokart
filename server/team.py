"""Team logins for the admin pages.

The main admin signs in as "admin" with FK_ADMIN_PASSWORD, sees everything and is the only one who can manage the team
(Setup > Team on /admin/leads). Everyone else has a row in the admins table: a user name, a hashed password and, for each
page, "view" or "edit". A page that is not listed is hidden from them.

app.py asks who() on every admin request, so a change or a switched-off login works from the next click. Hiding a tab in
the browser is only for looks: the rules that count are the checks in app.py and demand.admin(), and trim() below, which
takes out of the dashboard's answer whatever the person may not see."""
import base64
import hashlib
import hmac
import json
import re
import secrets
from contextlib import closing
from datetime import datetime, timedelta, timezone

SCHEMA_SQLITE = """
CREATE TABLE IF NOT EXISTS admins(
  id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  pw_hash TEXT NOT NULL, can_json TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, last_seen TEXT);
"""
SCHEMA_PG = SCHEMA_SQLITE.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "BIGSERIAL PRIMARY KEY")
TABLES = ("admins",)

# key, name, address, what "view" gives, what "edit" adds ("" = there is nothing to change on that page)
PAGES = (
    ("today", "Today", "/admin/leads#today", "Totals and charts. Names show only if they can also see People.", ""),
    ("people", "People", "/admin/leads#people", "Names, phone numbers and answers. They can chat and call.",
     "Also welcome, change status and notes, add, remove for good, and download the list."),
    ("places", "Places", "/admin/leads#places", "The map, areas, districts and the shops customers asked for.", ""),
    ("links", "Links", "/admin/leads#links", "Where sign-ups come from. They can make links and QR codes.", "Also clear the visit counts."),
    ("setup", "Setup", "/admin/leads#setup", "WhatsApp groups, targets and what is connected.",
     "Also change them, make the sheet key and bring in files of leads."),
    ("lab", "Money lab", "/admin/leads/model", "The money simulator. What they try stays on their own device.", ""),
    ("shops", "Shops and riders", "/admin/market", "Shop orders with customers' phones and addresses, and payments.",
     "Also add shops and riders, give new PINs, record payments and cancel orders."),
    ("orders", "Old kit orders", "/admin", "Orders and sign-ups from the first version of the site.", "Also change their status and download them."),
)
EDITABLE = {p[0]: bool(p[4]) for p in PAGES}
LEADS_PAGES = ("today", "people", "places", "links", "setup")  # the five tabs of /admin/leads
OWNER = {"id": 0, "username": "admin", "name": "Main admin", "owner": True, "can": {k: "edit" if e else "view" for k, e in EDITABLE.items()}}

# What each call of /admin/leads/api needs. A call that is not here is for the main admin only.
NEEDS = {"status": ("people", "edit"), "note": ("people", "edit"), "delete": ("people", "edit"), "add": ("people", "edit"),
         "import": ("setup", "edit"), "settings": ("setup", "edit"), "sheet_key": ("setup", "edit"), "tg_find": ("setup", "edit"),
         "tg_test": ("setup", "edit"), "summary_now": ("setup", "edit"), "reset_visits": ("links", "edit"), "qr": ("links", "view")}

LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"  # no i, l, o, 0 or 1: these get typed from a chat message
ROUNDS = 200000
CHECKED = {}  # sign-ins this process has already checked, so the slow hash runs once and not on every refresh


def allowed(who, page, need="view"):
    return who["can"].get(page) in (("edit",) if need == "edit" else ("view", "edit"))


def may_call(who, action):
    if action == "dash":
        return any(allowed(who, p) for p in LEADS_PAGES)
    return who["owner"] or (action in NEEDS and allowed(who, *NEEDS[action]))


def start(who):
    """The first page this person may open."""
    return next((p[2] for p in PAGES if allowed(who, p[0])), "")


def public(who):
    return {"name": who["name"], "owner": who["owner"], "can": who["can"]}


# ---------- signing in ----------

def _hash(pw, salt=None):
    salt = salt or secrets.token_hex(12)
    return "a1$%s$%s" % (salt, hashlib.pbkdf2_hmac("sha256", pw.encode(), salt.encode(), ROUNDS).hex())


def _hash_ok(pw, stored):
    salt = (stored.split("$") + ["", ""])[1]
    return hmac.compare_digest(_hash(pw, salt or "none").encode(), stored.encode())


def who(core, header, ip, main_password):
    """(person, "") for a good sign-in, else (None, "ask") or (None, "wait") after ten wrong tries in ten minutes."""
    if not header.startswith("Basic "):
        return None, "ask"
    try:
        user, _, pw = base64.b64decode(header[6:]).decode("utf-8").partition(":")
    except (ValueError, UnicodeDecodeError):
        user, pw = "", ""
    user = user.strip().lower()  # phone keyboards like to start with a capital
    row = None
    if user != "admin" and core.has_db():
        with closing(core.db()) as c:
            row = c.execute("SELECT * FROM admins WHERE username=? AND active=1", (user,)).fetchone()
    real = main_password if user == "admin" else row["pw_hash"] if row else ""
    seen = hashlib.sha256(("%s\n%s\n%s" % (user, pw, real)).encode()).hexdigest()  # a new password makes the old entry useless
    if seen not in CHECKED:
        if core.LIMITER.full(("admin-fail", ip), 10, 600):
            return None, "wait"
        if user == "admin":
            good = hmac.compare_digest(pw.encode(), real.encode())
        else:
            good = _hash_ok(pw, real) and bool(row)  # hashes for an unknown name too, so the time gives nothing away
        if not good:
            core.LIMITER.allow(("admin-fail", ip), 10, 600)
            return None, "ask"
        if len(CHECKED) > 200:
            CHECKED.clear()
        CHECKED[seen] = True
    if not row:
        return OWNER, ""
    _saw(core, row)
    return {"id": row["id"], "username": row["username"], "name": row["name"], "owner": False, "can": _clean_can(json.loads(row["can_json"]))}, ""


def _saw(core, row):
    """Notes that they were here, at most every ten minutes."""
    old = (datetime.now(timezone.utc) - timedelta(minutes=10)).strftime("%Y-%m-%dT%H:%M:%SZ")
    if (row["last_seen"] or "") < old:
        with closing(core.db()) as c:
            c.execute("UPDATE admins SET last_seen=? WHERE id=?", (core.now_iso(), row["id"]))
            c.commit()


# ---------- what they get to see ----------

def trim(d, who):
    """Takes out of the dashboard's answer everything this person may not see. The main admin gets it all."""
    see = {p: allowed(who, p) for p in EDITABLE}
    edit_people, edit_setup = allowed(who, "people", "edit"), allowed(who, "setup", "edit")
    if not see["people"]:
        d.update(leads=[], matched=0, tabs={"status": {}, "role": {}}, referrers=[])
        d["todo"]["leads"] = []
    if not edit_people:  # the private "my place" key and the group link are only for writing to people
        for lead in d["leads"] + d["todo"]["leads"]:
            lead.pop("t", None)
            lead.pop("group", None)
    if not (see["today"] or see["places"]):
        d.update(zones=[], shops=[])
    if not see["places"]:
        d.update(districts=[], typed=[])
    if not see["today"]:
        d["days"] = []
    if not see["links"]:
        d.update(sources=[], referrers=[])
    if not see["setup"]:
        d["settings"]["groups"] = []
        d.update(telegram={}, sheet={})
    elif not edit_setup:
        d["sheet"]["key"] = ""  # whoever has it can send leads in and read numbers and statuses out
    d["me"] = public(who)
    return d


def look_only(page):
    """The two older admin pages for someone who may only look: the same tables without buttons, menus, forms and downloads."""
    page = re.sub(r'<form class="row".*?</form>|<button\b.*?</button>|<h2>Demo data</h2>.*?</p>\s*<p>.*?</p>|<a href="/admin/export\.csv[^"]*">[^<]*</a>',
                  "", page, flags=re.S)
    page = re.sub(r"<select data-id=.*?</select>", lambda m: (re.search(r"<option selected>([^<]*)", m.group(0)) or ["", ""])[1], page, flags=re.S)
    return re.sub(r"<select\b.*?</select>", "", page, flags=re.S)


def dress(page, who, key):
    """Fits one of the two older pages to the person: view only if that is all they have, and no links they cannot open."""
    if not allowed(who, key, "edit"):
        page = look_only(page)
        page = page.replace("<main>", '<main><p class="muted" style="margin-top:14px"><b>View only.</b> The main admin decides who can change things here.</p>', 1)
    if not allowed(who, "orders"):
        page = page.replace('<a href="/admin">Kit orders</a>', "")
    if any(allowed(who, p) for p in LEADS_PAGES):
        page = page.replace("</b><span>", '</b><span><a href="/admin/leads">Sign-ups admin</a>', 1)
    return page


# ---------- the main admin manages the team ----------

def _clean_can(can):
    can = can if isinstance(can, dict) else {}
    return {k: ("edit" if can[k] == "edit" and e else "view") for k, e in EDITABLE.items() if can.get(k) in ("view", "edit")}


def _new_password():
    return "-".join("".join(secrets.choice(LETTERS) for _ in range(4)) for _ in range(3))


def _person(r):
    can = _clean_can(json.loads(r["can_json"]))
    return {"id": r["id"], "name": r["name"], "username": r["username"], "can": can, "active": bool(r["active"]),
            "last_seen": r["last_seen"] or "", "start": start({"can": can}).split("#")[0]}


def _no(error, message):
    return 400, {"ok": False, "error": error, "message": message}


def manage(core, d):
    """team_list, team_save, team_password, team_active and team_delete. demand.admin() lets only the main admin in here."""
    act, tid = d.get("action"), d.get("id")
    out = {"ok": True}
    with closing(core.db()) as c:
        row = None
        if act != "team_list" and not (act == "team_save" and tid is None):
            if type(tid) is not int or not 0 < tid < 2 ** 62:
                return _no("id", "Which admin?")
            row = c.execute("SELECT * FROM admins WHERE id=?", (tid,)).fetchone()
            if not row:
                return 404, {"ok": False, "error": "not_found", "message": "That admin is not on the team any more."}
        if act == "team_save":
            name, can = core.clean(d.get("name"), 40), _clean_can(d.get("can"))
            if not name:
                return _no("name", "Give them a name.")
            if not can:
                return _no("can", "Choose at least one page they can see.")
            if row:
                c.execute("UPDATE admins SET name=?, can_json=? WHERE id=?", (name, json.dumps(can), tid))
            else:
                user = str(d.get("username") or "").strip().lower()
                if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{2,19}", user):
                    return _no("username", "The user name needs 3 to 20 letters or numbers, without spaces.")
                if user == "admin" or c.execute("SELECT 1 FROM admins WHERE username=?", (user,)).fetchone():
                    return _no("username", "That user name is taken. Try another.")
                pw = _new_password()
                tid = c.insert_id("INSERT INTO admins(created_at,username,name,pw_hash,can_json,active) VALUES(?,?,?,?,?,1)",
                                  (core.now_iso(), user, name, _hash(pw), json.dumps(can)))
                out["password"] = pw  # shown once; only the hash is kept
        elif act == "team_password":
            out["password"] = _new_password()
            c.execute("UPDATE admins SET pw_hash=? WHERE id=?", (_hash(out["password"]), tid))
        elif act == "team_active":
            c.execute("UPDATE admins SET active=? WHERE id=?", (1 if d.get("on") else 0, tid))
        elif act == "team_delete":
            c.execute("DELETE FROM admins WHERE id=?", (tid,))
        elif act != "team_list":
            return _no("action", "Unknown action.")
        c.commit()
        out["team"] = [_person(r) for r in c.execute("SELECT * FROM admins ORDER BY id").fetchall()]
    out["id"] = tid
    return 200, out


def pages_json():
    return json.dumps([{"key": k, "name": n, "view": v, "edit": e} for k, n, _, v, e in PAGES])
