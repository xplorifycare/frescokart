"""The /admin page: kit orders, area sign-ups and area votes from the first version of the site, in the admin's look."""
import html
import json
import re
from contextlib import closing
from urllib.parse import quote

try:
    from . import admin_shell as shell, team
    from .market_admin import CSS as SHARED_CSS, chip, count, inr, phone_text, reach, when
except ImportError:
    import admin_shell as shell
    import team
    from market_admin import CSS as SHARED_CSS, chip, count, inr, phone_text, reach, when

CSS = SHARED_CSS + r"""
.ko{display:grid;gap:12px}.ko li{display:grid;gap:12px;padding:16px;border-radius:22px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--line)}
.ko .it2{font-size:14px;line-height:1.5;color:var(--ink2)}.ko .or .btn{min-height:44px}
.area-t{width:100%;border-collapse:collapse;font-size:14px}.area-t :is(th,td){padding:10px 0 10px 10px;border-top:1px solid rgba(15,35,25,.09);text-align:right;font-variant-numeric:tabular-nums;font-weight:700}.area-t thead th{border-top:0;padding-top:0;font-size:12.5px;color:var(--muted)}
.area-t :is(th,td):first-child{text-align:left;padding-left:0;overflow-wrap:anywhere}
@media (min-width:1000px){.ko{grid-template-columns:1fr 1fr}}
"""
JS = r"""
document.addEventListener("change",function(e){var s=e.target.closest("select[data-id]");if(!s)return;s.blur();post("/admin/status",{id:+s.dataset.id,status:s.value}).then(function(j){if(j.ok){toast("Saved");refresh()}else toast(j.message||"Could not save. Try again.",true)})});
"""


