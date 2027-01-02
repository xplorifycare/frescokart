"""The frame every admin page shares: the sign-ups page's look (its STYLE and icons), the header with the menu of areas,
pop-ups, short notices and the refresh that swaps in only what changed.

/admin/leads brings its own script and takes only menu(). /admin/market (market_admin.py) and /admin (app.py) use page()."""
import html
import json

try:
    from . import demand_admin
except ImportError:
    import demand_admin

# key in team.PAGES (any of them opens it), name, address, what it is for
AREAS = (
    (("today", "people", "places", "links", "setup"), "Sign-ups", "/admin/leads", "People waiting for FrescoKart"),
    (("shops",), "Shops", "/admin/market", "Orders, shops, riders and money"),
    (("lab",), "Money lab", "/admin/leads/model", "Try prices and see the result"),
    (("orders",), "Old orders", "/admin", "From the first version of the site"),
)
APPS = (("Customer app", "/app/"), ("Shop app", "/partner/"), ("Rider app", "/rider/"), ("Website", "/"))

CSS = r"""
.top-a{display:flex;align-items:center;gap:12px;min-width:0}
.pop{position:relative}
.pop>summary{list-style:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.pop>summary::-webkit-details-marker{display:none}
.area>summary{display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 11px 0 15px;border-radius:99px;background:var(--mint);font-weight:700;font-size:14px;white-space:nowrap}
.area>summary svg{width:15px;height:15px;stroke-width:2.6;transition:transform .25s var(--out)}
.pop[open]>summary svg.ch{transform:rotate(180deg)}
.pop-in{position:absolute;z-index:45;top:calc(100% + 10px);left:0;width:min(290px,calc(100vw - 40px));padding:8px;border-radius:24px;background:#fff;box-shadow:0 18px 50px rgba(15,35,25,.2),0 0 0 1px rgba(15,35,25,.06);animation:pop .25s var(--out)}
.pop-in a,.pop-in button{display:flex;flex-direction:column;justify-content:center;width:100%;min-height:46px;padding:8px 14px;border-radius:17px;text-align:left;text-decoration:none;font-weight:700;font-size:15px;line-height:1.3}
.pop-in small{font-size:12.5px;font-weight:600;color:var(--muted)}
.pop-in [aria-current]{background:var(--lime)}.pop-in [aria-current] small{color:var(--ink2)}
.pop-in .bad{color:var(--bad)}
.pop-in hr{border:0;height:1px;margin:7px 14px;background:var(--line)}
.pop-in .duo{display:grid;grid-template-columns:1fr 1fr}.pop-in .duo a{min-height:42px;font-size:14px}
@media (max-width:719px){.area{position:static}.area .pop-in{left:0;right:0;width:auto}}
@media (hover:hover){.area>summary:hover{background:var(--mint2)}.pop-in :is(a,button):not([aria-current]):hover{background:var(--tile)}}
@media (max-width:559px){.live:not(.off) span{display:none}.top{padding-left:13px}.top-end{gap:10px}.brand{font-size:20px;gap:7px}}
@media (max-width:379px){.brand .wm{display:none}}
@media (max-width:559px){.top:has(.live.off) .wm{display:none}}
@media (min-width:1000px) and (max-width:1179px){.brand .wm{display:none}}
"""

MORE_ICONS = """
<symbol id="i-chev" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
<symbol id="i-back" viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></symbol>
<symbol id="i-bag" viewBox="0 0 24 24"><path d="M6 8h12l1 12.500H5L6 8Z"/><path d="M9 10.500V7a3 3 0 0 1 6 0v3.500"/></symbol>
<symbol id="i-shop" viewBox="0 0 24 24"><path d="M4 10.500V20h16v-9.500M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 20v-5h4v5"/></symbol>
<symbol id="i-bike" viewBox="0 0 24 24"><circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 17h6l1.500-5M14 6h3l2 8M4 13c1-2 3-2.500 5.500-2.500H13"/></symbol>
<symbol id="i-rs" viewBox="0 0 24 24"><path d="M7 4h11M7 9h11M7 4h4a5 5 0 0 1 0 10H7l8 7"/></symbol>
<symbol id="i-dots" viewBox="0 0 24 24"><path d="M5 12h.010M12 12h.010M19 12h.010" stroke-width="3.400"/></symbol>
<symbol id="i-warn" viewBox="0 0 24 24"><path d="M12 8v5M12 16.500h.010M10.300 4 2.500 18a2 2 0 0 0 1.700 3h15.600a2 2 0 0 0 1.700-3L13.700 4a2 2 0 0 0-3.400 0Z"/></symbol>
"""
SPRITE = demand_admin.BODY[:demand_admin.BODY.index("</defs></svg>")] + MORE_ICONS + "</defs></svg>"