def render(core, who):
    esc, edit = html.escape, team.allowed(who, "orders", "edit")
    with closing(core.db()) as c:
        pre = c.execute("SELECT * FROM preorders ORDER BY id DESC LIMIT 300").fetchall()
        leads = c.execute("SELECT * FROM leads ORDER BY id DESC LIMIT 200").fetchall()
        n_pre = c.execute("SELECT COUNT(*) FROM preorders WHERE status!='spam'").fetchone()[0]
        n_new = c.execute("SELECT COUNT(*) FROM preorders WHERE status='new'").fetchone()[0]
        value = c.execute("SELECT COALESCE(SUM(total),0) FROM preorders WHERE status NOT IN ('spam','cancelled')").fetchone()[0]
        n_leads = c.execute("SELECT COUNT(*) FROM leads").fetchone()[0]
        n_votes = c.execute("SELECT COUNT(*) FROM area_votes").fetchone()[0]
        areas, camps = {}, {}
        for table, key in (("area_votes", "votes"), ("leads", "leads"), ("preorders", "orders")):
            where = " WHERE status!='spam'" if table == "preorders" else ""
            for r in c.execute("SELECT area, COUNT(*) AS n FROM %s%s GROUP BY area" % (table, where)).fetchall():
                areas.setdefault(r["area"], {})[key] = r["n"]
            for r in c.execute("SELECT campaign, COUNT(*) AS n FROM %s%s GROUP BY campaign" % (table, where)).fetchall():
                camps.setdefault(r["campaign"] or "direct", {})[key] = r["n"]

    def table(first, rows):
        if not rows:
            return '<p class="nobody">Nothing yet.</p>'
        rows = sorted(rows.items(), key=lambda kv: -(kv[1].get("votes", 0) + kv[1].get("leads", 0) + 3 * kv[1].get("orders", 0)))
        return ('<table class="area-t"><thead><tr><th>%s</th><th>Votes</th><th>Sign-ups</th><th>Orders</th></tr></thead><tbody>%s</tbody></table>'
                % (first, "".join("<tr><td>%s</td><td>%d</td><td>%d</td><td>%d</td></tr>" % (esc(k), v.get("votes", 0), v.get("leads", 0), v.get("orders", 0)) for k, v in rows)))

    orders = ""
    for r in pre:
        ref, name = "FK-%06d" % r["id"], r["name"] or "there"
        hello = "https://wa.me/%s?text=%s" % (re.sub(r"\D", "", r["phone"]), quote("Hi %s, this is FrescoKart about your order %s. Please confirm your delivery address so we can send it out." % (name, ref)))
        status = ('<label class="st"><span class="sr">Status of %s</span><select data-id="%d">%s</select></label>'
                  % (ref, r["id"], "".join('<option%s>%s</option>' % (" selected" if s == r["status"] else "", s) for s in core.STATUSES))) if edit else chip(esc(r["status"]))
        orders += ('<li><div class="oh"><div><h2>%s</h2><p class="sub">%s</p></div><b class="am">%s</b></div><div class="oc"><div class="who"><b>%s</b><span>%s</span><span class="ad">%s</span></div>%s</div><p class="it2">%s</p><div class="or">%s</div></li>'
                   % (ref, when(r["created_at"])[0], inr(r["total"]), esc(r["name"] or "No name"), esc(phone_text(r["phone"])), esc(", ".join(x for x in (r["address"], r["area"], r["notes"]) if x)),
                      reach(r["phone"], name).replace('href="https://wa.me/%s"' % re.sub(r"\D", "", r["phone"]), 'href="%s"' % esc(hello)), esc(core.items_text(json.loads(r["items_json"]))) + " · from " + esc(r["campaign"] or "direct"), status))
    people = "".join('<li><div class="who"><b>%s</b><span>%s, %s, from %s</span></div></li>' % (esc(phone_text(r["phone"])), esc(r["area"]), when(r["created_at"])[0], esc(r["campaign"] or "direct")) for r in leads)
    down = "".join('<a class="btn" href="/admin/export.csv%s">%s%s</a>' % (q, shell.icon("down"), t) for q, t in (("", "Orders"), ("?type=leads", "Sign-ups"), ("?type=votes", "Votes"))) if edit else ""
    main = ('%s<div class="vh"><h1><i>The first version.</i><b>%s.</b></h1><div class="acts">%s</div></div><div data-part id="p_kit"><div class="bento">'
            '<div class="tile num lime"><span class="l">Orders</span><b>%d</b><span class="m">%d new</span></div><div class="tile num sand"><span class="l">Order value</span><b class="rs">%s</b></div>'
            '<div class="tile num mint2"><span class="l">Sign-ups</span><b>%d</b><span class="m">With a number</span></div><div class="tile num sky"><span class="l">Area votes</span><b>%d</b><span class="m">One a day for each visitor</span></div>'
            '<div class="tile w6"><div class="th"><h2>By area</h2></div>%s</div><div class="tile w6"><div class="th"><h2>Where they came from</h2></div>%s</div></div>'
            '<h2 class="sec">Orders</h2>%s<h2 class="sec">Sign-ups</h2>%s</div>'
            '<p class="foot">These are from the site before the shops marketplace. Totals are what the visitor’s page worked out, so confirm prices by message. Times are Indian time.</p>'
            % ("" if edit else '<p class="tile sand ro-note"><b>View only.</b> The main admin decides who can change things here.</p>', count(n_pre, "order", "orders"), down, n_pre, n_new, inr(value), n_leads, n_votes,
               table("Area", areas), table("Source or ad", camps), '<ul class="ko">%s</ul>' % orders if orders else '<div class="empty"><b>No orders</b>New orders come through the shops now.</div>',
               '<div class="tile white"><ul class="ml">%s</ul></div>' % people if people else '<div class="empty"><b>No sign-ups here</b>New people join through the Sign-ups area.</div>'))
    return shell.page(who, "Old orders", "FrescoKart old orders", main, css=CSS, js=JS + 'setInterval(function(){if(!document.hidden)refresh()},60000);')