# Menus that close when you press elsewhere. The sign-ups page uses this too.
POP_JS = r"""
document.addEventListener("click",function(e){[].forEach.call(document.querySelectorAll("details.pop[open]"),function(d){if(!d.contains(e.target)||e.target.closest(".pop-in button"))d.open=false})});
document.addEventListener("keydown",function(e){if(e.key==="Escape")[].forEach.call(document.querySelectorAll("details.pop[open]"),function(d){d.open=false;d.firstElementChild.focus()})});
"""

# Used by every page built here. The page's own script runs after it, in the same function, so these names are its tools.
JS = r"""
var $=function(i){return document.getElementById(i)},each=function(l,f){Array.prototype.forEach.call(l,f)};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function toast(text,bad){var o=document.querySelectorAll("dialog[open]"),host=o.length?o[o.length-1]:document.body,box=$("toasts");if(box.parentNode!==host)host.appendChild(box);
  var t=document.createElement("div");t.className="toast"+(bad?" no":"");t.innerHTML="<span>"+esc(text)+"</span>";while(box.children.length>1)box.firstChild.remove();box.appendChild(t);setTimeout(function(){t.remove()},bad?7000:3800)}
function post(url,d){return fetch(url,{method:"POST",headers:{"Content-Type":"application/json","X-FK-Admin":"1"},body:JSON.stringify(d)}).then(function(r){
  return r.status===401?{ok:false,message:"You are signed out. Reload the page and sign in again."}:r.json()}).catch(function(){return{ok:false,message:"Could not reach the server. Nothing was saved."}})}
function setLive(ok,text){$("live").classList.toggle("off",!ok);$("liveText").textContent=text}

// pop-ups: sure() asks yes or no, ask() asks for one or more values
function show(d){if(!d.open)d.showModal()}
function sure(title,text,yes,then){$("sure_h").textContent=title;$("sure_p").textContent=text;$("sure_y").textContent=yes;$("sure_y").onclick=function(){$("sure").close();then()};show($("sure"))}
function ask(o){var f=$("ask_f");$("ask_h").textContent=o.title;$("ask_p").textContent=o.text||"";$("ask_m").textContent="";
  $("ask_in").innerHTML=o.fields.map(function(x){return'<label class="fl"><span>'+esc(x.label)+'</span><input class="in" name="'+x.name+'" value="'+esc(x.value==null?"":x.value)+'" autocomplete="off" '+(x.more||"")+"></label>"}).join("")+(o.html||"");
  $("ask_g").firstChild.textContent=o.go;f.onsubmit=function(e){e.preventDefault();var d={};new FormData(f).forEach(function(v,k){d[k]=v});busy(f,true);o.then(d).then(function(j){busy(f,false);if(j.ok)$("ask").close();else{$("ask_m").textContent=j.message||"Could not save. Try again."}})};
  show($("ask"));if(o.ready)o.ready(f)}
function busy(f,on){each(f.querySelectorAll("button[type=submit]"),function(b){b.disabled=on;b.style.opacity=on?.6:""})}
document.addEventListener("click",function(e){var x=e.target.closest("[data-close]");if(x){x.closest("dialog").close();return}
  if(e.target.nodeName==="DIALOG"){var r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}
});
each(document.querySelectorAll("dialog"),function(d){d.addEventListener("close",function(){if($("toasts").parentNode===d)document.body.appendChild($("toasts"))})});

// the pages of this area: one is shown at a time, by the address
var VIEW="";
function dot(){var a=$("tabs")&&$("tabs").querySelector("[aria-current]");if(!a)return;$("tab_dot").style.width=a.offsetWidth+"px";$("tab_dot").style.transform="translateX("+a.offsetLeft+"px)"}
function route(){var l=[].map.call(document.querySelectorAll(".view"),function(v){return v.id.slice(2)}),v=location.hash.slice(1);if(!l.length){dot();return}if(l.indexOf(v)<0)v=l[0];
  if(v!==VIEW){VIEW=v;l.forEach(function(x){$("v_"+x).hidden=x!==v});each($("tabs").querySelectorAll("a"),function(a){if(a.getAttribute("href")==="#"+v)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});dot();if(window.onView)onView(v)}
  scrollTo(0,0)}
addEventListener("hashchange",route);addEventListener("resize",dot);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(dot);

// Asks for this page again and swaps the parts (data-part) that changed. A part you are using right now waits for the next time.
var SEEN={},OUT=false;
each(document.querySelectorAll("[data-part]"),function(p){SEEN[p.id]=p.innerHTML});
function refresh(){if(OUT)return Promise.resolve();return fetch(location.pathname+location.search,{cache:"no-store"}).then(function(r){
    if(r.status===401){OUT=true;setLive(false,"Signed out");return}if(r.redirected){location.reload();return}if(!r.ok)throw 0;
    return r.text().then(function(t){var d=new DOMParser().parseFromString(t,"text/html");each(document.querySelectorAll("[data-part]"),function(p){var n=d.getElementById(p.id),a=document.activeElement;if(!n)return;var h=n.innerHTML;
      if(h===SEEN[p.id]||p.querySelector("details.pop[open]")||a&&p.contains(a)&&/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName))return;
      var open=[].map.call(p.querySelectorAll("details[id][open]"),function(x){return x.id}),f=a&&p.contains(a)&&a.id;SEEN[p.id]=h;p.innerHTML=h;open.forEach(function(i){if($(i))$(i).open=true});if(f&&$(f))$(f).focus()});
      setLive(true,"Live");if(window.onFresh)onFresh()})}).catch(function(){setLive(false,"No connection")})}
"""

POPUPS = """
<dialog class="box" id="ask" aria-labelledby="ask_h" style="max-width:440px"><div class="th"><div><h2 id="ask_h"></h2><p class="sub" id="ask_p" style="margin:6px 0 0"></p></div><button type="button" class="x" data-close aria-label="Close"><svg class="i"><use href="#i-x"/></svg></button></div>
  <form class="form" id="ask_f" novalidate><div class="form" id="ask_in"></div><span class="msg no" id="ask_m" role="alert"></span>
  <button type="submit" class="btn-go" id="ask_g"><span></span><span class="go"><svg class="i"><use href="#i-go"/></svg></span></button></form></dialog>
<dialog class="box" id="sure" aria-labelledby="sure_h" style="max-width:400px"><h2 id="sure_h"></h2><p id="sure_p" style="margin:8px 0 20px;color:var(--ink2)"></p>
  <div class="acts" style="display:grid;grid-template-columns:1fr 1fr"><button type="button" class="btn" data-close>Not now</button><button type="button" class="btn badfill" id="sure_y"></button></div></dialog>
<div class="toasts" id="toasts" role="status" aria-live="polite"></div>
"""


def icon(name):
    return '<svg class="i" aria-hidden="true"><use href="#i-%s"/></svg>' % name


def menu(who, here):
    """The pill next to the logo: which area this is, and the others this person may open."""
    links = "".join('<a href="%s" data-page="%s"%s>%s<small>%s</small></a>' % (to, keys[0] if len(keys) == 1 else "", ' aria-current="page"' if name == here else "", name, what)
                    for keys, name, to, what in AREAS if any(who["can"].get(k) for k in keys)).replace(' data-page=""', "")
    return ('<details class="pop area"><summary aria-label="%s. Other areas">%s<svg class="i ch" aria-hidden="true"><use href="#i-chev"/></svg></summary><div class="pop-in">%s<hr><div class="duo">%s</div></div></details>'
            % (here, here, links, "".join('<a href="%s" target="_blank" rel="noopener">%s</a>' % (to, name) for name, to in APPS)))


def with_menu(page, who):
    """The sign-ups page (demand_admin.PAGE) with the same menu of areas next to its logo."""
    return (page.replace("<!--AREAS-->", menu(who, "Sign-ups"), 1).replace("</style></head>", CSS + "</style></head>", 1)
            .replace("</defs></svg>", MORE_ICONS + "</defs></svg>", 1).replace("</body></html>", "<script>" + POP_JS + "</script></body></html>", 1))


def csp(core):
    """The admin's rule for what a page may load, with our own pictures and the two Google fonts let in."""
    return (core.ADMIN_CSP.replace("default-src 'none';", "default-src 'none'; img-src 'self' data:; font-src https://fonts.gstatic.com;")
            .replace("style-src 'unsafe-inline'", "style-src 'unsafe-inline' https://fonts.googleapis.com"))


def page(who, area, title, main, tabs="", add="", css="", js="", extra=""):
    """A whole admin page. `main` is the inside of <main>; `tabs` are (address, icon, name, is it the current one) rows."""
    nav = "" if not tabs else '<nav class="tabs" id="tabs" aria-label="Pages"><i class="tab-dot" id="tab_dot"></i>%s</nav>' % "".join(
        '<a href="%s"%s>%s%s%s</a>' % (to, ' aria-current="page"' if now else "", icon(ic), name, '<span class="badge" id="badge" hidden></span>' if ic == "bag" else "") for to, ic, name, now in tabs)
    return (demand_admin.PAGE[:demand_admin.PAGE.index("<style>")].replace("FrescoKart admin</title>", "%s</title>" % html.escape(title))
            + "<style>" + demand_admin.STYLE + CSS + css + "</style></head><body>" + SPRITE
            + '<a class="skip" href="#main" id="skip">Skip to the page</a><header class="top"><div class="top-a"><a class="brand" href="%s" aria-label="FrescoKart admin"><img src="/img/symbol-colour.svg" alt="" width="28" height="28">'
              '<span class="wm">Fresco<span class="k">Kart</span></span></a>%s</div><div class="top-end"><span class="live" id="live"><i></i><span id="liveText">Live</span></span>%s</div></header>'
            % ([a for a in AREAS if a[1] == area][0][2], menu(who, area), add)
            + nav + '<main id="main" tabindex="-1">' + main + "</main>" + POPUPS + extra + '<script>(function(){"use strict";' + POP_JS + JS + js + "})();</script></body></html>")


def for_script(value):
    """A value to write inside <script>: nothing in it can close the tag."""
    return json.dumps(value, ensure_ascii=False).replace("<", "\\u003c")
