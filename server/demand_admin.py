"""The /admin/leads page: sign-ups, places, links and setup, in the home page's look. demand.py serves it after the admin
password check. Everything on it comes from POST /admin/leads/api; it refreshes by itself every 20 seconds.
Who sees what: ME is the person signed in and PAGES the list of pages, both from team.py. The server already left out what
they may not see; see() and can() here only keep the page tidy. The main admin manages the others under Setup > Team.
Four parts below: STYLE, BODY (five pages, one shown at a time by the address: #today #people #places #links #setup), SCRIPT, PAGE."""

STYLE = r"""
/* The admin in the home page's look: white page, soft tinted tiles, ink and lime. Phone first; wider from 720px and 1000px.
   Customers are green, shops orange, riders blue everywhere (checked for colour-blind readers). */
:root{
  --ink:#0F2319;--ink2:#2B3B32;--muted:#4F6057;--green:#006B48;--green-d:#0B5A36;--lime:#C8F46F;--orange:#C8380A;
  --mint:#EDF4E8;--mint2:#E0EDD8;--sky:#E3F0F2;--blush:#FAE8E2;--sand:#F7EFDD;--tile:#F4F6F1;--line:#E4EAE2;--focus:#0A5C8C;--bad:#A82E06;
  --c:#0E8A5A;--s:#C8380A;--rd:#2C78B8;
  --display:'Bricolage Grotesque',system-ui,sans-serif;--body:'Plus Jakarta Sans','Noto Sans Malayalam',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
  --gap:12px;--out:cubic-bezier(.2,.8,.2,1);--spring:cubic-bezier(.3,1.5,.5,1);
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;color-scheme:light;scroll-padding-top:96px}
body{margin:0;background:#fff;color:var(--ink);font:500 15px/1.5 var(--body);-webkit-font-smoothing:antialiased;overflow-x:clip}
body.lock{overflow:hidden}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer;border:0;background:none;padding:0;-webkit-tap-highlight-color:transparent}
a{color:inherit;-webkit-tap-highlight-color:transparent}
img{display:block;max-width:100%;height:auto}
ul,ol{list-style:none;margin:0;padding:0}
h1,h2,h3,p,dl,dd{margin:0}
[hidden]{display:none!important}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
svg.i{flex:none;width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.skip{position:absolute;left:16px;top:-60px;z-index:60;padding:12px 18px;border-radius:99px;background:var(--ink);color:#fff;font-weight:700;text-decoration:none}
.skip:focus{top:12px}
.sprite{position:absolute;width:0;height:0}

/* header and the five pages: a capsule on top, on phones the pages sit in a bar at the thumb */
.top{position:fixed;z-index:40;left:10px;right:10px;top:calc(10px + env(safe-area-inset-top));max-width:1240px;margin:0 auto;height:58px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 7px 0 16px;border-radius:99px}
.top,.tabs{background:rgba(255,255,255,.88);-webkit-backdrop-filter:saturate(1.6) blur(16px);backdrop-filter:saturate(1.6) blur(16px);box-shadow:0 1px 0 rgba(255,255,255,.8) inset,0 8px 28px rgba(15,35,25,.10),0 0 0 1px rgba(15,35,25,.05)}
.brand{display:flex;align-items:center;gap:8px;color:var(--green);text-decoration:none;font:800 21px/1 var(--display);letter-spacing:-.04em;white-space:nowrap}
.brand .k{color:var(--orange)}
.top-end{display:flex;align-items:center;gap:12px}
.live{display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:600;color:var(--muted);white-space:nowrap}
.live i{width:9px;height:9px;border-radius:50%;background:#3DBB6E;box-shadow:0 0 0 0 rgba(61,187,110,.5);animation:pulse 2.4s infinite}
.live.off i{background:#E0662A;animation:none}
.live.off{color:var(--bad)}
@keyframes pulse{70%,100%{box-shadow:0 0 0 8px rgba(61,187,110,0)}}
.add{display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 13px;border-radius:99px;background:var(--ink);color:#fff;font-weight:700;font-size:14px;white-space:nowrap;transition:background-color .2s,transform .16s var(--out)}
.add span{display:none}
.add svg{color:var(--lime);width:18px;height:18px;stroke-width:2.6}
.add:active{transform:scale(.96)}
.tabs{position:fixed;z-index:41;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));max-width:460px;margin:0 auto;height:66px;padding:6px;border-radius:99px;display:grid;grid-template-columns:repeat(5,1fr)}
.tabs a{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border-radius:99px;text-decoration:none;font-size:11px;line-height:1;font-weight:700;color:var(--muted);transition:color .2s}
.tabs a[aria-current]{color:var(--ink)}
.tabs svg{width:21px;height:21px}
.tab-dot{position:absolute;top:6px;bottom:6px;left:0;width:0;border-radius:99px;background:var(--lime);transition:transform .42s var(--spring),width .3s var(--out)}
.badge{position:absolute;left:calc(50% + 5px);top:3px;min-width:19px;height:19px;padding:0 5px;border-radius:99px;background:var(--orange);color:#fff;font-size:11px;line-height:19px;font-weight:800;text-align:center;font-variant-numeric:tabular-nums}

main{max-width:1260px;margin:0 auto;padding:calc(88px + env(safe-area-inset-top)) 10px calc(110px + env(safe-area-inset-bottom))}
.view{animation:in .45s var(--out)}
@keyframes in{from{opacity:0;transform:translateY(14px)}}
h1{font:800 clamp(37px,10.6vw,50px)/.98 var(--display);letter-spacing:-.045em;text-wrap:balance}
h1 i{display:block;font:italic 300 .62em/1.2 var(--body);letter-spacing:-.04em;color:var(--ink2)}
h1 b{display:block;font-weight:800}
h2{font:800 21px/1.12 var(--display);letter-spacing:-.03em}
.sub{color:var(--muted);font-size:13.5px;line-height:1.45}
.vh{padding:8px 8px 18px}
.vh-r{display:flex;align-items:flex-end;justify-content:space-between;gap:12px}.self{align-self:start}
.dl{width:48px;height:48px;padding:0;flex:none}.dl span{display:none}.dl svg{width:20px;height:20px}

/* tiles */
.bento{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gap)}
.tile{position:relative;grid-column:1/-1;min-width:0;border-radius:28px;padding:20px;background:var(--tile)}
.th{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:14px}
.th .sub{margin-top:4px}
.th:not(:has(.sub)){align-items:center}
.mint{background:var(--mint)}.mint2{background:var(--mint2)}.sky{background:var(--sky)}.blush{background:var(--blush)}.sand{background:var(--sand)}
.lime{background:var(--lime)}.ink{background:var(--ink);color:#fff}
.white{background:#fff;box-shadow:inset 0 0 0 1.5px var(--line)}

/* buttons */
.btn-go{display:inline-flex;align-items:center;justify-content:space-between;gap:12px;min-height:54px;padding:6px 6px 6px 22px;border-radius:99px;background:var(--ink);color:#fff;text-decoration:none;font-weight:700;font-size:16px;line-height:1.15;white-space:nowrap;transition:background-color .2s,transform .16s var(--out)}
.go{flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:50%;background:var(--lime);color:var(--ink);transition:transform .35s var(--spring)}
.btn-go:active{transform:scale(.97)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 17px;border-radius:99px;background:#fff;box-shadow:inset 0 0 0 1.5px #D5DED3;text-decoration:none;font-weight:700;font-size:14px;line-height:1.2;white-space:nowrap;transition:background-color .2s,box-shadow .2s,transform .16s var(--out)}
.btn:active{transform:scale(.97)}
.btn svg{width:17px;height:17px}
.btn.pri{background:var(--ink);color:#fff;box-shadow:none}
.btn.bad{color:var(--bad)}
.btn.badfill{background:var(--bad);color:#fff;box-shadow:none}
.btn.mini{min-height:36px;padding:0 13px;font-size:13px}
.btn[disabled]{opacity:.5;pointer-events:none}
.wa{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 16px;border-radius:99px;background:var(--green);color:#fff;text-decoration:none;font-weight:700;font-size:14px;white-space:nowrap;transition:background-color .2s,transform .16s var(--out)}
.wa svg{width:18px;height:18px}
.wa:active{transform:scale(.97)}
.lk{font-weight:700;font-size:14px;text-decoration:underline;text-decoration-thickness:1.5px;text-underline-offset:4px;text-decoration-color:rgba(15,35,25,.3);min-height:32px;display:inline-flex;align-items:center}
@media (hover:hover){
  .btn-go:hover{background:#17362a}.btn-go:hover .go{transform:scale(1.06) rotate(-45deg)}
  .btn:hover{box-shadow:inset 0 0 0 1.5px var(--ink)}.btn.pri:hover,.add:hover{background:var(--green)}.btn.badfill:hover{background:#8C2605}
  .wa:hover{background:#00593C}.lk:hover{text-decoration-color:currentColor}
}

/* fields */
.fl{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:13px;font-weight:700;color:var(--ink2)}
.fl small{font-weight:600;color:var(--muted)}
.in{width:100%;min-width:0;height:50px;padding:0 16px;border:0;border-radius:16px;background:#fff;box-shadow:inset 0 0 0 1.5px #D3DCD1;font-size:16px;font-weight:600;color:var(--ink);outline:none;transition:box-shadow .2s}
textarea.in{height:auto;padding:13px 16px;line-height:1.5;resize:vertical}
.in::placeholder{color:#6A7A70;font-weight:500;opacity:1}
.in:focus{box-shadow:inset 0 0 0 2.5px var(--ink)}
select.in,.st select{-webkit-appearance:none;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' fill='none' stroke='%230F2319' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m1.500 1.500 4.500 4.500 4.500-4.500'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 15px center;padding-right:36px;text-overflow:ellipsis}
input[type=file].in{padding:11px 12px;font-size:14px}
input[type=file].in::file-selector-button{height:28px;margin-right:12px;padding:0 12px;border:0;border-radius:99px;background:var(--mint2);font:700 13px/28px var(--body);color:var(--ink)}
.form{display:grid;gap:14px}
.msg{font-weight:700;font-size:14px;line-height:1.4}.msg.ok{color:var(--green)}.msg.no{color:var(--bad)}
.msg:empty{display:none}
.seg{display:inline-flex;gap:4px;padding:4px;border-radius:99px;background:rgba(15,35,25,.07)}
.seg button{min-height:36px;padding:0 14px;border-radius:99px;font-weight:700;font-size:13.5px;line-height:1.2;color:var(--muted);white-space:nowrap;transition:background-color .2s,color .2s}
.seg button[aria-pressed=true]{background:#fff;color:var(--ink);box-shadow:0 2px 8px rgba(15,35,25,.12)}

/* today */
.hero{overflow:hidden;min-height:348px;padding:26px 22px 24px;background:var(--mint);display:flex;flex-direction:column}
.hero-t{position:relative;z-index:2;display:flex;flex-direction:column;flex:1;align-items:flex-start}
.hero p{margin-top:12px;max-width:15.5em;text-wrap:balance;color:var(--ink2);font-size:15.5px;line-height:1.45}
.hero .btn-go{margin-top:auto}
.hero h1 b{text-wrap:balance;max-width:8.2em}
.hero-line{position:absolute;left:0;right:-20px;bottom:0;width:auto;max-width:none;height:118px;opacity:.38}
.hero-art{position:absolute;z-index:1;right:-14px;bottom:-12px;width:150px;filter:drop-shadow(0 18px 18px rgba(15,35,25,.18))}
.num{grid-column:span 1;min-height:148px;overflow:hidden;text-decoration:none;display:flex;flex-direction:column;padding:17px 18px;transition:transform .3s var(--out)}
.num b{font:800 47px/1 var(--display);letter-spacing:-.05em;font-variant-numeric:tabular-nums;margin-top:6px}
.num .l{font-weight:700;font-size:14.5px}
.num .m{margin-top:auto;font-size:13px;font-weight:600;color:var(--ink2);line-height:1.35;position:relative;z-index:1}
.num img{position:absolute;right:-12px;bottom:-9px;width:92px;filter:drop-shadow(0 10px 10px rgba(15,35,25,.16));transition:transform .5s var(--spring)}
.num .a-rider{width:67px;right:2px;bottom:-16px}
.num.lime{justify-content:flex-start}
@media (hover:hover){a.num:hover img{transform:translateY(-6px) rotate(-2deg) scale(1.05)}}

/* people rows, shared by Today and People */
.ppl{display:grid;gap:10px}
.p{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:11px 8px;align-items:center;padding:13px;border-radius:22px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--line)}
.p-main{grid-column:1/-1;display:grid;grid-template-columns:46px minmax(0,1fr) auto;gap:3px 12px;align-items:center;text-align:left;width:100%;border-radius:14px}
.p-main::after{content:"";position:absolute;inset:0;border-radius:22px}
.p>:not(.p-main){position:relative;z-index:1}
.av{position:relative;flex:none;display:grid;place-items:center;width:46px;height:46px;border-radius:50%;font:800 16px/1 var(--display);letter-spacing:-.02em;color:var(--ink)}
.av.customer{background:var(--mint2)}.av.shop{background:#F8D9CE}.av.rider{background:#CFE3F0}
.av svg{width:21px;height:21px}
.who{min-width:0}
.who b{display:block;font-weight:700;font-size:16px;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.who span{display:block;font-size:13.5px;line-height:1.35;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.who .ro{display:inline;font-weight:700}
.ro.customer{color:#0A6B46}.ro.shop{color:#B0330A}.ro.rider{color:#1F5F95}
.when{align-self:start;padding-top:3px;font-size:12.5px;font-weight:600;color:var(--muted);white-space:nowrap}
.p-more{display:none}
.st{display:block;min-width:0}
.st select{width:100%;max-width:190px;height:44px;padding:0 32px 0 16px;border:0;border-radius:99px;font-weight:700;font-size:14px;outline-offset:2px;cursor:pointer;background-color:var(--tile);background-position:right 14px center}
.st.new select{background-color:var(--lime)}.st.welcomed select{background-color:var(--mint2)}.st.in_group select{background-color:#BFE3CF}.st.prebooked select{background-color:#F6DFA6}
.p.flash{animation:flash 1.1s}
@keyframes flash{0%,60%{box-shadow:inset 0 0 0 2.5px #86CB1E}}
.empty{padding:26px 20px;border-radius:22px;background:var(--tile);text-align:center;color:var(--ink2);font-weight:600}
.empty b{display:block;font:800 20px/1.2 var(--display);letter-spacing:-.03em;color:var(--ink);margin-bottom:4px}
#t_queue .empty{background:var(--mint)}
#queue{gap:0}
#queue .p{grid-template-columns:minmax(0,1fr) auto;gap:10px;padding:10px 0;border-radius:0;box-shadow:none;border-top:1px solid var(--line)}
#queue .p:first-child{border-top:0;padding-top:2px}#queue .p:last-child{padding-bottom:0}
#queue .p-main{grid-column:auto;grid-template-columns:44px minmax(0,1fr)}#queue .p-main::after{border-radius:14px}
#queue .av{width:44px;height:44px}
#queue .who b{display:flex;align-items:baseline;gap:8px}#queue .who b em{overflow:hidden;text-overflow:ellipsis}#queue .who .when{padding:0;font-size:12.5px;overflow:visible}
.who em{font-style:normal}
#queue .wa{min-height:42px;padding:0 14px 0 12px;font-size:13.5px;gap:7px}

/* sign-ups per day */
.chart{position:relative;height:190px;margin-top:20px;padding-left:24px}
.grid-l{position:absolute;left:24px;right:0;height:1px;background:var(--line)}
.grid-l span{position:absolute;left:-24px;top:-8px;font-size:11px;line-height:16px;font-weight:600;color:var(--muted);font-variant-numeric:tabular-nums}
.cols{position:absolute;inset:0 0 0 24px;display:flex}
.col{position:relative;flex:1;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;cursor:default}
.col .bars{width:min(24px,72%);display:flex;flex-direction:column-reverse;gap:2px;transform-origin:50% 100%}
.anim .col .bars{animation:grow .8s var(--out) both;animation-delay:calc(var(--n)*32ms)}
@keyframes grow{from{transform:scaleY(0)}}
.bars i{display:block;min-height:3px}.bars i:last-child{border-radius:4px 4px 0 0}
.k-customer{background:var(--c)}.k-shop{background:var(--s)}.k-rider{background:var(--rd)}
.col .cap{margin-bottom:5px;font-size:12px;line-height:1;font-weight:800;font-variant-numeric:tabular-nums}
.col.on::before{content:"";position:absolute;inset:-6px 0 -24px;border-radius:9px;background:rgba(15,35,25,.055)}
.xl{display:flex;margin:8px 0 0 24px}
.xl span{flex:1;min-width:0;text-align:center;font-size:11px;font-weight:600;color:var(--muted);white-space:nowrap}
.xl span:last-child{color:var(--ink);font-weight:800}
.legend{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:14px;font-size:13px;font-weight:600;color:var(--ink2)}
.legend i{display:inline-block;width:11px;height:11px;border-radius:4px;margin-right:7px;vertical-align:-1px}
.tip{position:absolute;z-index:5;top:-8px;left:0;pointer-events:none;padding:10px 13px;border-radius:14px;background:var(--ink);color:#fff;font-size:12.5px;line-height:1.5;white-space:nowrap;opacity:0;transition:opacity .15s,transform .2s var(--out)}
.tip.on{opacity:1}
.tip b{font-size:13.5px}.tip i{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:6px}
.tip .k-customer{background:#4CCB97}.tip .k-shop{background:#FF8A5E}.tip .k-rider{background:#7DB9EC}
.tb{width:100%;border-collapse:collapse;font-size:13.5px}
.tb th{font-weight:700;color:var(--muted);text-align:left;font-size:12.5px}.tb th,.tb td{padding:7px 8px 7px 0;border-bottom:1px solid var(--line)}
.tb .n{text-align:right;font-variant-numeric:tabular-nums;padding-right:0}

/* what needs you */
.todo{display:grid;gap:8px}
.todo li>*{display:grid;grid-template-columns:34px minmax(0,1fr) 20px;gap:12px;align-items:center;width:100%;min-height:60px;padding:11px 14px 11px 12px;border-radius:18px;background:rgba(255,255,255,.09);text-align:left;text-decoration:none;color:#fff;transition:background-color .2s}
.todo li>div{background:none;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.13);grid-template-columns:34px minmax(0,1fr)}
.todo .d{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--lime);color:var(--ink)}
.todo .d svg{width:17px;height:17px;stroke-width:2.6}
.todo li>div .d{background:rgba(255,255,255,.12);color:var(--lime)}
.todo span span span{display:inline}
.todo b{display:block;font-size:14.5px;line-height:1.35}.todo span span{display:block;font-size:13px;line-height:1.4;color:#C3D2C8}
.todo li>*>svg{width:18px;height:18px;opacity:.7}
@media (hover:hover){.todo li>:is(a,button):hover{background:rgba(255,255,255,.16)}}

/* journey and meters */
.jn{display:grid;gap:13px}
.jn li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;font-weight:700;font-size:14.5px}
.jn em{font-style:normal;font-weight:600;color:var(--muted);font-size:13px;margin-left:6px}
.jn .bar{grid-column:1/-1}
.bar{display:flex;gap:2px;height:10px;border-radius:99px;background:rgba(15,35,25,.07);overflow:hidden}
:where(.bar) i{display:block;border-radius:0 4px 4px 0;background:var(--c);min-width:4px;transition:width .7s var(--out)}
#t_jn{display:flex;flex-direction:column}#journey{flex:1;display:flex;flex-direction:column}#journey .jn{flex:1;align-content:space-between}#journey .wk{margin-top:22px}
.wk{display:flex;gap:8px;margin-top:18px}
.wk span{flex:1;padding:12px 14px;border-radius:18px;background:#fff;font-size:13px;font-weight:600;line-height:1.35;color:var(--ink2)}
.wk b{display:block;font:800 25px/1.1 var(--display);letter-spacing:-.04em;color:var(--ink)}

/* places */
.pl{display:grid;gap:10px}
.pl button{display:block;width:100%;text-align:left;padding:15px 16px 16px;border-radius:22px;background:#fff;box-shadow:inset 0 0 0 1.5px var(--line);transition:box-shadow .2s}
.pl-h{display:flex;align-items:flex-start;gap:12px;margin-bottom:12px}
.rk{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--sky);font:800 14px/1 var(--display)}
.pl li:first-child .rk{background:var(--lime)}
.pl-h>span:nth-child(2){flex:1;min-width:0}
.pl-h b{display:block;font-size:16px;line-height:1.3}.pl-h small{display:block;font-size:13px;line-height:1.4;font-weight:600;color:var(--muted)}
.flag{flex:none;padding:4px 10px;border-radius:99px;background:var(--mint);font-size:12px;line-height:1.4;font-weight:700;color:var(--green-d)}
.flag.go-on{background:var(--lime);color:var(--ink)}
.m3{display:grid;grid-template-columns:1.7fr 1fr 1fr;gap:12px}
.m3 span{font-size:12.5px;font-weight:600;color:var(--muted);line-height:1.35}
.m3 strong{font-weight:800;font-size:14px;color:var(--ink);font-variant-numeric:tabular-nums}
.m3 .bar{height:8px;margin-top:6px}
.pl .also{margin-top:11px;font-size:13px;line-height:1.4;color:var(--muted)}
.stack{display:contents}.o1{order:1}.o2{order:2}.o3{order:3}.o4{order:4}.o5{order:5}.o6{order:6}
.maptile{overflow:hidden}
.map{position:relative;width:190px;height:334px;margin:4px 0 10px calc((100% - 190px)/2 - 24px)}
.map>img{width:100%;filter:drop-shadow(0 1px 0 #B9D6B0) drop-shadow(0 4px 0 #A9CB9E) drop-shadow(0 4px 0 #A9CB9E) drop-shadow(0 22px 18px rgba(15,35,25,.14))}
.mk{position:absolute;width:0;height:0}
.mk::before{content:"";position:absolute;left:-4px;top:-4px;width:8px;height:8px;border-radius:50%;background:rgba(11,90,54,.28)}
.mk.has::before{left:-6px;top:-6px;width:12px;height:12px;background:var(--ink);box-shadow:0 0 0 2.5px #fff}
.mk button{position:absolute;top:-14px;height:28px;padding:0 11px;border-radius:99px;background:#fff;box-shadow:0 4px 14px rgba(15,35,25,.14);font-size:12.5px;line-height:28px;font-weight:600;white-space:nowrap;transition:background-color .2s,color .2s}
.mk button::after{content:"";position:absolute;inset:-5px -4px}
.mk.l button{right:12px}.mk.r button{left:12px}
.mk b{margin-left:5px;font-weight:800;font-variant-numeric:tabular-nums}
.mk.top1 button{background:var(--ink);color:#fff}
.ds{display:grid;gap:2px}
.ds button{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 12px;align-items:center;width:100%;min-height:50px;padding:8px 10px;margin:0 -10px;width:calc(100% + 20px);border-radius:14px;text-align:left;font-weight:700;font-size:14.5px}
.ds .bar{grid-column:1/-1;background:none;border-radius:0}.ds .bar i{border-radius:0}.ds .bar i:last-child{border-radius:0 4px 4px 0}
.ds em{font-style:normal;font-weight:600;font-size:13px;color:var(--muted);margin-right:8px}
.nobody{margin-top:12px;font-size:13.5px;line-height:1.5;color:var(--muted)}
.rows{display:grid}
.rows li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 14px;align-items:center;padding:11px 0;border-top:1px solid rgba(15,35,25,.09)}
.rows li:first-child{border-top:0;padding-top:0}.rows li:last-child{padding-bottom:0}
.rows b{font-size:15px;line-height:1.35;overflow-wrap:anywhere}.rows span{font-size:13px;line-height:1.4;color:var(--muted);font-weight:600}
.rows .n{grid-row:span 2;font:800 24px/1 var(--display);letter-spacing:-.04em;color:var(--ink);font-variant-numeric:tabular-nums;text-align:right}
.rows .ok{color:var(--green);font-weight:700}
@media (hover:hover){.pl button:hover{box-shadow:inset 0 0 0 1.5px var(--ink)}.ds button:hover{background:rgba(15,35,25,.05)}.mk button:hover{background:var(--lime);color:var(--ink)}}

/* people */
.scroll{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 -10px;padding:3px 10px}
.scroll::-webkit-scrollbar{display:none}
.chip{flex:none;display:inline-flex;align-items:center;gap:7px;height:44px;padding:0 16px;border-radius:99px;background:var(--tile);font-weight:700;font-size:14px;white-space:nowrap;transition:background-color .2s,color .2s}
.chip em{font-style:normal;font-weight:700;font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
.chip[aria-pressed=true]{background:var(--ink);color:#fff}.chip[aria-pressed=true] em{color:var(--lime)}
.chip i{width:9px;height:9px;border-radius:3px}
@media (hover:hover){.chip:not([aria-pressed=true]):hover{background:var(--mint2)}}
.fil{display:grid;grid-template-columns:minmax(0,1fr) 138px;gap:8px;margin:10px 0 14px}
.srch{position:relative}.srch svg{position:absolute;left:17px;top:15px;color:var(--muted)}
.srch .in{padding-left:47px;border-radius:99px;background:var(--tile);box-shadow:none}.srch .in:focus{background:#fff;box-shadow:inset 0 0 0 2.5px var(--ink)}
.fil select.in{font-size:16px;padding-left:16px;letter-spacing:-.01em;border-radius:99px;background-color:var(--tile);box-shadow:none;height:50px}
.fil select.in:focus-visible{box-shadow:inset 0 0 0 2.5px var(--ink)}
.found{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;min-height:36px;margin-bottom:10px;padding:0 6px;font-size:14px;font-weight:600;color:var(--muted)}
.clr{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 8px 0 14px;border-radius:99px;background:var(--lime);color:var(--ink);font-weight:700;font-size:13.5px}
.clr svg{width:16px;height:16px}
.more{display:flex;justify-content:center;margin-top:16px}

/* links */
.maker{overflow:hidden}
.maker .form{position:relative;z-index:1}
.maker>img{position:absolute;right:14px;top:16px;width:50px;filter:drop-shadow(0 10px 10px rgba(15,35,25,.2))}
.maker .th{padding-right:64px}
.out{margin-top:16px;padding:16px;border-radius:22px;background:#fff;display:grid;gap:14px;justify-items:start}
.out .url{font:600 13.5px/1.5 ui-monospace,Consolas,monospace;overflow-wrap:anywhere}
.out img{width:196px;height:196px;image-rendering:pixelated;border-radius:14px;box-shadow:inset 0 0 0 1.5px var(--line)}
.src{display:grid}
.src li{padding:13px 0;border-top:1px solid rgba(15,35,25,.09);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px 14px;align-items:baseline}
.src li:first-child{border-top:0;padding-top:0}
.src b{font-size:14.5px;line-height:1.35;overflow-wrap:anywhere}
.src .n{font:800 22px/1 var(--display);letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.src .bar{grid-column:1/-1;background:none;border-radius:0}.src .bar i{border-radius:0}.src .bar i:last-child{border-radius:0 4px 4px 0}
.src p{grid-column:1/-1;font-size:13px;line-height:1.4;font-weight:600;color:var(--muted)}

/* setup */
.set{border-radius:28px;background:var(--tile)}
.set>summary{list-style:none;display:grid;grid-template-columns:46px minmax(0,1fr) 40px;gap:14px;align-items:center;padding:16px;cursor:pointer;border-radius:28px;-webkit-tap-highlight-color:transparent}
.set>summary::-webkit-details-marker{display:none}
.set .ic{display:grid;place-items:center;width:46px;height:46px;border-radius:16px;background:#fff}
.set summary b{display:block;font:800 18px/1.2 var(--display);letter-spacing:-.025em}
.set summary span span{display:block;margin-top:2px;font-size:13.5px;line-height:1.4;color:var(--muted)}
.set summary .y{color:var(--green);font-weight:700}.set summary .x{color:var(--bad);font-weight:700}
.pm{position:relative;width:40px;height:40px;border-radius:50%;background:#fff;transition:background-color .25s,transform .4s var(--spring)}
.pm::before,.pm::after{content:"";position:absolute;left:13px;right:13px;top:19px;height:2.4px;border-radius:2px;background:var(--ink)}
.pm::after{transform:rotate(90deg);transition:transform .35s var(--out)}
.set[open] .pm{background:var(--lime);transform:rotate(180deg)}.set[open] .pm::after{transform:none}
.sb{padding:4px 18px 22px;display:grid;gap:16px}
.sb>p,.sb li{font-size:14.5px;line-height:1.55;color:var(--ink2)}
.steps{counter-reset:s;display:grid;gap:12px}
.steps li{counter-increment:s;position:relative;padding-left:42px;min-height:30px}
.steps li::before{content:counter(s);position:absolute;left:0;top:-2px;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#fff;font:800 13px/1 var(--display);color:var(--ink)}
code{font:600 .92em/1.4 ui-monospace,Consolas,monospace;padding:2px 6px;border-radius:7px;background:rgba(15,35,25,.07);overflow-wrap:anywhere}
.how>summary{cursor:pointer;font-weight:700;min-height:36px}
.how[open]>summary{margin-bottom:12px}
.grp{display:grid;gap:8px;padding:14px;border-radius:20px;background:#fff}
.grp .g-top{display:flex;align-items:center;justify-content:space-between;gap:10px;font-weight:700;min-height:32px}
.grp .g-top small{font-weight:600;color:var(--muted)}
.grp .in{background:var(--tile);box-shadow:none}.grp .in:focus{background:#fff;box-shadow:inset 0 0 0 2.5px var(--ink)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
textarea.code-b{width:100%;height:260px;font:500 12px/1.5 ui-monospace,Consolas,monospace!important;white-space:pre;overflow:auto}
.acts{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.tm{display:grid;gap:8px}
.tm button{width:100%;display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:3px 12px;align-items:center;padding:12px;border-radius:20px;background:#fff;text-align:left}
.tm .av{width:44px;height:44px;background:var(--mint2)}.tm .off .av{background:var(--line);color:var(--muted)}
.tm .who span{white-space:normal}.tm .who span span{display:inline}#tm_user:disabled{background-color:var(--tile);color:var(--muted);opacity:1}.tm .flag{align-self:start}.tm .off .flag{background:var(--blush);color:var(--bad)}
.tm .empty{padding:14px 16px;border-radius:20px;background:#fff;font-size:14.5px;color:var(--muted)}
.acc{display:grid}
.acc>div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:center;padding:11px 0;border-top:1px solid var(--line)}
.acc>div:first-child{border-top:0}
.acc b{font-size:15px;line-height:1.3}.acc p{grid-column:1/-1;font-size:13px;line-height:1.45;color:var(--muted)}
.acc .seg button{padding:0 12px;font-size:13px}
.login{font:600 14.5px/1.7 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;padding:16px;border-radius:22px;background:var(--mint)}
.others{display:flex;flex-wrap:wrap;gap:8px;margin:22px 8px 0}
.ro-note{margin-bottom:12px;padding:14px 18px;font-weight:600;font-size:14.5px}
.st.ro-st{justify-self:start;padding:0 16px;height:44px;line-height:44px;border-radius:99px;font-weight:700;font-size:14px;background:var(--tile)}
.st.ro-st.new{background:var(--lime)}.st.ro-st.welcomed{background:var(--mint2)}.st.ro-st.in_group{background:#BFE3CF}.st.ro-st.prebooked{background:#F6DFA6}
.no-people .need-people,.no-people #t_queue,.no-people #t_refs,.ro-people .dl,.ro-people #add_open,.ro-links #v_reset,
.ro-setup #set_import,.ro-setup #sh_how,.ro-setup #tg_how,.ro-setup #set_groups .btn,.ro-setup #set_targets .btn,.ro-setup #set_telegram .btn,.ro-setup #set_sheet .btn,.ro-setup #sh_code{display:none!important}
.no-people .hero{grid-column:1/-1}.ro-people .top{padding-right:20px}
.no-people :is(.pl,.ds,.mk,.rows) button:disabled{opacity:1;cursor:default;pointer-events:none}
.ro-setup .in:disabled{opacity:1;-webkit-text-fill-color:currentColor;background-color:var(--tile);color:var(--ink2)}
.foot{margin:22px 8px 0;max-width:62em;font-size:13px;line-height:1.55;color:var(--muted)}

/* sheets: one person, add someone, are you sure */
dialog{border:0;padding:0;color:inherit;background:#fff;max-width:none;max-height:none}
dialog::backdrop{background:rgba(15,35,25,.42);animation:fade .25s}
@keyframes fade{from{opacity:0}}
.sheet{position:fixed;inset:auto 0 0;width:100%;height:auto;max-height:92dvh;border-radius:30px 30px 0 0;overflow:auto;overscroll-behavior:contain}
.sheet[open]{animation:up .42s var(--out)}
@keyframes up{from{transform:translateY(60%)}}
.sh-in{padding:18px 16px calc(24px + env(safe-area-inset-bottom));display:grid;gap:16px}
.sh-top{display:flex;align-items:center;gap:13px}
.sh-top .av{width:56px;height:56px;font-size:19px}
.sh-top .who{flex:1}
.sh-top h2{font-size:24px;overflow-wrap:anywhere}
.sh-top .sub{margin-top:3px}.sh-top .sub span{display:inline}
.x{flex:none;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--tile);align-self:flex-start}
.lab{font-weight:700;font-size:13.5px;color:var(--ink2);margin-bottom:8px}
.pills{display:flex;flex-wrap:wrap;gap:7px}
.pills button{min-height:40px;padding:0 14px;border-radius:99px;background:var(--tile);font-weight:700;font-size:13.5px;transition:background-color .2s}
.pills button[aria-pressed=true]{background:var(--ink);color:#fff}
.talk{padding:14px;border-radius:24px;background:var(--mint);display:grid;gap:12px}
.talk .seg{justify-self:start}
.talk-h{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between}
.bub{display:block;width:100%;border:0;border-radius:20px 20px 6px 20px;padding:14px 16px;background:#fff;box-shadow:0 2px 0 rgba(15,35,25,.05);font-size:15px;line-height:1.55;font-weight:500;resize:none;overflow:hidden;outline:none;max-height:34vh}
.bub:focus{box-shadow:inset 0 0 0 2.5px var(--ink);overflow:auto}
.talk .btn-go{width:100%}
.talk .duo{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.talk .btn{width:100%}
.facts{display:grid;gap:0;border-radius:22px;box-shadow:inset 0 0 0 1.5px var(--line);padding:4px 16px}
.facts div{display:grid;grid-template-columns:104px minmax(0,1fr);gap:12px;padding:11px 0;border-top:1px solid var(--line);font-size:14.5px;line-height:1.45}
.facts div:first-child{border-top:0}
.facts dt{color:var(--muted);font-weight:600}.facts dd{font-weight:600;overflow-wrap:anywhere}
.nx{display:flex;align-items:center;gap:12px;width:100%;padding:11px 12px;border-radius:22px;background:var(--lime);text-align:left;font-weight:700}
.nx .av{background:#fff}
.nx small{display:block;font-size:12.5px;font-weight:700;color:var(--ink2)}
.nx span:nth-child(2){flex:1;min-width:0}
.box{position:fixed;inset:0;margin:auto;width:min(520px,calc(100% - 24px));height:fit-content;max-height:calc(100dvh - 24px);overflow:auto;border-radius:30px;padding:22px 20px}
.box[open]{animation:pop .32s var(--out)}
@keyframes pop{from{transform:translateY(18px) scale(.97);opacity:0}}
.box .th{margin-bottom:18px}
.box h2{font-size:25px}
#ask{max-width:400px}
#ask p{margin:8px 0 20px;color:var(--ink2)}
#ask .acts{display:grid;grid-template-columns:1fr 1fr}

/* small notices */
.toasts{position:fixed;z-index:70;left:0;right:0;bottom:calc(88px + env(safe-area-inset-bottom));padding:0 12px;display:grid;justify-items:center;gap:8px;pointer-events:none}
.toast{pointer-events:auto;display:flex;align-items:center;gap:12px;max-width:100%;min-height:50px;padding:6px 8px 6px 20px;border-radius:99px;background:var(--ink);color:#fff;font-weight:600;font-size:14.5px;line-height:1.35;box-shadow:0 14px 34px rgba(15,35,25,.28);animation:pop .3s var(--out)}
.toast span{padding:6px 12px 6px 0}
.toast button{flex:none;height:38px;padding:0 15px;border-radius:99px;background:var(--lime);color:var(--ink);font-weight:700;font-size:13.5px}
.toast.no{background:#8C2605}

@media (min-width:560px){
  .add{padding:0 18px 0 15px}.add span,.dl span{display:inline}.dl{width:auto;padding:0 20px 0 17px}
  .hero-art{width:186px;right:8px}
}
@media (min-width:720px){
  :root{--gap:14px}
  main{padding-left:16px;padding-right:16px}
  .top{left:16px;right:16px}
  h1{font-size:54px}
  .tile{padding:24px}
  .bento{grid-template-columns:repeat(12,minmax(0,1fr))}
  .num{grid-column:span 3;min-height:172px;padding:20px}
  .num b{font-size:56px}
  .num img{width:122px}.num .a-rider{width:88px}
  .fil{grid-template-columns:minmax(0,1fr) 210px}
  .w7{grid-column:span 7}.w5{grid-column:span 5}.w8{grid-column:span 8}.w4{grid-column:span 4}.w6{grid-column:span 6}
  .cols2{grid-template-columns:1fr 1fr}.cols3{grid-template-columns:repeat(3,1fr)}
  .full{grid-column:1/-1}
  .sheet{inset:12px 12px 12px auto;width:470px;height:calc(100dvh - 24px);max-height:none;border-radius:30px}
  .sheet[open]{animation-name:side}
  .sh-in{padding:22px}.bub{max-height:46vh}
  .set>summary{padding:18px 20px}.sb{padding:4px 22px 24px}
  .box{padding:28px}
}
@keyframes side{from{transform:translateX(50%);opacity:0}}
@media (min-width:720px) and (max-width:999px){.w7,.w5,.w8,.w4{grid-column:1/-1}.setg,.bento .w6{grid-column:1/-1}}
@media (min-width:1000px){
  html{scroll-padding-top:110px}
  main{padding-top:110px;padding-bottom:70px}
  .top{top:18px;padding-left:20px}
  .tabs{left:50%;right:auto;bottom:auto;top:23px;height:48px;margin:0;transform:translateX(-50%);padding:0;gap:2px;max-width:none;display:flex;background:none;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}
  .tabs a{flex-direction:row;gap:0;padding:0 18px;font-size:14.5px}
  .tabs a svg{display:none}
  .tab-dot{top:0;bottom:0}
  .badge{position:static;margin-left:7px}
  .toasts{bottom:28px}
  h1{font-size:60px}
  .vh{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding:14px 8px 24px}
  .hero{min-height:430px;padding:34px 32px 30px}
  .hero h1{font-size:62px;max-width:7.4em}
  .hero-art{width:268px;right:14px;bottom:-20px}
  .hero-line{height:168px}
  .hero p{font-size:17px}
  #t_queue{display:flex;flex-direction:column}
  #queue{flex:1;align-content:space-between}
  .num{min-height:190px}.num b{font-size:62px}.num img{width:140px}.num .a-rider{width:102px}
  .stack{display:flex;flex-direction:column;gap:var(--gap);min-width:0}.stack .tile:last-child{flex:1}.bento>*,.stack>*{order:0}
  .chart{height:226px}
  .jn .bar{height:14px}
  .map{width:264px;height:465px;margin:6px auto 14px}
  .mk button{font-size:13.5px}
  .col .cap{font-size:13px}
  .setg{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}

  /* the list becomes one calm table-like card */
  #ppl{gap:0;border-radius:28px;box-shadow:inset 0 0 0 1.5px var(--line);padding:6px}
  #ppl .p{grid-template-columns:minmax(0,1fr) 168px 138px;gap:14px;padding:11px 12px;border-radius:22px;box-shadow:none}
  #ppl .p+.p::before{content:"";position:absolute;left:12px;right:12px;top:0;height:1px;background:var(--line)}
  #ppl .p-main{grid-column:auto;grid-template-columns:46px minmax(170px,1.15fr) minmax(0,1.35fr) 128px;gap:16px}
  #ppl .p-more{display:block;font-size:13.5px;line-height:1.45;color:var(--ink2);min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  #ppl .when{align-self:center;padding:0;white-space:normal;line-height:1.4}
  #ppl .when small{display:block;font-size:12.5px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #ppl .st select{max-width:none}
  #ppl .p>.wa,#ppl .p>.btn{width:100%}
}
.when small{display:none}
@media (min-width:1000px) and (hover:hover){#ppl .p:hover{background:var(--tile)}#ppl .p:hover::before,#ppl .p:hover+.p::before{opacity:0}#ppl .p:hover .st:not(.new,.welcomed,.in_group,.prebooked) select{background-color:#fff}}
@media (max-width:389px){.map{width:170px;height:299px;margin-left:calc((100% - 170px)/2 - 27px)}.mk button{top:-12px;height:24px;padding:0 8px;font-size:11px;line-height:24px}.mk b{margin-left:4px}.mk.l button{right:10px}.mk.r button{left:10px}}
@media (max-width:359px){#queue .when{display:none}.fil{grid-template-columns:minmax(0,1fr) 124px}.num b{font-size:40px}.m3{gap:8px}.tabs a{font-size:10px}.chip{padding:0 13px}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after,::backdrop{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
"""

BODY = r"""
<svg class="sprite" aria-hidden="true"><defs>
<symbol id="i-today" viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="10" rx="2.500"/><rect x="13" y="3" width="8" height="6" rx="2.500"/><rect x="13" y="11" width="8" height="10" rx="2.500"/><rect x="3" y="15" width="8" height="6" rx="2.500"/></symbol>
<symbol id="i-people" viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.870M16 3.130a4 4 0 0 1 0 7.750"/></symbol>
<symbol id="i-pin" viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></symbol>
<symbol id="i-link" viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.540.540l3-3a5 5 0 0 0-7.070-7.070l-1.720 1.710"/><path d="M14 11a5 5 0 0 0-7.540-.540l-3 3a5 5 0 0 0 7.070 7.070l1.710-1.710"/></symbol>
<symbol id="i-set" viewBox="0 0 24 24"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1.500 14h5M9.500 8h5M17.500 16h5"/></symbol>
<symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
<symbol id="i-x" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>
<symbol id="i-ok" viewBox="0 0 24 24"><path d="m5 12.500 4.500 4.500L19 7.500"/></symbol>
<symbol id="i-go" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
<symbol id="i-chat" viewBox="0 0 24 24"><path d="M7.900 20A9 9 0 1 0 4 16.100L2 22Z"/></symbol>
<symbol id="i-call" viewBox="0 0 24 24"><path d="M22 16.920v3a2 2 0 0 1-2.180 2 19.790 19.790 0 0 1-8.630-3.070 19.500 19.500 0 0 1-6-6 19.790 19.790 0 0 1-3.070-8.670A2 2 0 0 1 4.110 2h3a2 2 0 0 1 2 1.720c.130.960.360 1.900.700 2.810a2 2 0 0 1-.450 2.110L8.090 9.910a16 16 0 0 0 6 6l1.270-1.270a2 2 0 0 1 2.110-.450c.910.340 1.850.570 2.810.700A2 2 0 0 1 22 16.920z"/></symbol>
<symbol id="i-copy" viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2.500"/><path d="M5 15a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2"/></symbol>
<symbol id="i-bin" viewBox="0 0 24 24"><path d="M3 6h18M19 6v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a1.500 1.500 0 0 1 1.500-1.500h5A1.500 1.500 0 0 1 16 4v2"/></symbol>
<symbol id="i-down" viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></symbol>
<symbol id="i-find" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20.500 20.500-4.500-4.500"/></symbol>
<symbol id="i-bell" viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.300 20a2 2 0 0 0 3.400 0"/></symbol>
<symbol id="i-sheet" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 9v12"/></symbol>
<symbol id="i-goal" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.500"/><path d="M12 12h.010"/></symbol>
<symbol id="i-key" viewBox="0 0 24 24"><circle cx="8" cy="15" r="4.500"/><path d="M11.300 11.700 20 3M16 7l3 3M13.500 9.500l2 2"/></symbol>
<symbol id="i-up" viewBox="0 0 24 24"><path d="M12 16V5M7 9l5-5 5 5M5 20h14"/></symbol>
</defs></svg>
<a class="skip" href="#main" id="skip">Skip to the page</a>
<header class="top">
  <a class="brand" href="#today" aria-label="FrescoKart admin, today"><img src="/img/symbol-colour.svg" alt="" width="28" height="28"><span>Fresco<span class="k">Kart</span></span></a>
  <div class="top-end"><a class="live" id="lab" href="/admin/leads/model" style="text-decoration:none;color:var(--green);font-weight:800">Money lab</a><span class="live" id="live"><i></i><span id="liveText">Connecting…</span></span>
    <button type="button" class="add" id="add_open" aria-label="Add someone"><svg class="i"><use href="#i-plus"/></svg><span>Add someone</span></button></div>
</header>
<nav class="tabs" id="tabs" aria-label="Pages"><i class="tab-dot" id="tab_dot"></i>
  <a href="#today"><svg class="i"><use href="#i-today"/></svg>Today</a>
  <a href="#people"><svg class="i"><use href="#i-people"/></svg>People<span class="badge" id="badge" hidden></span></a>
  <a href="#places"><svg class="i"><use href="#i-pin"/></svg>Places</a>
  <a href="#links"><svg class="i"><use href="#i-link"/></svg>Links</a>
  <a href="#setup"><svg class="i"><use href="#i-set"/></svg>Setup</a>
</nav>

<main id="main" tabindex="-1">

<section class="view" id="v_today" aria-labelledby="h_today"><div class="bento">
  <div class="tile hero w7"><div class="hero-t"><h1 id="h_today"><i id="hero_i">Hello.</i><b id="hero_b">One moment…</b></h1><p id="hero_p"></p>
    <a class="btn-go" id="hero_go" href="#people" hidden><span id="hero_t">Say hello</span><span class="go"><svg class="i"><use href="#i-go"/></svg></span></a></div>
    <img class="hero-line" src="/img/home/line-low.webp" alt="" width="1065" height="290"><img class="hero-art" src="/img/home/rider.webp" alt="" width="506" height="754"></div>
  <div class="tile white w5" id="t_queue"><div class="th"><div><h2>Waiting for a hello</h2></div><a class="lk" href="#people" data-queue>See all</a></div><ul class="ppl" id="queue"></ul></div>
  <div class="tile num lime" id="n_today"></div>
  <a class="tile num mint2" href="#people" data-role="rider" id="n_rider"></a>
  <a class="tile num sand" href="#people" data-role="customer" id="n_customer"></a>
  <a class="tile num blush" href="#people" data-role="shop" id="n_shop"></a>
  <div class="tile white w8"><div class="th"><div><h2>Sign-ups each day</h2><p class="sub">Last 15 days</p></div><button type="button" class="btn mini" id="chart_t" aria-pressed="false">Numbers</button></div>
    <div id="chart"></div></div>
  <div class="tile ink w4"><div class="th"><h2>Worth doing next</h2></div><ul class="todo" id="todo"></ul></div>
  <div class="tile mint w5" id="t_jn"><div class="th"><h2>From sign-up to first order</h2></div><div id="journey"></div></div>
  <div class="tile w7"><div class="th"><h2>Closest to ready</h2><a class="lk" id="near_all" href="#places">All places</a></div><ul class="pl" id="near"></ul></div>
</div></section>

<section class="view" id="v_people" aria-labelledby="h_people" hidden>
  <div class="vh vh-r"><h1 id="h_people"><i>Your people.</i><b id="ppl_b">&nbsp;</b></h1>
    <a class="btn dl" href="/admin/leads/export.csv" aria-label="Download list"><svg class="i"><use href="#i-down"/></svg><span>Download list</span></a></div>
  <div class="scroll" id="f_status" role="group" aria-label="Where they are"></div>
  <div class="scroll" id="f_role" role="group" aria-label="Who they are" style="margin-top:6px"></div>
  <div class="fil"><div class="srch"><svg class="i"><use href="#i-find"/></svg><input class="in" type="search" id="f_q" placeholder="Search people" aria-label="Search people" autocomplete="off"></div>
    <select class="in" id="f_district" aria-label="District"></select></div>
  <div class="found"><span id="found" role="status"></span><span id="f_zone"></span></div>
  <ul class="ppl" id="ppl"></ul>
  <div class="more"><button type="button" class="btn" id="more" hidden>Show more</button></div>
</section>

<section class="view" id="v_places" aria-labelledby="h_places" hidden>
  <div class="vh"><h1 id="h_places"><i>Where it's growing.</i><b id="pl_b">&nbsp;</b></h1></div>
  <div class="bento">
    <div class="stack w5">
      <div class="tile mint maptile o1"><div class="th"><div><h2>Kerala</h2><p class="sub need-people">Tap a district to see its people</p></div></div><div class="map"><img src="/img/home/kerala.svg" alt="" width="300" height="528"><div id="map"></div></div></div>
      <div class="tile blush o3"><div class="th"><div><h2>Shops customers asked for</h2><p class="sub">Visit these first</p></div></div><ul class="rows" id="shops"></ul></div>
    </div>
    <div class="tile white w7 areas o2"><div class="th"><div><h2>Areas</h2><p class="sub" id="pl_s"></p></div></div><ul class="pl" id="areas"></ul><div class="more"><button type="button" class="btn" id="areas_more" hidden></button></div></div>
    <div class="tile w7 o4" id="t_dist"><div class="th"><div><h2>Districts</h2><div class="legend" style="margin-top:8px"><span><i class="k-customer"></i>Customers</span><span><i class="k-shop"></i>Shops</span><span><i class="k-rider"></i>Riders</span></div></div></div><ul class="ds" id="districts"></ul><p class="nobody" id="nobody"></p></div>
    <div class="tile sand w5 o5" id="t_typed"><div class="th"><div><h2>Places we couldn't match</h2><p class="sub">Typed by hand, without a PIN code</p></div></div><ul class="rows" id="typed"></ul></div>
  </div>
</section>

<section class="view" id="v_links" aria-labelledby="h_links" hidden>
  <div class="vh"><h1 id="h_links"><i>Posters, ads and shares.</i><b>What brings people in.</b></h1></div>
  <div class="bento">
    <div class="stack w5">
    <div class="tile mint2 maker o1" id="t_link"><img src="/img/home/pin.webp" alt="" width="240" height="385"><div class="th"><div><h2>Make a link and QR code</h2><p class="sub">Give each poster and ad its own name, so you can see which one works.</p></div></div>
      <div class="form">
        <label class="fl">Name of the poster or ad<input class="in" type="text" id="l_src" placeholder="poster-edappally-flat12" autocapitalize="off" spellcheck="false"></label>
        <div class="two"><label class="fl">Who it's for<select class="in" id="l_role"><option value="">Customers</option><option value="shop">Shop owners</option><option value="rider">Riders</option></select></label>
          <label class="fl">Language<select class="in" id="l_lang"><option value="">English</option><option value="ml">Malayalam</option></select></label></div>
        <div class="two"><label class="fl">District<select class="in" id="l_district"></select></label>
          <label class="fl"><span>Place or PIN <small>(optional)</small></span><input class="in" type="text" id="l_place" list="l_places" placeholder="682024 or Kakkanad"></label></div>
        <datalist id="l_places"></datalist>
        <button type="button" class="btn-go" id="l_make">Make link and QR<span class="go"><svg class="i"><use href="#i-go"/></svg></span></button>
      </div><div id="l_out"></div></div>
    <div class="tile sand o3" id="t_refs"><div class="th"><div><h2>Top sharers</h2><p class="sub">People who brought others with their own link</p></div></div><ul class="rows" id="refs"></ul></div>
    </div>
    <div class="tile white w7 o2 self"><div class="th"><div><h2>Where sign-ups come from</h2><p class="sub">Visits are one per person per day</p></div><button type="button" class="btn mini bad" id="v_reset">Clear visits</button></div>
      <div class="legend" style="margin:-4px 0 16px"><span><i class="k-customer"></i>Customers</span><span><i class="k-shop"></i>Shops</span><span><i class="k-rider"></i>Riders</span></div><ul class="src" id="sources"></ul><div class="more"><button type="button" class="btn" id="src_more" hidden></button></div></div>
  </div>
</section>

<section class="view" id="v_setup" aria-labelledby="h_setup" hidden>
  <div class="vh"><h1 id="h_setup"><i>Set it once.</i><b id="set_b">Then forget it.</b></h1></div>
  <p class="tile sand ro-note" id="set_ro" hidden>You can look at this page. The main admin decides who can change it.</p>
  <div class="setg" style="display:grid;gap:12px">

  <div class="stack">
  <details class="set" id="set_team" hidden><summary><span class="ic"><svg class="i"><use href="#i-key"/></svg></span><span><b>Team</b><span id="ss_team">Who can open this admin</span></span><i class="pm"></i></summary><div class="sb">
    <p>Give someone their own login. You choose which pages they see, and where they can only look or also change things. Only you can see this part.</p>
    <ul class="tm" id="team"></ul>
    <button type="button" class="btn pri" id="tm_add" style="justify-self:start"><svg class="i"><use href="#i-plus"/></svg>Add an admin</button>
  </div></details>
  <details class="set o1" id="set_groups"><summary><span class="ic"><svg class="i"><use href="#i-chat"/></svg></span><span><b>WhatsApp groups</b><span id="ss_groups"></span></span><i class="pm"></i></summary><div class="sb">
    <p>In WhatsApp open the group, choose <b>Invite via link</b> and copy the link here. Riders and shop owners get their own group, or the Everyone group if they have none. Customers get their area's group, then their district's, then Everyone. Without a link customers see "Say hi to us on WhatsApp".</p>
    <div class="form" id="s_groups"></div>
    <button type="button" class="btn" id="s_addg" style="justify-self:start"><svg class="i"><use href="#i-plus"/></svg>Add a district or PIN group</button>
    <label class="fl">Your WhatsApp number for customers<input class="in" type="tel" id="s_wa" autocomplete="off"></label>
    <div class="acts"><button type="button" class="btn pri" data-save>Save</button><span class="msg" data-savemsg role="status"></span></div>
  </div></details>
  <details class="set o3" id="set_telegram"><summary><span class="ic"><svg class="i"><use href="#i-bell"/></svg></span><span><b>Telegram alerts</b><span id="ss_tg"></span></span><i class="pm"></i></summary><div class="sb">
    <p id="tg_state"></p>
    <div class="acts"><button type="button" class="btn" id="tg_test">Send a test</button><button type="button" class="btn" id="tg_sum">Send today's summary now</button></div><span class="msg" id="tg_msg" role="status"></span>
    <details class="how" id="tg_how"><summary>How to connect</summary><ol class="steps">
      <li>In Telegram, open <b>@BotFather</b>, send <code>/newbot</code>, pick a name (e.g. FrescoKart Alerts) and copy the token it gives you.</li>
      <li>In Vercel → your project → Settings → Environment Variables, add <code>FK_TG_TOKEN</code> with that token, then redeploy.</li>
      <li>Open your new bot in Telegram and press <b>Start</b> (or send "hi").</li>
      <li>Come back here and press <b>Find my chat</b>.</li></ol>
      <button type="button" class="btn pri" id="tg_find" style="margin-top:14px">Find my chat</button></details>
    <p class="sub">The evening summary is sent once a day, around 9 PM. On the free Vercel plan it can arrive any time within that hour.</p>
  </div></details>
  <details class="set o5" id="set_import"><summary><span class="ic"><svg class="i"><use href="#i-up"/></svg></span><span><b>Bring in a file of leads</b><span>From a Meta (Facebook or Instagram) lead form</span></span><i class="pm"></i></summary><div class="sb">
    <ol class="steps"><li>In Meta Business Suite open <b>All tools → Instant Forms</b> (or Ads Manager → your lead ad → Leads) and download the leads as CSV.</li>
      <li>Choose who the form was for, then pick the file. People already on the list are skipped. A PIN code, a place or a district in the form's answers is matched to Kerala places.</li></ol>
    <div class="form cols2"><label class="fl">The form was for<select class="in" id="i_role"><option value="customer">Customers</option><option value="shop">Shop owners</option><option value="rider">Riders</option></select></label>
      <label class="fl">Source name if the file has no ad name<input class="in" type="text" id="i_src" value="meta-form"></label></div>
    <label class="fl">CSV file<input class="in" type="file" id="i_file" accept=".csv,text/csv,text/plain"></label>
    <div id="i_preview"></div>
  </div></details>
  </div><div class="stack">
  <details class="set o2" id="set_targets"><summary><span class="ic"><svg class="i"><use href="#i-goal"/></svg></span><span><b>Targets</b><span id="ss_targets"></span></span><i class="pm"></i></summary><div class="sb">
    <p>An area is ready when its homes, shops and riders have all reached these numbers.</p>
    <div class="form cols3"><label class="fl">Homes in each area<input class="in" type="number" id="s_default" min="5" inputmode="numeric"></label>
      <label class="fl">Shops in each area<input class="in" type="number" id="s_shop" min="1" inputmode="numeric"></label>
      <label class="fl">Riders in each area<input class="in" type="number" id="s_rider" min="1" inputmode="numeric"></label></div>
    <div><p class="lab">Places with their own number of homes</p><div class="form" id="s_targets"></div></div>
    <button type="button" class="btn" id="s_addt" style="justify-self:start"><svg class="i"><use href="#i-plus"/></svg>Add a place</button>
    <div class="acts"><button type="button" class="btn pri" data-save>Save</button><span class="msg" data-savemsg role="status"></span></div>
  </div></details>
  <details class="set o4" id="set_sheet"><summary><span class="ic"><svg class="i"><use href="#i-sheet"/></svg></span><span><b>Google Sheet of Meta leads</b><span id="ss_sheet"></span></span><i class="pm"></i></summary><div class="sb">
    <div id="sh_state"></div>
    <details class="how" id="sh_how"><summary>How to connect the sheet</summary><ol class="steps">
      <li>Press <b>Make a key</b>. The script below fills in with it.</li>
      <li>Open the Google Sheet your lead form writes to (e.g. <b>FrescoKart Kollam leads</b>) → <b>Extensions → Apps Script</b>.</li>
      <li>Delete what is in the editor, paste the script (<b>Copy script</b>) and press <b>Save</b> (the disk icon).</li>
      <li>In the bar above the code choose <b>setup</b>, then press <b>Run</b>. The first time Google asks for permission: pick your account → <b>Advanced</b> → <b>Go to … (unsafe)</b> → <b>Allow</b>. It says "unsafe" only because it is your own script, not one Google has reviewed.</li>
      <li>Done. New leads show up here within about a minute, with a Telegram alert.</li></ol></details>
    <div class="acts"><button type="button" class="btn pri" id="sh_copy" hidden><svg class="i"><use href="#i-copy"/></svg>Copy script</button><button type="button" class="btn" id="sh_key">Make a key</button></div><span class="msg" id="sh_msg" role="status"></span>
    <textarea class="in code-b" id="sh_code" readonly spellcheck="false" hidden aria-label="Script for the sheet"></textarea>
<textarea id="sh_tpl" hidden>// FrescoKart: sends new Meta leads, and lead_status changes, from this sheet to your FrescoKart admin page.
// It also writes the statuses you set on the admin page back into lead_status, in Meta's stage names
// (In group = QUALIFIED, Pre-booked = CONVERTED), every 30 minutes between 7 am and 11 pm.
// Run "setup" once (choose it in the bar above and press Run). After that it runs every minute by itself.
// If you make a new key on the admin page, paste the new script here and run setup again.
const FK_URL = "{{URL}}";
const FK_KEY = "{{KEY}}";
const FK_VERSION = 2;
const FK_PULL_MINUTES = 30;
const FK_FIELDS = /^(id|created_time|ad_name|campaign_name|form_name|platform|full_name|phone_number|post_code|district|place|city|lead_status)$/;

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  PropertiesService.getScriptProperties().deleteAllProperties();
  ScriptApp.newTrigger("syncLeads").timeBased().everyMinutes(1).create();
  syncLeads();
}

function fkPost(body) {
  body.key = FK_KEY;
  body.v = FK_VERSION;
  return UrlFetchApp.fetch(FK_URL, {
    method: "post", contentType: "application/json", headers: { "X-FK": "1" }, muteHttpExceptions: true,
    payload: JSON.stringify(body)
  });
}

function syncLeads() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    const values = sheet.getDataRange().getValues();
    const head = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
    const props = PropertiesService.getScriptProperties();
    const done = props.getProperties();
    const pending = [];
    values.slice(1).forEach(function (r) {
      const row = {};
      head.forEach(function (h, i) {
        if (FK_FIELDS.test(h)) row[h] = r[i] instanceof Date ? r[i].toISOString() : String(r[i]).trim();
      });
      const id = row.id || row.phone_number;
      const mark = row.lead_status || "-";
      if (id &amp;&amp; done["r:" + id] !== mark) pending.push({ id: id, mark: mark, row: row });
    });
    while (pending.length) {
      const batch = pending.splice(0, 40);
      const res = fkPost({ rows: batch.map(function (p) { return p.row; }) });
      if (res.getResponseCode() !== 200) {
        console.log("FrescoKart answered " + res.getResponseCode() + ": " + res.getContentText());
        return;
      }
      const marks = {};
      batch.forEach(function (p) { marks["r:" + p.id] = p.mark; });
      props.setProperties(marks);
    }
    // statuses set on the admin page, into lead_status here. Only in the day and every 30 minutes,
    // so the site's database can sleep in between (free database plans count the hours it is awake).
    const hour = Number(Utilities.formatDate(new Date(), "Asia/Kolkata", "H"));
    const pCol = head.indexOf("phone_number"), sCol = head.indexOf("lead_status");
    if (hour >= 7 &amp;&amp; hour !== 23 &amp;&amp; pCol !== -1 &amp;&amp; sCol !== -1 &amp;&amp; Date.now() - Number(done.lastPull || 0) >= FK_PULL_MINUTES * 60000) {
      props.setProperty("lastPull", String(Date.now()));
      const res = fkPost({ rows: [], pull: true });
      if (res.getResponseCode() !== 200) {
        console.log("FrescoKart answered " + res.getResponseCode() + ": " + res.getContentText());
        return;
      }
      const updates = JSON.parse(res.getContentText()).updates || {};
      values.slice(1).forEach(function (r, i) {
        const want = updates[String(r[pCol]).replace(/\D/g, "").slice(-10)];
        if (want &amp;&amp; String(r[sCol]).trim() !== want) sheet.getRange(i + 2, sCol + 1).setValue(want);
      });
    }
  } finally {
    lock.releaseLock();
  }
}
</textarea>
    <details class="how"><summary>How statuses move between here and the sheet</summary><p>Set them here (the WhatsApp welcome button sets Welcomed by itself) and the script writes them into the sheet's <code>lead_status</code>, which Meta reads, using Meta's own stage names: In group → QUALIFIED, Pre-booked → CONVERTED. (Meta has no "contacted" stage, so a welcome is not written back.) It does that every 30 minutes between 7 am and 11 pm, so the database can sleep in between. A change typed in the sheet comes here within a minute: QUALIFIED → In group, CONVERTED → Pre-booked, LOST or NOT QUALIFIED → Not interested, JUNK → Spam. Both only move people forward; a sheet saying LOST or JUNK is never overwritten.</p>
      <p style="margin-top:10px">Forms with "rider" or "delivery" in their name add riders, "shop owner" adds shop owners, any other form adds customers.</p></details>
  </div></details>
  <details class="set o6" id="set_more"><summary><span class="ic"><svg class="i"><use href="#i-link"/></svg></span><span><b>Other pages</b><span>Your website, the joining page and orders</span></span><i class="pm"></i></summary><div class="sb">
    <div class="acts"><a class="btn" href="/" target="_blank" rel="noopener">Website</a><a class="btn" href="/join/" target="_blank" rel="noopener">Joining page</a><a class="btn" href="/admin/market" data-page="shops">Shops and riders</a><a class="btn" href="/admin" data-page="orders">Old kit orders</a><a class="btn dl" href="/admin/leads/export.csv"><svg class="i"><use href="#i-down"/></svg>Download list</a></div>
  </div></details>
  </div>
  </div>
  <p class="foot">Times are in India time. Phone numbers are private: only the main admin and the people they add under Team can sign in here. When someone asks to be removed, open them and press "Remove this person"; if they came from a lead form, delete their row in the Google Sheet and in Meta too. Places come from the Department of Posts PIN directory, so some names use postal spellings (Edapally, Calicut).</p>
</section>
<nav class="others" id="others" aria-label="Your other pages" hidden><a class="btn" href="/admin/market" data-page="shops">Shops and riders</a><a class="btn" href="/admin" data-page="orders">Old kit orders</a></nav>
</main>

<dialog class="sheet" id="person" aria-labelledby="pd_name"><div class="sh-in" id="pd"></div></dialog>

<dialog class="box" id="add" aria-labelledby="add_h"><div class="th"><div><h2 id="add_h">Add someone</h2><p class="sub">From a WhatsApp chat, a call or a shop visit. Only add people who agreed to be contacted.</p></div><button type="button" class="x" data-close aria-label="Close"><svg class="i"><use href="#i-x"/></svg></button></div>
  <form class="form" id="a_form" novalidate>
    <div class="seg" role="group" aria-label="Who they are" id="a_role" style="justify-self:start"><button type="button" data-v="rider" aria-pressed="true">Rider</button><button type="button" data-v="customer" aria-pressed="false">Customer</button><button type="button" data-v="shop" aria-pressed="false">Shop owner</button></div>
    <div class="form cols2"><label class="fl">Name<input class="in" type="text" id="a_name" autocomplete="off"></label><label class="fl">Mobile<input class="in" type="tel" id="a_phone" placeholder="98765 43210" autocomplete="off"></label></div>
    <div class="two"><label class="fl">PIN code<input class="in" type="tel" id="a_pin" placeholder="682024" inputmode="numeric" maxlength="6" autocomplete="off"></label><label class="fl">Place<input class="in" type="text" id="a_place" placeholder="Kakkanad" autocomplete="off"></label></div>
    <div class="two"><label class="fl"><span>District <small>(if no PIN)</small></span><select class="in" id="a_district"></select></label><label class="fl">Came from<input class="in" type="text" id="a_src" value="whatsapp" autocomplete="off"></label></div>
    <label class="fl">Note<input class="in" type="text" id="a_note" placeholder="Sea Pearl Fish Mart, owner Thomas" autocomplete="off"></label>
    <span class="msg" id="a_msg" role="status"></span>
    <button type="submit" class="btn-go" id="a_go">Add to the list<span class="go"><svg class="i"><use href="#i-go"/></svg></span></button>
  </form></dialog>

<dialog class="box" id="tm_box" aria-labelledby="tm_h"><div class="th"><div><h2 id="tm_h"></h2><p class="sub" id="tm_s"></p></div><button type="button" class="x" data-close aria-label="Close"><svg class="i"><use href="#i-x"/></svg></button></div>
  <form class="form" id="tm_form" novalidate>
    <div class="form cols2"><label class="fl">Name<input class="in" type="text" id="tm_name" maxlength="40" autocomplete="off"></label>
      <label class="fl"><span>User name <small>(to sign in)</small></span><input class="in" type="text" id="tm_user" maxlength="20" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off"></label></div>
    <div><p class="lab">What they can open</p><div class="acc" id="tm_pages"></div></div>
    <span class="msg" id="tm_msg" role="status"></span>
    <button type="submit" class="btn-go" id="tm_go"><span id="tm_gt"></span><span class="go"><svg class="i"><use href="#i-go"/></svg></span></button>
    <div class="acts" id="tm_more"><button type="button" class="btn" id="tm_pw">Make a new password</button><button type="button" class="btn" id="tm_on"></button><button type="button" class="btn bad" id="tm_del">Remove</button></div>
  </form>
  <div class="form" id="tm_done" hidden><pre class="login" id="tm_login"></pre>
    <button type="button" class="btn-go" id="tm_copy">Copy the login details<span class="go"><svg class="i"><use href="#i-copy"/></svg></span></button>
    <p class="sub">Send this only to them. The password is not shown again after you close this. If it gets lost, make a new one.</p></div></dialog>

<dialog class="box" id="ask" aria-labelledby="ask_h"><h2 id="ask_h"></h2><p id="ask_p"></p><div class="acts"><button type="button" class="btn" id="ask_no">Keep it</button><button type="button" class="btn badfill" id="ask_yes"></button></div></dialog>
<div class="toasts" id="toasts" role="status" aria-live="polite"></div>
"""

SCRIPT = r"""
(function(){
"use strict";
var STATUSES=/*STATUSES*/,DISTRICTS=/*DISTRICTS*/,ME=/*ME*/,PAGES=/*PAGES*/;
function see(p){return!!ME.can[p]}
function can(p){return ME.can[p]==="edit"}
var SL={new:"New",welcomed:"Welcomed",in_group:"In group",prebooked:"Pre-booked",not_interested:"Not interested",spam:"Spam"};
var RL={customer:["Customer","Customers","customer","customers"],shop:["Shop owner","Shops","shop","shops"],rider:["Rider","Riders","rider","riders"]},ROLES=["customer","shop","rider"];
var VL={few:"a few times a week",none:"no vehicle",veg:"vegetables",sometimes:"now and then"};
var PIN={thiruvananthapuram:[80.5,93.4,"l",4],kollam:[68,85.4,"l",0],pathanamthitta:[74.8,77.3,"r",11],alappuzha:[58.6,72.1,"l",0],kottayam:[65,70.2,"r",4],idukki:[81.6,64.5,"r",-8],ernakulam:[57.1,61.7,"l",0],thrissur:[53,49.7,"l",0],palakkad:[69.5,44.3,"r",0],malappuram:[48.1,38.7,"l",3],kozhikode:[37.6,33.9,"l",-10],wayanad:[48.1,26.3,"r",4],kannur:[22.6,20.6,"r",-9],kasaragod:[8.3,7,"r",0]};
var VIEWS=["today","people","places","links","setup"].filter(see),VN={today:"Today",people:"People",places:"Places",links:"Links",setup:"Setup"};
var DN={};DISTRICTS.forEach(function(d){DN[d[0]]=d[1]});
var S={d:null,view:"",filter:{role:"",district:"",zone:"",zoneName:"",status:"",q:""},limit:60,by:{},html:{},allAreas:false,table:false,settingsShown:false,places:null,placesP:null,seq:0,cur:null};
var $=function(id){return document.getElementById(id)},each=function(l,f){Array.prototype.forEach.call(l,f)};

// ---------- small helpers ----------
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function icon(n){return'<svg class="i" aria-hidden="true"><use href="#i-'+n+'"/></svg>'}
function n1(n,one,many){return n+" "+(n===1?one:many)}
function up(s){return s?s.charAt(0).toUpperCase()+s.slice(1):""}
function sum(x){return x.customer+x.shop+x.rider}
function api(body){return fetch(location.origin+"/admin/leads/api",{method:"POST",headers:{"Content-Type":"application/json","X-FK-Admin":"1"},body:JSON.stringify(body)}).then(function(r){
  if(r.status===401){S.out=true;return{ok:false,signedOut:true,message:"You are signed out. Reload the page and sign in again."}}return r.json()})}
function save(body,what){return api(body).then(function(j){if(!j.ok)toast(j.message||what||"Could not save. Try again.",{bad:true});return j},function(){toast("No connection. "+(what||"Could not save. Try again."),{bad:true});return{ok:false}})}
function ist(iso){return new Date(iso).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}
function ago(iso){var s=(Date.now()-new Date(iso))/1000;if(s<60)return"just now";if(s<3600)return Math.floor(s/60)+" min ago";if(s<86400)return Math.floor(s/3600)+" h ago";return Math.floor(s/86400)+" d ago"}
function waited(iso){var h=(Date.now()-new Date(iso))/3600000;return h<1?"less than an hour":h<24?n1(Math.floor(h),"hour","hours"):n1(Math.floor(h/24),"day","days")}
function fon(p){var m=/^\+91(\d{5})(\d{5})$/.exec(p||"");return m?"+91 "+m[1]+" "+m[2]:p||""}
function dayName(day,opt){return new Date(day+"T12:00:00+05:30").toLocaleDateString("en-IN",Object.assign({timeZone:"Asia/Kolkata",day:"numeric",month:"short"},opt||{}))}
function isLocal(){return/^http:\/\/(localhost|127\.)/.test(location.origin)}
function msg(el,text,ok){if(typeof el==="string")el=$(el);el.textContent=text;el.className="msg "+(ok?"ok":"no");if(ok)setTimeout(function(){if(el.textContent===text)el.textContent=""},5000)}
function districtOptions(first){return'<option value="">'+esc(first)+"</option>"+DISTRICTS.map(function(d){return'<option value="'+d[0]+'">'+esc(d[1])+"</option>"}).join("")}
function norm(x){return String(x||"").toLowerCase().replace(/[^a-z]/g,"").replace(/(.)\1+/g,"$1")}
function loadPlaces(){if(!S.placesP)S.placesP=fetch(location.origin+"/join/data/places.json").then(function(r){return r.json()}).then(function(P){
  var zones=P.zones.map(function(z){return{name:z[0],pin:z[1],d:P.districts[z[2]][0],slug:z[3]}}),byPin={};zones.forEach(function(z){byPin[z.pin]=z});
  S.places={zones:zones,byPin:byPin,places:P.places.map(function(p){return{name:p[0],pin:zones[p[1]].pin,d:P.districts[p[2]][0]}})};return S.places});
  S.placesP.catch(function(){S.placesP=null;toast("Could not load the places list. Try again.",{bad:true})});return S.placesP}

// Writes a part of the page only when it really changed, so the 20-second refresh never closes a menu, loses your place or replays a motion.
function put(id,html,force){
  var el=$(id),a=document.activeElement,mine=a&&a!==el&&el.contains(a),sel="";
  if(!force&&S.html[id]===html){times(el);return false}
  if(mine&&!force&&/^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName))return false;
  if(mine)["data-status","data-open","data-wa","data-zone","data-district","data-v","data-find"].some(function(k){if(a.hasAttribute(k)){sel="["+k+'="'+CSS.escape(a.getAttribute(k))+'"]';return true}});
  S.html[id]=html;el.innerHTML=html;times(el);
  if(!see("people"))each(el.querySelectorAll("button[data-zone],button[data-district],button[data-find]"),function(b){b.disabled=true});  // they lead to People
  if(sel){var b=el.querySelector(sel);if(b)b.focus({preventScroll:true})}
  return true;
}
function times(root){each((root||document).querySelectorAll("[data-ago]"),function(t){var x=ago(t.getAttribute("data-ago"));if(t.textContent!==x)t.textContent=x})}
function agoTag(iso){return'<span data-ago="'+esc(iso)+'"></span>'}

function toast(text,o){
  o=o||{};var open=document.querySelectorAll("dialog[open]"),host=open.length?open[open.length-1]:document.body,box=$("toasts");
  if(box.parentNode!==host)host.appendChild(box);
  var t=document.createElement("div");t.className="toast"+(o.bad?" no":"");t.innerHTML="<span>"+esc(text)+"</span>";
  if(o.undo){var b=document.createElement("button");b.type="button";b.textContent="Undo";b.onclick=function(){t.remove();o.undo()};t.appendChild(b)}
  while(box.children.length>1)box.firstChild.remove();
  box.appendChild(t);setTimeout(function(){t.remove()},o.undo?8000:o.bad?7000:3500);
}
function copy(text,done){
  function old(){var t=document.createElement("textarea"),h=document.querySelector("dialog[open]")||document.body;t.value=text;t.style.cssText="position:fixed;left:-99px;opacity:0";h.appendChild(t);t.select();var ok=document.execCommand("copy");t.remove();if(ok)done();else toast("Could not copy. Select the text and copy it yourself.",{bad:true})}
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(done,old);else old();
}
function ask(title,text,yes,no){return new Promise(function(res){
  var d=$("ask");$("ask_h").textContent=title;$("ask_p").textContent=text;$("ask_yes").textContent=yes;$("ask_no").textContent=no||"Keep it";d.returnValue="";
  $("ask_yes").onclick=function(){d.close("yes")};$("ask_no").onclick=function(){d.close("")};
  d.onclose=function(){home();res(d.returnValue==="yes")};d.showModal();$("ask_no").focus();
})}
function home(){var b=$("toasts"),open=document.querySelectorAll("dialog[open]"),h=open.length?open[open.length-1]:document.body;if(b.parentNode!==h)h.appendChild(b);document.body.classList.toggle("lock",open.length>0)}
function show(d){d.showModal();document.body.classList.add("lock")}

// ---------- the five pages ----------
function go(view){if(location.hash==="#"+view)route();else location.hash=view}
function route(){
  var v=location.hash.slice(1);if(VIEWS.indexOf(v)<0)v=VIEWS[0];
  var same=S.view===v;S.view=v;
  if(!same){VIEWS.forEach(function(x){$("v_"+x).hidden=x!==v});
    each($("tabs").querySelectorAll("a"),function(a){if(a.getAttribute("href")==="#"+v)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")});dot();title();if(S.d)render()}
  window.scrollTo(0,0);
}
function dot(){var a=$("tabs").querySelector("[aria-current]");if(!a)return;$("tab_dot").style.width=a.offsetWidth+"px";$("tab_dot").style.transform="translateX("+a.offsetLeft+"px)"}
function title(){var n=S.d&&see("people")?S.d.todo.n:0;document.title=(n?"("+n+") ":"")+(VN[S.view]||"Today")+" · FrescoKart admin"}
function openPeople(f){if(!see("people"))return;S.filter=Object.assign({role:"",district:"",zone:"",zoneName:"",status:"",q:""},f);S.limit=60;$("f_q").value=S.filter.q;$("f_district").value=S.filter.district;S.html.ppl=null;if(S.d)$("ppl").innerHTML="";go("people");load()}

function setLive(ok,text){$("live").classList.toggle("off",!ok);$("liveText").textContent=text}
function load(){
  if(S.out||document.hidden&&S.d)return Promise.resolve();  // signed out: asking again would only bring the password box back
  var F=S.filter,f={role:F.role,district:F.district,zone:F.zone,status:F.status,q:F.q,limit:S.limit},seq=++S.seq;
  return api({action:"dash",filter:f}).then(function(d){
    if(seq!==S.seq)return;
    if(d.error==="not_allowed"){location.reload();return}  // every tab here was just hidden: the server knows where to send them
    if(!d.ok){setLive(false,d.signedOut?"Signed out":"Error");toast(d.message||d.error||"Something went wrong.",{bad:true});return}
    if(JSON.stringify(d.me)!==JSON.stringify(ME)){location.reload();return}  // the main admin just changed what they can open
    S.d=d;d.todo.leads.concat(d.leads).forEach(function(l){S.by[l.id]=l});render();setLive(true,"Live");$("live").title="Updated "+new Date().toLocaleTimeString("en-IN",{hour:"numeric",minute:"2-digit",second:"2-digit"})+". Refreshes by itself every 20 seconds.";
  }).catch(function(){if(seq===S.seq)setLive(false,"Offline")});
}
function render(){
  var d=S.d,n=d.todo.n;
  if($("badge")){$("badge").hidden=!n;$("badge").textContent=n>99?"99+":n}dot();title();
  if(!S.settingsShown){if(see("setup"))renderSettings();$("f_district").innerHTML=districtOptions("All districts");$("l_district").innerHTML=districtOptions("All Kerala");$("a_district").innerHTML=districtOptions("Choose");S.settingsShown=true}
  ({today:renderToday,people:renderPeople,places:renderPlaces,links:renderLinks,setup:renderSetup})[S.view]();
}

// ---------- people, as rows ----------
function initials(name){var w=(name||"").trim().split(/\s+/).filter(Boolean);if(!w.length)return"";var a=Array.from(w[0])[0],b=w.length>1?Array.from(w[w.length-1])[0]:"";return(/[a-z]/i.test(a)?a+(/[a-z]/i.test(b)?b:""):a).toUpperCase()}
function avatar(l){return'<span class="av '+l.role+'" aria-hidden="true">'+(esc(initials(l.name))||icon("people"))+"</span>"}
function whereShort(l){var p=l.place||l.zone_name||"";return p+(l.district_name&&l.district_name!==p?(p?", ":"")+l.district_name:"")}
function nice(v){return VL[v]||v}
function answers(l){
  var x=l.extra||{},p=[],add=function(k,v){if(v&&v.length)p.push([k,Array.isArray(v)?v.map(nice).join(", "):nice(v)])};
  if(l.role==="customer"){add("Buys",x.buys);add("How often",x.often);if(x.shops&&x.shops.length)add("Shops",x.shops.map(function(s){return s.name+" ("+nice(s.kind)+")"}));add("Order in week 1",l.first_week);add("Flat or street",l.flat)}
  else if(l.role==="shop"){add("Shop",x.shop_name);add("Sells",x.sells);add("Delivers now",x.delivers);add("Visit",x.visit)}
  else{add("Vehicle",x.vehicle);add("Licence",x.licence);add("Times",x.times)}
  return p;
}
function brief(l){
  var a=answers(l),x=l.extra||{},t="";
  if(l.role==="rider")t=[x.vehicle?up(nice(x.vehicle)):"",x.licence?(x.licence==="yes"?"has a licence":"no licence"):"",(x.times||[]).join(", ")].filter(Boolean).join(" · ");
  else if(l.role==="shop")t=[x.shop_name,(x.sells||[]).map(nice).join(", ")].filter(Boolean).join(" · ");
  else t=[l.first_week?"Week 1: "+l.first_week:"",x.buys&&x.buys.length?"buys "+x.buys.join(", "):""].filter(Boolean).join(" · ");
  if(!t&&a.length)t=a[0][0]+": "+a[0][1];
  return(l.note?"<b>"+esc(l.note)+"</b>"+(t?" · ":""):"")+esc(t);
}
function waLink(l,text){return"https://wa.me/"+l.phone.replace(/\D/g,"")+(text?"?text="+encodeURIComponent(text):"")}
function row(l,full){
  var hello=l.status==="new"&&can("people");
  return'<li class="p" data-id="'+l.id+'"><button type="button" class="p-main" data-open="'+l.id+'">'+avatar(l)+'<span class="who"><b><em>'+esc(l.name||"No name")+"</em>"+(full?"":'<span class="when">'+agoTag(l.created_at)+"</span>")+'</b><span><span class="ro '+l.role+'">'+RL[l.role][0]+"</span> · "+esc((full?whereShort(l):l.place||l.district_name)||"No place given")+"</span></span>"+
    (full?'<span class="p-more">'+brief(l)+'</span><span class="when">'+agoTag(l.created_at)+"<small>"+esc(l.src)+"</small></span>":"")+"</button>"+
    (full&&!can("people")?'<span class="st ro-st '+l.status+'">'+SL[l.status]+"</span>":full?'<label class="st '+l.status+'"><span class="sr">Status of '+esc(l.name||fon(l.phone))+'</span><select data-status="'+l.id+'">'+STATUSES.map(function(x){return'<option value="'+x+'"'+(x===l.status?" selected":"")+">"+SL[x]+"</option>"}).join("")+"</select></label>":"")+
    (hello?'<a class="wa" target="_blank" rel="noopener" href="'+esc(waLink(l,welcome(l)))+'" data-wa="'+l.id+'">'+icon("chat")+"Say hello</a>":'<a class="btn" target="_blank" rel="noopener" href="'+esc(waLink(l))+'">'+icon("chat")+"Chat</a>")+"</li>";
}
function empty(b,t){return'<li class="empty"><b>'+b+"</b>"+t+"</li>"}

function areaOf(l){return l.zone_name||l.place||"your area"}
function joinLink(l){var p=["ref="+l.code];if(l.role!=="customer")p.push("role="+l.role);if(l.lang==="ml")p.push("lang=ml");return location.origin+"/join/"+(l.pin||"")+"?"+p.join("&")}
// the WhatsApp welcome: their area's group link and, for customers, the "which shops?" question. Kept short, as the owner
// sends it. Lead-form people (sheet or CSV import) never chose a language: they get Malayalam, which is what the owner sends.
function helloMl(l){return l.origin==="sheet"||l.origin==="import"||l.lang==="ml"}
function welcome(l){
  return welcomeIn(l,helloMl(l));
}
function welcomeIn(l,ml){
  var area=areaOf(l),first=(l.name||"").trim().split(/\s+/)[0],link=joinLink(l),g=l.group||"";
  var hi=ml?("നമസ്കാരം"+(first?" "+first:"")+"!"):("Hi"+(first?" "+first:"")+"!");
  var stop=ml?"\n\nവേണ്ടെങ്കിൽ STOP എന്ന് അയക്കൂ.":"\n\nReply STOP if you'd rather not hear from us.";
  if(l.role==="shop")return(ml?hi+" FrescoKart-ൽ കട രജിസ്റ്റർ ചെയ്തതിന് നന്ദി. കടയിൽ വന്ന് 10 മിനിറ്റിൽ എല്ലാം വിശദീകരിക്കാം. ഈ ആഴ്ച ഏത് സമയമാണ് സൗകര്യം?"
    :hi+" Thanks for registering your shop with FrescoKart for "+area+". We'd like to visit and explain how it works. It takes about 10 minutes. What time suits you this week?")+
    (g?(ml?"\n\nകടയുടമകളുടെ വാട്സ്ആപ്പ് ഗ്രൂപ്പ്: ":"\n\nShop owners' WhatsApp group: ")+g:"");
  if(l.role==="rider")return(ml?hi+" FrescoKart ഡെലിവറി റൈഡറായി രജിസ്റ്റർ ചെയ്തതിന് നന്ദി. തുടങ്ങും മുൻപ് ഷിഫ്റ്റും പേയ്‌മെന്റും വിശദീകരിക്കാൻ ഞങ്ങൾ വിളിക്കാം. ടൂവീലറും ലൈസൻസും ഉണ്ടോ?"
    :hi+" Thanks for registering as a FrescoKart delivery rider for "+area+". Before we start, we'll call you to explain shifts and pay. Do you have a two-wheeler and a licence?")+
    (g?(ml?"\n\nറൈഡർമാരുടെ വാട്സ്ആപ്പ് ഗ്രൂപ്പ്: ":"\n\nRiders' WhatsApp group: ")+g:"");
  return ml?hi+" FrescoKart "+area+" ലിസ്റ്റിൽ ചേർന്നതിന് നന്ദി 🙌"+
      (g?"\n\n"+area+" വിവരങ്ങൾക്ക് വാട്സ്ആപ്പിൽ ചേരൂ: "+g:"")+
      "\n\nമീൻ, ഇറച്ചി, പച്ചക്കറി സാധാരണ അടുത്തുള്ള ഏതൊക്കെ കടകളിൽ നിന്നാണ് വാങ്ങാറ്? അവരെ ആദ്യം കൊണ്ടുവരാൻ ഞങ്ങൾ ശ്രമിക്കാം."+
      "\n\nവേഗം എത്താൻ ഈ ലിങ്ക് അയൽക്കാർക്ക് അയക്കൂ: "+link+stop
    :hi+" Thanks for joining FrescoKart's list for "+area+" 🙌"+
      (g?"\n\n"+area+" updates on WhatsApp: "+g:"")+
      "\n\nWhich nearby shops do you usually buy fish, meat and vegetables from? We'll try to bring them on first."+
      "\n\nShare this link with neighbours to get there faster: "+link+stop;
}
function weekAsk(l,ml){
  var area=areaOf(l),first=(l.name||"").trim().split(/\s+/)[0];
  var link=location.origin+"/join/?id="+l.id+"&t="+l.t+"&prebook=1"+(ml?"&lang=ml":"");
  return ml?("നമസ്കാരം"+(first?" "+first:"")+"! FrescoKart "+area+" ഏരിയയിൽ തുടങ്ങാൻ ഒരുങ്ങുന്നു. ആദ്യ ആഴ്ചയിൽ തന്നെ ഓർഡർ ചെയ്യുമോ? ഇവിടെ അറിയിക്കൂ (5 സെക്കൻഡ്): "+link)
    :("Hi"+(first?" "+first:"")+"! FrescoKart is getting ready in "+area+". Would you order in our first week? Tell us here, it takes 5 seconds: "+link);
}

// ---------- today ----------
function renderToday(){
  var d=S.d,k=d.kpis,t=d.todo,h=+new Date().toLocaleString("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",hour12:false}),all=sum(k.roles);
  $("hero_i").textContent=h<12&&h>3?"Good morning.":h<17&&h>3?"Good afternoon.":"Good evening.";
  $("hero_b").textContent=t.n?n1(t.n,"person","people")+" to welcome.":all?"Everyone has had a hello.":"Ready for your first sign-up.";
  $("hero_p").textContent=t.n?ROLES.filter(function(r){return t.roles[r]}).map(function(r){return n1(t.roles[r],RL[r][2],RL[r][3])}).join(", ").replace(/, ([^,]*)$/," and $1")+". The longest wait is "+waited(t.oldest)+".":all?"New people show up here by themselves.":"Share the joining page or put up a poster.";
  $("hero_go").hidden=!t.n||!see("people");$("hero_t").textContent=can("people")?"Say hello":"See who";
  put("queue",t.leads.length?t.leads.map(function(l){return row(l)}).join(""):empty("Nobody is waiting","You will see new people here within 20 seconds."));
  $("t_queue").querySelector("[data-queue]").hidden=!t.n;
  $("n_today").innerHTML='<span class="l">New today</span><b>'+k.today+'</b><span class="m">'+(k.today?ROLES.filter(function(r){return k.today_roles[r]}).map(function(r){return n1(k.today_roles[r],RL[r][2],RL[r][3])}).join("<br>"):"Nobody yet today")+"</span>";
  [["rider","rider","a-rider"],["customer","house",""],["shop","shop-veg",""]].forEach(function(x){var r=x[0];
    put("n_"+r,'<span class="l">'+RL[r][1]+"</span><b>"+k.roles[r]+'</b><span class="m">'+(k.today_roles[r]?"+"+k.today_roles[r]+" today":"")+'</span><img class="'+x[2]+'" src="/img/home/'+x[1]+'.webp" alt="">')});
  renderChart();renderNext();
  var g=(k.status.in_group||0)+(k.status.prebooked||0),w=(k.status.welcomed||0)+g;
  put("journey",'<ul class="jn">'+[["Signed up",all],["Said hello",w],["In a WhatsApp group",g],["Pre-booked",k.status.prebooked||0]].map(function(x,i){
    return"<li><span>"+x[0]+(i&&all?"<em>"+Math.round(x[1]/all*100)+"%</em>":"")+"</span><span>"+x[1]+'</span><span class="bar">'+(x[1]?'<i style="width:'+(x[1]/Math.max(all,1)*100)+'%"></i>':"")+"</span></li>"}).join("")+
    '</ul><div class="wk"><span><b>'+(k.first_week.yes||0)+"</b>will order in week 1</span><span><b>"+(k.first_week.maybe||0)+"</b>said maybe</span></div>");
  var near=d.zones.slice().sort(function(a,b){return score(b)-score(a)}).slice(0,2);
  put("near",near.length?near.map(area).join(""):empty("No areas yet","Areas appear once people join with a PIN code."));
}
function renderChart(){
  var D=S.d.days,max=1;D.forEach(function(x){max=Math.max(max,sum(x))});
  if(S.table){put("chart",'<table class="tb"><thead><tr><th>Day</th><th class="n">Customers</th><th class="n">Shops</th><th class="n">Riders</th><th class="n">All</th></tr></thead><tbody>'+D.slice().reverse().map(function(x){return"<tr><td>"+esc(dayName(x.day))+'</td><td class="n">'+x.customer+'</td><td class="n">'+x.shop+'</td><td class="n">'+x.rider+'</td><td class="n"><b>'+sum(x)+"</b></td></tr>"}).join("")+"</tbody></table>");return}
  var step=[1,2,5,10,20,50,100,200,500,1000,2000].filter(function(s){return max/s<=3.2})[0]||5000,top=Math.ceil(max/step)*step,lines="",best=D.reduce(function(m,x,i){return sum(x)>=sum(D[m])?i:m},0);
  if(top===max)top+=step*.35;
  for(var y=0;y<=top;y+=step)lines+='<span class="grid-l" style="bottom:'+(y/top*100)+'%"><span>'+y+"</span></span>";
  var fresh=!S.html.chart||S.html.chart.indexOf("<table")===0;
  if(put("chart",'<div class="chart'+(fresh?" anim":"")+'" role="img" aria-label="Sign-ups each day for 15 days. The Numbers button shows them as a table.">'+lines+'<div class="cols">'+D.map(function(x,i){var n=sum(x);
      return'<div class="col" data-i="'+i+'" style="--n:'+i+'">'+(n&&(i===best||i===D.length-1)?'<span class="cap">'+n+"</span>":"")+'<span class="bars" style="height:'+(n/top*100)+'%">'+ROLES.map(function(r){return x[r]?'<i class="k-'+r+'" style="flex:'+x[r]+'"></i>':""}).join("")+"</span></div>"}).join("")+
      '</div><div class="tip" id="tip"></div></div><div class="xl" aria-hidden="true">'+D.map(function(x){return"<span>"+ +x.day.slice(8)+"</span>"}).join("")+'</div><div class="legend">'+ROLES.map(function(r){return'<span><i class="k-'+r+'"></i>'+RL[r][1]+"</span>"}).join("")+"</div>")){
    var c=$("chart").querySelector(".cols"),pick=function(e){var col=e.target.closest(".col");if(col)tip(col)};
    c.addEventListener("pointerover",pick);c.addEventListener("pointerdown",pick);c.addEventListener("pointerleave",function(e){if(e.pointerType==="mouse")tip(null)});
  }
}
function tip(col){
  var t=$("tip");each($("chart").querySelectorAll(".col.on"),function(x){x.classList.remove("on")});if(!col){t.classList.remove("on");return}
  var x=S.d.days[+col.getAttribute("data-i")],box=col.parentNode.parentNode;col.classList.add("on");
  t.innerHTML="<b>"+esc(dayName(x.day,{weekday:"short"}))+" · "+sum(x)+"</b>"+ROLES.filter(function(r){return x[r]}).map(function(r){return'<br><i class="k-'+r+'"></i>'+n1(x[r],RL[r][2],RL[r][3])}).join("");
  var mid=col.offsetLeft+24+col.offsetWidth/2,w=t.offsetWidth,left=mid+col.offsetWidth/2+8;if(left+w>box.offsetWidth)left=mid-col.offsetWidth/2-8-w;
  t.style.transform="translateX("+Math.max(0,left)+"px)";t.classList.add("on");
}
function group(key){return(S.d.settings.groups.filter(function(g){return g.key===key})[0]||{}).link||""}
function renderNext(){
  var d=S.d,k=d.kpis,s=d.settings,out=[],sh=d.sheet||{},tg=d.telegram;
  function item(ic,b,t,attr){  // only what this person can do
    var m=/data-(set|zone|go)="(\w+)/.exec(attr);if(!(m[1]==="set"?can("setup"):see(m[1]==="zone"?"people":m[2])))return;
    out.push("<li><button type=\"button\" "+attr+'><span class="d">'+icon(ic)+"</span><span><b>"+esc(b)+"</b><span>"+esc(t)+"</span></span>"+icon("go")+"</button></li>")}
  if(!tg.token||!tg.chat)item("bell","Connect Telegram alerts","Get a message for every new sign-up.",'data-set="telegram"');
  if(sh.on&&sh.last_at&&sh.v<sh.v_now)item("sheet","Update the lead sheet's script","Yours is an older one that does not write statuses back.",'data-set="sheet"');
  else if(sh.on&&sh.last_at&&Date.now()-new Date(sh.last_at)>36*3600000)item("sheet","The lead sheet has gone quiet","Last heard "+ago(sh.last_at)+". Open it and run setup again.",'data-set="sheet"');
  if(k.roles.rider&&!group("_rider"))item("chat",group("_all")?"Give riders their own WhatsApp group":"Add your riders' WhatsApp group",group("_all")?"For now their hello has the Everyone group.":"Then every hello to a rider invites them.",'data-set="groups"');
  if(k.roles.customer&&!s.groups.filter(function(g){return g.key!=="_rider"&&g.key!=="_shop"}).length)item("chat","Add your customers' WhatsApp group","Then every hello to a customer invites them.",'data-set="groups"');
  var want=d.shops.filter(function(x){return!x.signed_up})[0],ready=d.zones.filter(isReady)[0];
  if(want)item("pin","Visit "+want.name,n1(want.asked,"customer","customers")+" asked for it"+(want.area?" in "+want.area:"")+".",'data-go="places"');
  else if(!k.roles.shop&&sum(k.roles))item("pin","Bring in your first shop","No shop has signed up yet.",'data-go="links"');
  if(ready)item("ok",ready.name+" is ready","It has the homes, shops and riders you aimed for.",'data-zone="'+esc(ready.pin)+'" data-zname="'+esc(ready.name)+'"');
  if(out.length<3)item("link","Make a QR code for a poster","See how many people each one brings.",'data-go="links"');
  out=out.slice(0,3);
  var on=[tg.token&&tg.chat?"Telegram":"",sh.last_at?"lead sheet":""].filter(Boolean);
  if(on.length)out.push('<li><div><span class="d">'+icon("ok")+"</span><span><b>"+esc(up(on.join(" and "))+(on.length>1?" are on":" is on"))+"</b><span>"+(sh.last_rows_at?"Last lead from the sheet "+agoTag(sh.last_rows_at):"New people reach your phone")+"</span></span></div></li>");
  put("todo",out.join("")||'<li><div><span class="d">'+icon("ok")+"</span><span><b>Nothing needs you now</b></span></div></li>");
}

// ---------- people ----------
function renderPeople(){
  var d=S.d,F=S.filter,t=d.tabs,all=0,rs=0,total=sum(d.kpis.roles);
  STATUSES.forEach(function(x){if(x!=="spam")all+=t.status[x]||0});ROLES.forEach(function(r){rs+=t.role[r]||0});
  $("ppl_b").textContent=total?total+" on the list.":"Nobody yet.";
  put("f_status",[["new","To welcome",t.status.new],["","All",all]].concat(STATUSES.filter(function(x){return x!=="new"}).map(function(x){return[x,SL[x],t.status[x]]})).map(function(x){return'<button type="button" class="chip" data-v="'+x[0]+'" aria-pressed="'+(F.status===x[0])+'">'+x[1]+" <em>"+(x[2]||0)+"</em></button>"}).join(""));
  put("f_role",[["","Everyone",rs]].concat(ROLES.map(function(r){return[r,RL[r][1],t.role[r]]})).map(function(x){return'<button type="button" class="chip" data-v="'+x[0]+'" aria-pressed="'+(F.role===x[0])+'">'+(x[0]?'<i class="k-'+x[0]+'"></i>':"")+x[1]+" <em>"+(x[2]||0)+"</em></button>"}).join(""));
  put("f_zone",F.zone?'<button type="button" class="clr" id="f_zone_x" aria-label="Stop showing only '+esc(F.zoneName)+'">'+esc(F.zoneName+" "+F.zone)+icon("x")+"</button>":"");
  var filtered=F.role||F.district||F.zone||F.status||F.q;
  $("found").textContent=d.matched?(d.matched>d.leads.length?"Showing "+d.leads.length+" of "+d.matched:n1(d.matched,"person","people"))+", newest first":"";
  put("ppl",d.leads.length?d.leads.map(function(l){return row(l,true)}).join(""):F.status==="new"&&!F.q?empty("Nobody is waiting","Everyone here has had a hello."):filtered?empty("Nobody matches","Try fewer filters or another spelling.")+'<li class="more"><button type="button" class="btn" id="f_clear">Clear filters</button></li>':empty("Nobody yet","Share the joining page or put up a poster."));
  $("more").hidden=d.matched<=d.leads.length||S.limit>=1000;
}

// ---------- places ----------
function parts(z){var s=S.d.settings;return[["Homes",z.customer,z.target,"home","homes"],["Shops",z.shop,s.shop_target,"shop","shops"],["Riders",z.rider,s.rider_target,"rider","riders"]]}
function score(z){return parts(z).reduce(function(a,p){return a+Math.min(1,p[1]/Math.max(1,p[2]))},0)}
function isReady(z){return parts(z).every(function(p){return p[1]>=p[2]})}
function area(z,i){
  var P=parts(z),need=P.filter(function(p){return p[1]<p[2]}).map(function(p){return n1(p[2]-p[1],p[3],p[4])}),x=[z.first_week?n1(z.first_week,"person","people")+" will order in week 1":"",z.in_group?z.in_group+" in the group":"",z.prebooked?z.prebooked+" pre-booked":"",z.places.length?"also "+z.places.join(", "):""].filter(Boolean);
  return'<li><button type="button" data-zone="'+esc(z.pin)+'" data-zname="'+esc(z.name)+'"><span class="pl-h"><span class="rk">'+(i+1)+"</span><span><b>"+esc(z.name)+"</b><small>"+esc(z.district)+" · "+esc(z.pin)+"</small></span>"+(need.length?z.today?'<span class="flag">+'+z.today+" today</span>":"":'<span class="flag go-on">Ready</span>')+
    '</span><span class="m3">'+P.map(function(p,j){return"<span>"+p[0]+" <strong>"+p[1]+"</strong> of "+p[2]+'<span class="bar">'+(p[1]?'<i class="k-'+ROLES[j]+'" style="width:'+Math.min(100,p[1]/Math.max(1,p[2])*100)+'%"></i>':"")+"</span></span>"}).join("")+"</span>"+
    '<span class="also" style="display:block">'+(need.length?"Still needs "+need.join(", ").replace(/, ([^,]*)$/," and $1")+".":"Homes, shops and riders have all reached your targets.")+(x.length?" "+esc(up(x.join(" · ")))+".":"")+"</span></button></li>";
}
function renderPlaces(){
  var d=S.d,k=d.kpis,s=d.settings,Z=d.zones,D=d.districts.slice().sort(function(a,b){return sum(b)-sum(a)}),max=Math.max(1,sum(D[0])),none=D.filter(function(x){return!sum(x)});
  $("pl_b").textContent=!k.places_with_leads?"No areas yet.":n1(k.places_with_leads,"area","areas")+" in "+n1(k.districts_with_leads,"district","districts")+".";
  $("pl_s").textContent="Ready means "+Z.concat([{target:s.default_target}])[0].target+" homes, "+n1(s.shop_target,"shop","shops")+" and "+n1(s.rider_target,"rider","riders");
  if(Z.length)$("pl_s").textContent="Ready means "+s.default_target+" homes, "+n1(s.shop_target,"shop","shops")+" and "+n1(s.rider_target,"rider","riders")+"."+(see("people")?" Tap one to see its people.":"");
  put("map",d.districts.map(function(x){var p=PIN[x.id],n=sum(x);if(!p)return"";return'<span class="mk '+p[2]+(n?" has":"")+(n&&x.id===D[0].id?" top1":"")+'" style="left:'+p[0]+"%;top:"+p[1]+'%">'+(n?'<button type="button" style="margin-top:'+p[3]+'px" data-district="'+x.id+'">'+esc(x.name)+"<b>"+n+"</b></button>":"")+"</span>"}).join(""));
  put("areas",Z.length?Z.slice(0,S.allAreas?Z.length:6).map(area).join(""):empty("No areas yet","Areas appear once people join with a PIN code."));
  $("areas_more").hidden=Z.length<=6;$("areas_more").textContent=S.allAreas?"Show fewer":"Show all "+Z.length+(Z.length===40?" (the top 40)":"");
  put("districts",D.filter(function(x){return sum(x)}).map(function(x){return'<li><button type="button" data-district="'+x.id+'"><span>'+esc(x.name)+"</span><span><em>"+(x.today?"+"+x.today+" today · ":"")+n1(x.places,"area","areas")+"</em>"+sum(x)+'</span><span class="bar" aria-hidden="true">'+ROLES.map(function(r){return x[r]?'<i class="k-'+r+'" style="width:'+(x[r]/max*100)+'%"></i>':""}).join("")+'</span><span class="sr">'+n1(x.customer,"customer","customers")+", "+n1(x.shop,"shop","shops")+", "+n1(x.rider,"rider","riders")+"</span></button></li>"}).join(""));
  $("nobody").textContent=none.length?(none.length===14?"Nobody in any district yet.":"Nobody yet in "+none.map(function(x){return x.name}).join(", ").replace(/, ([^,]*)$/," or $1")+"."):"";
  put("shops",d.shops.length?d.shops.map(function(x){return'<li><b>'+esc(x.name)+'</b><span class="n">'+x.asked+"</span><span>"+esc(up(nice(x.kind)))+(x.area?" · "+esc(x.area):"")+(x.signed_up?' · <span class="ok">signed up</span>':"")+"</span></li>"}).join(""):'<li><span>When customers name the shops they buy from, the list appears here.</span></li>');
  $("t_typed").hidden=!d.typed.length;$("t_dist").classList.toggle("w7",!!d.typed.length);
  put("typed",d.typed.map(function(x){return'<li><b>'+esc(x.name||"No place given")+'</b><span class="n">'+sum(x)+"</span><span>"+esc(x.district==="?"?"District not known":x.district)+" · "+ROLES.filter(function(r){return x[r]}).map(function(r){return n1(x[r],RL[r][2],RL[r][3])}).join(", ")+' · <button type="button" class="lk" data-find="'+esc(x.name)+'">See who</button></span></li>'}).join(""));
}

// ---------- links ----------
function renderLinks(){
  var d=S.d,max=1;d.sources.forEach(function(x){max=Math.max(max,sum(x))});
  $("src_more").hidden=d.sources.length<=8;$("src_more").textContent=S.allSrc?"Show fewer":"Show all "+d.sources.length;
  put("sources",d.sources.length?d.sources.slice(0,S.allSrc?999:8).map(function(x){var n=sum(x);
    return"<li><b>"+esc(x.src)+'</b><span class="n">'+n+"</span>"+(n?'<span class="bar" aria-hidden="true">'+ROLES.map(function(r){return x[r]?'<i class="k-'+r+'" style="width:'+(x[r]/max*100)+'%"></i>':""}).join("")+"</span>":"")+"<p>"+[ROLES.filter(function(r){return x[r]}).map(function(r){return n1(x[r],RL[r][2],RL[r][3])}).join(", ")||"nobody yet",x.visits?n1(x.visits,"visit","visits")+(n&&n<=x.visits?", "+Math.round(n/x.visits*100)+"% signed up":""):"",x.today?"+"+x.today+" today":""].filter(Boolean).join(" · ")+"</p></li>"}).join(""):"<li><p>No visits yet. Share the joining page or put up a poster.</p></li>");
  $("v_reset").hidden=!d.sources.some(function(x){return x.visits});
  put("refs",d.referrers.length?d.referrers.map(function(x){return'<li><button type="button" class="lk" data-find="'+esc(x.phone)+'" style="justify-self:start">'+esc(x.name||"No name")+'</button><span class="n">'+x.count+"</span><span>"+esc(fon(x.phone))+(x.area?" · "+esc(x.area):"")+"</span></li>"}).join(""):"<li><span>Nobody has brought anyone yet. Everyone gets their own link after joining, and customers find it in the hello message too.</span></li>");
}

// ---------- setup ----------
function state(ok,text){return'<span class="'+(ok?"y":"x")+'" style="display:inline">'+(ok?"Connected":"Needs you")+"</span>"+(text?" · "+text:"")}
function renderSetup(){
  var d=S.d,s=d.settings,tg=d.telegram,sh=d.sheet||{},last=sh.last||{},n=s.groups.length;
  put("ss_groups",(n?n1(n,"group","groups")+" linked":"")+(group("_rider")?"":group("_all")?" · riders get the Everyone group":(n?" · ":"")+'<span class="x" style="display:inline">'+(n?"Riders have no group":"No groups yet")+"</span>"));
  put("ss_targets",s.default_target+" homes, "+n1(s.shop_target,"shop","shops")+", "+n1(s.rider_target,"rider","riders")+" in each area");
  put("ss_tg",state(tg.token&&tg.chat,tg.token&&tg.chat?"new sign-ups reach your phone":!tg.token?"no bot yet":"find your chat"));
  put("tg_state",(tg.token?"✓ Bot token found.":"✗ No bot token yet (steps 1–2).")+" "+(tg.chat?"✓ Chat connected: sign-ups reach your phone.":"✗ Chat not connected yet (steps 3–4).")+(tg.summary_sent_today?" Today's summary has been sent.":""));
  $("tg_how").open=$("tg_how").open||!(tg.token&&tg.chat)&&!S.tgSeen;S.tgSeen=true;
  put("ss_sheet",state(sh.last_at,sh.last_at?n1(sh.total_added,"person","people")+" added so far":sh.on?"waiting for the sheet":""));
  $("sh_key").textContent=sh.key?"Make a new key":"Make a key";$("sh_code").hidden=$("sh_copy").hidden=!sh.key;
  $("sh_how").open=$("sh_how").open||!sh.last_at&&!S.shSeen;S.shSeen=true;
  put("sh_state",!sh.on?"<p>✗ Not connected yet.</p>":"<p>"+(sh.last_at?"✓ Connected. "+(sh.last_rows_at?"Last leads from the sheet "+agoTag(sh.last_rows_at)+" ("+(last.added||0)+" added, "+(last.updated||0)+" status changes). ":"")+
    (sh.last_pull_at?"Statuses last sent to the sheet "+agoTag(sh.last_pull_at)+" ("+sh.last_pull+" to update). ":"")+sh.total_added+" people added from the sheet so far.":"Key made. Waiting for the sheet: paste the script and run setup (steps 2–4).")+"</p>"+
    (sh.last_at&&sh.v<sh.v_now?'<p class="msg no">Your sheet still runs the older script, which does not write statuses back. Press <b>Copy script</b>, replace the code in Apps Script, Save, and run <b>setup</b> again.</p>':"")+
    (isLocal()?'<p class="sub">This is your computer\'s address. Make the key and copy the script on the live site.</p>':""));
  if(sh.key&&S.shKey!==sh.key){S.shKey=sh.key;$("sh_code").value=$("sh_tpl").value.replace("{{URL}}",location.origin+"/api/d/sheet").replace("{{KEY}}",sh.key)}
}
var FIXED=[["_all","Everyone","for those without a group below"],["_rider","Riders",""],["_shop","Shop owners",""]];
function renderSettings(){
  var s=S.d.settings;
  $("s_default").value=s.default_target;$("s_shop").value=s.shop_target;$("s_rider").value=s.rider_target;$("s_wa").value=s.support_wa;
  $("s_targets").innerHTML=s.targets.map(targetRow).join("");
  if(!can("setup"))setTimeout(function(){each($("v_setup").querySelectorAll(".in"),function(x){x.disabled=true})});
  $("s_groups").innerHTML=FIXED.map(function(f){return'<div class="grp" data-key="'+f[0]+'"><label class="g-top" for="g'+f[0]+'"><span>'+f[1]+"</span>"+(f[2]?"<small>"+f[2]+"</small>":"")+'</label><input class="in g_link" id="g'+f[0]+'" type="url" value="'+esc(group(f[0]))+'" placeholder="https://chat.whatsapp.com/…" autocomplete="off"></div>'}).join("")+s.groups.filter(function(g){return g.key.charAt(0)!=="_"}).map(groupRow).join("");
}
function targetRow(t){t=t||{pin:"",name:"",district:"",target:200};return'<div class="grp t_row"><div class="g-top"><span class="s_zname">'+esc(t.name?t.name+", "+t.district:"New place")+'</span><button type="button" class="btn mini bad s_rm">Remove</button></div><div class="two"><input type="tel" class="in s_pin" value="'+esc(t.pin)+'" placeholder="PIN code" aria-label="PIN code" maxlength="6"><input type="number" class="in s_target" value="'+t.target+'" min="5" aria-label="Homes" inputmode="numeric"></div></div>'}
function groupRow(g){g=g||{key:"",label:"New group",link:""};return'<div class="grp g_row"><div class="g-top"><span>'+esc(g.label)+'</span><button type="button" class="btn mini bad s_rm">Remove</button></div><input type="text" class="in g_key" value="'+esc(g.key)+'" placeholder="PIN code or district, like 682024 or ernakulam" aria-label="PIN code or district" autocapitalize="off"><input type="url" class="in g_link" value="'+esc(g.link)+'" placeholder="https://chat.whatsapp.com/…" aria-label="Group link"></div>'}
function saveSettings(btn){
  var targets=[],groups=[],m=btn.parentNode.querySelector("[data-savemsg]"),bad=function(t){msg(m,t,false)};
  each($("s_targets").children,function(r){var p=r.querySelector(".s_pin").value.trim();if(p)targets.push({pin:p,target:+r.querySelector(".s_target").value})});
  each($("s_groups").children,function(r){var fix=r.getAttribute("data-key"),l=r.querySelector(".g_link").value.trim(),k=fix||r.querySelector(".g_key").value.trim().toLowerCase();
    k={shops:"_shop",shop:"_shop",riders:"_rider",rider:"_rider",everyone:"_all",all:"_all"}[k]||k;if(fix?l:k||l)groups.push({key:k,link:l})});
  btn.disabled=true;
  api({action:"settings",default_target:+$("s_default").value,shop_target:+$("s_shop").value,rider_target:+$("s_rider").value,support_wa:$("s_wa").value,targets:targets,groups:groups}).then(function(j){
    btn.disabled=false;if(!j.ok)return bad(j.message||j.error);msg(m,"Saved. The joining page uses it now.",true);S.d.settings=j.settings;renderSettings();load()},function(){btn.disabled=false;bad("No connection. Nothing was saved.")});
}

// ---------- one person ----------
function setStatus(id,status,quiet){
  var l=S.by[id],was=l?l.status:"";if(was===status)return Promise.resolve();
  if(l)l.status=status;
  return save({action:"status",id:id,status:status},"The status was not saved.").then(function(j){
    if(!j.ok){if(l)l.status=was;S.html.ppl=null;if(S.cur===id)person(id,true);load();return}
    if(!quiet)toast((status==="welcomed"&&was==="new"?"Marked as welcomed":"Moved to "+SL[status]),{undo:function(){setStatus(id,was,true).then(function(){toast("Back to "+SL[was])})}});
    if(S.cur===id)person(id,true);S.html.ppl=S.html.queue=null;return load();
  });
}
function hello(id){var l=S.by[id];if(l&&l.status==="new")setTimeout(function(){setStatus(id,"welcomed")},400)}  // after WhatsApp has opened
function nextOne(id){
  var L=S.view==="people"?S.d.leads:S.d.todo.leads,i=L.findIndex(function(l){return l.id===id}),after=L.slice(i+1).concat(L.slice(0,Math.max(i,0)),S.d.todo.leads);
  return after.filter(function(l){return l.id!==id&&(S.by[l.id]||l).status==="new"})[0];
}
var T={kind:"hello",ml:false,text:"",own:false};
function words(l){return T.kind==="week"?weekAsk(l,T.ml):welcomeIn(l,T.ml)}
function person(id,keep){
  var l=S.by[id];if(!l)return;
  if(!keep||S.cur!==id){T.kind="hello";T.ml=helloMl(l);T.own=false}
  S.cur=id;if(!T.own)T.text=words(l);
  var nx=nextOne(id),noGroup=!l.group&&T.kind==="hello"&&(l.role==="rider"||l.role==="shop"),facts=[["Lives in",[l.place||"Not given",l.pin].filter(Boolean).join(" ")+(l.zone_name&&l.zone_name!==l.place&&l.pin?" ("+l.zone_name+" area)":"")+(l.pin?"":", no PIN")+(l.district_name?", "+l.district_name:"")]].concat(answers(l).map(function(a){return[a[0],up(a[1])]}),[["Joined",ist(l.created_at)],["Came from",l.src],["Invited by",l.ref_name],["Brought",l.referrals?n1(l.referrals,"person","people"):""],["Added by",{sheet:"Google Sheet",import:"CSV file",manual:"By hand"}[l.origin]||"Joining page"],["Sheet status",l.extra&&l.extra.meta_status],["Reads",l.lang==="ml"?"Malayalam":"English"]]).filter(function(f){return f[1]});
  var edit=can("people");
  if(!edit)facts=[["Status",SL[l.status]],["Note",l.note]].filter(function(f){return f[1]}).concat(facts);
  $("pd").innerHTML='<div class="sh-top">'+avatar(l)+'<div class="who"><h2 id="pd_name">'+esc(l.name||"No name")+'</h2><p class="sub"><span class="ro '+l.role+'">'+RL[l.role][0]+"</span> · joined "+agoTag(l.created_at)+"<br>"+esc(fon(l.phone))+'</p></div><button type="button" class="x" data-close aria-label="Close">'+icon("x")+"</button></div>"+(!edit?'<div class="talk"><div class="duo"><a class="btn" target="_blank" rel="noopener" href="'+esc(waLink(l))+'">'+icon("chat")+'Chat</a><a class="btn" href="tel:'+esc(l.phone)+'">'+icon("call")+"Call</a></div></div>":
    '<div><p class="lab" id="pd_sl">Where are they now?</p><div class="pills" role="group" aria-labelledby="pd_sl">'+STATUSES.map(function(x){return'<button type="button" data-to="'+x+'" aria-pressed="'+(x===l.status)+'">'+SL[x]+"</button>"}).join("")+"</div></div>"+
    '<div class="talk"><div class="talk-h">'+(l.role==="customer"?'<div class="seg" role="group" aria-label="Message"><button type="button" data-kind="hello" aria-pressed="'+(T.kind==="hello")+'">Hello</button><button type="button" data-kind="week" aria-pressed="'+(T.kind==="week")+'">Week-1 question</button></div>':'<b style="align-self:center">Hello message</b>')+
      '<div class="seg" role="group" aria-label="Language of the message"><button type="button" data-ml="0" aria-pressed="'+!T.ml+'">EN</button><button type="button" data-ml="1" aria-pressed="'+T.ml+'" lang="ml">മലയാളം</button></div></div>'+
      '<label class="sr" for="pd_text">Message, you can change it</label><textarea class="bub" id="pd_text" rows="4"'+(T.ml?' lang="ml"':"")+"></textarea>"+
      (noGroup?'<p class="sub">No '+(l.role==="rider"?"riders'":"shop owners'")+' WhatsApp group is linked yet, so this message cannot invite them. <button type="button" class="lk" data-set="groups" style="min-height:0;font-size:13.5px">Add it</button></p>':"")+
      '<a class="btn-go" id="pd_wa" target="_blank" rel="noopener">Open in WhatsApp<span class="go">'+icon("chat")+'</span></a><div class="duo"><button type="button" class="btn" id="pd_copy">'+icon("copy")+'Copy text</button><a class="btn" href="tel:'+esc(l.phone)+'">'+icon("call")+"Call</a></div></div>"+
    (nx?'<button type="button" class="nx" data-next="'+nx.id+'">'+avatar(nx)+"<span><small>Next to welcome</small>"+esc(nx.name||fon(nx.phone))+"</span>"+icon("go")+"</button>":"")+
    '<label class="fl">Note<input class="in" type="text" id="pd_note" maxlength="300" placeholder="Only the team sees this" autocomplete="off" value="'+esc(l.note)+'"></label>')+
    '<dl class="facts">'+facts.map(function(f){return"<div><dt>"+f[0]+"</dt><dd>"+esc(f[1])+"</dd></div>"}).join("")+"</dl>"+
    (edit?'<button type="button" class="btn bad" id="pd_del" style="justify-self:start">'+icon("bin")+"Remove this person</button>":"");
  times($("pd"));var t=$("pd_text");if(t)t.value=T.text;
  if(!$("person").open){show($("person"));$("person").scrollTop=0}
  if(t){grow();link(l)}
}
function grow(){var t=$("pd_text");if(!t)return;t.style.height="auto";t.style.height=t.scrollHeight+"px";t.style.overflow=t.scrollHeight>t.offsetHeight+2?"auto":""}
function link(l){$("pd_wa").href=waLink(l,$("pd_text").value)}
$("pd").addEventListener("input",function(e){if(e.target.id==="pd_text"){T.text=e.target.value;T.own=true;grow();link(S.by[S.cur])}});
$("pd").addEventListener("change",function(e){if(e.target.id!=="pd_note")return;var l=S.by[S.cur],v=e.target.value;save({action:"note",id:l.id,note:v},"The note was not saved.").then(function(j){if(j.ok){l.note=v.trim();toast("Note saved");S.html.ppl=null;load()}})});
$("pd").addEventListener("click",function(e){
  var l=S.by[S.cur],b=e.target.closest("button,a"),to;if(!b||!l)return;
  function again(sel){person(l.id,true);var x=$("pd").querySelector(sel);if(x)x.focus({preventScroll:true})}
  if((to=b.getAttribute("data-to"))){setStatus(l.id,to);again('[data-to="'+to+'"]')}
  else if((to=b.getAttribute("data-kind"))){T.kind=to;T.own=false;T.ml=to==="week"?l.lang==="ml":helloMl(l);again('[data-kind="'+to+'"]')}
  else if((to=b.getAttribute("data-ml"))){T.ml=to==="1";T.own=false;again('[data-ml="'+to+'"]')}
  else if((to=b.getAttribute("data-next"))){person(+to);$("person").scrollTop=0;$("pd").querySelector(".x").focus({preventScroll:true})}
  else if(b.id==="pd_wa"){if(T.kind==="hello")hello(l.id)}
  else if(b.id==="pd_copy")copy($("pd_text").value,function(){toast("Copied")});
  else if(b.id==="pd_del")ask("Remove "+(l.name||"this person")+"?","Delete this person and their answers for good? Do this when they ask to be removed.","Remove for good").then(function(y){if(!y)return;
    save({action:"delete",id:l.id},"Could not remove them.").then(function(j){if(!j.ok)return;$("person").close();delete S.by[l.id];S.html.ppl=S.html.queue=null;toast("Removed for good");load()})});
});

// ---------- events ----------
var qTimer;
function filter(k,v){S.filter[k]=v;S.limit=60;S.html.f_status=S.html.f_role=null;load()}
$("f_status").addEventListener("click",function(e){var b=e.target.closest("[data-v]");if(b){each(this.children,function(x){x.setAttribute("aria-pressed",x===b)});filter("status",b.getAttribute("data-v"))}});
$("f_role").addEventListener("click",function(e){var b=e.target.closest("[data-v]");if(b){each(this.children,function(x){x.setAttribute("aria-pressed",x===b)});filter("role",b.getAttribute("data-v"))}});
$("f_district").addEventListener("change",function(){filter("district",this.value)});
$("f_q").addEventListener("input",function(){clearTimeout(qTimer);qTimer=setTimeout(function(){filter("q",$("f_q").value.trim())},350)});
$("more").addEventListener("click",function(){S.limit=Math.min(1000,S.limit+140);load()});
$("areas_more").addEventListener("click",function(){S.allAreas=!S.allAreas;renderPlaces();if(!S.allAreas)$("areas").scrollIntoView({block:"start"})});
$("src_more").addEventListener("click",function(){S.allSrc=!S.allSrc;renderLinks()});
$("chart_t").addEventListener("click",function(){S.table=!S.table;this.setAttribute("aria-pressed",S.table);this.textContent=S.table?"Chart":"Numbers";renderChart()});
document.addEventListener("change",function(e){
  var t=e.target,st=t.getAttribute&&t.getAttribute("data-status");
  if(st){t.parentNode.className="st "+t.value;setStatus(+st,t.value);t.blur()}
  if(t.classList&&t.classList.contains("s_pin")){var pin=t.value.replace(/\D/g,"");loadPlaces().then(function(P){var z=P.byPin[pin];t.closest(".grp").querySelector(".s_zname").textContent=z?z.name+", "+DN[z.d]:(pin?"Not a Kerala PIN we know":"New place")})}
});
document.addEventListener("click",function(e){
  var t=e.target,g=function(k){var x=t.closest("["+k+"]");return x?x.getAttribute(k):null},v;
  if(t.closest("#skip")){e.preventDefault();$("main").focus();return}
  if((v=g("data-wa"))){hello(+v);return}
  if((v=g("data-open"))){person(+v);return}
  if((v=g("data-zone"))){openPeople({zone:v,zoneName:g("data-zname")});return}
  if((v=g("data-district"))){openPeople({district:v});return}
  if((v=g("data-find"))!==null){openPeople({q:v});return}
  if((v=t.closest("a[data-role]"))){e.preventDefault();openPeople({role:v.getAttribute("data-role")});return}
  if(t.closest("[data-queue],#hero_go")){e.preventDefault();openPeople({status:"new"});return}
  if((v=g("data-go"))){go(v);return}
  if((v=g("data-set"))){if($("person").open)$("person").close();go("setup");var s=$("set_"+v);s.open=true;setTimeout(function(){s.scrollIntoView({block:"start"});s.querySelector("summary").focus({preventScroll:true})},60);return}
  if(t.closest("#f_zone_x")){S.filter.zone=S.filter.zoneName="";load();return}
  if(t.closest("#f_clear")){openPeople({});return}
  if(t.closest(".s_rm")){t.closest(".grp").remove();return}
  if((v=t.closest("[data-save]"))){saveSettings(v);return}
  if(t.closest("[data-close]")){t.closest("dialog").close();return}
  if(t.closest("[data-add],#add_open")){$("a_msg").textContent="";show($("add"));$("a_name").focus();return}
  if((v=t.closest("#tabs a,.brand"))&&location.hash===v.getAttribute("href"))window.scrollTo({top:0,behavior:"smooth"});
});
each(document.querySelectorAll("dialog"),function(d){
  var down=null;d.addEventListener("pointerdown",function(e){down=e.target});
  d.addEventListener("click",function(e){if(e.target===d&&down===d){var r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}});
  if(d.id!=="ask")d.addEventListener("close",function(){home();if(d.id==="person"){var b=S.cur&&document.querySelector('.view:not([hidden]) [data-open="'+S.cur+'"]');S.cur=null;if(b)b.focus({preventScroll:true})}});
});
$("s_addt").addEventListener("click",function(){$("s_targets").insertAdjacentHTML("beforeend",targetRow(null));$("s_targets").lastElementChild.querySelector("input").focus()});
$("s_addg").addEventListener("click",function(){$("s_groups").insertAdjacentHTML("beforeend",groupRow(null));$("s_groups").lastElementChild.querySelector("input").focus()});

// a link with its own source name, and the QR code for a poster
$("l_district").addEventListener("change",function(){var dsel=this.value;loadPlaces().then(function(P){
  $("l_places").innerHTML=P.zones.filter(function(z){return!dsel||z.d===dsel}).slice(0,800).map(function(z){return'<option value="'+esc(z.pin)+'">'+esc(z.name+" · "+DN[z.d])+"</option>"}).join("")})});
$("l_make").addEventListener("click",function(){
  var src=$("l_src").value.trim().toLowerCase().replace(/[^a-z0-9._:-]+/g,"-").replace(/^-+|-+$/g,""),no=function(h){$("l_out").innerHTML='<p class="msg no" style="margin-top:14px">'+h+"</p>"};
  if(!src){no("Give it a name first.");$("l_src").focus();return}
  loadPlaces().then(function(P){
    var place=$("l_place").value.trim(),dsel=$("l_district").value,path="",z=null;
    if(/^\d{6}$/.test(place))z=P.byPin[place];
    else if(place){var hit=P.places.filter(function(p){return norm(p.name)===norm(place)&&(!dsel||p.d===dsel)});if(hit.length)z=P.byPin[hit[0].pin]}
    if(place&&!z)return no("Could not find that place"+(dsel?" in "+esc(DN[dsel]):"")+". Try its PIN code.");
    if(z)path=z.slug;else if(dsel)path=dsel;
    var p=["src="+encodeURIComponent(src)];if($("l_role").value)p.push("role="+$("l_role").value);if($("l_lang").value)p.push("lang=ml");
    var url=location.origin+"/join/"+path+"?"+p.join("&");
    $("l_out").innerHTML='<div class="out">'+(z||dsel?"<p>Opens with <b>"+esc(z?z.name:DN[dsel])+"</b>"+(z?" ("+esc(z.pin)+", "+esc(DN[z.d])+")":" district")+" picked.</p>":"")+'<p class="url">'+esc(url)+'</p><button type="button" class="btn pri" id="l_copy">'+icon("copy")+'Copy link</button><div id="l_qr" class="sub">Making the QR code…</div>'+(isLocal()?'<p class="sub">This is your computer\'s address. Make the QR codes for printing from the live site so they point to the real page.</p>':"")+"</div>";
    $("l_copy").onclick=function(){copy(url,function(){toast("Link copied")})};
    api({action:"qr",url:url}).then(function(j){$("l_qr").innerHTML=j.ok?'<img alt="QR code for this link" src="'+j.png+'" width="196" height="196"><a class="btn" style="margin-top:12px;color:var(--ink)" download="qr-'+esc(src)+'.png" href="'+j.png+'">'+icon("down")+"Download the QR</a>":'<p class="msg no">'+esc(j.message||j.error)+"</p>"},function(){$("l_qr").textContent="No connection. Press the button again."});
  });
});

// add by hand
$("a_role").addEventListener("click",function(e){var b=e.target.closest("[data-v]");if(b)each(this.children,function(x){x.setAttribute("aria-pressed",x===b)})});
$("a_form").addEventListener("submit",function(e){
  e.preventDefault();$("a_go").disabled=true;
  api({action:"add",role:$("a_role").querySelector("[aria-pressed=true]").getAttribute("data-v"),name:$("a_name").value,phone:$("a_phone").value,pin:$("a_pin").value,district:$("a_district").value,place:$("a_place").value,src:$("a_src").value,note:$("a_note").value}).then(function(j){
    $("a_go").disabled=false;if(!j.ok)return msg("a_msg",j.message||j.error,false);
    if(j.result==="dup")return msg("a_msg","Already on the list.",false);
    ["a_name","a_phone","a_note","a_pin","a_place"].forEach(function(x){$(x).value=""});$("a_district").value="";$("add").close();toast("Added to "+j.area+".");load()},function(){$("a_go").disabled=false;msg("a_msg","No connection. Nobody was added.",false)});
});

// Meta CSV import
function parseCSV(text){
  var first=text.split(/\r?\n/)[0]||"",delim=(first.split("\t").length>first.split(",").length)?"\t":",";
  var rows=[],row=[],cell="",q=false;
  for(var i=0;i<text.length;i++){var c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
    else if(c==='"')q=true;else if(c===delim){row.push(cell);cell=""}else if(c==="\n"){row.push(cell);rows.push(row);row=[];cell=""}else if(c!=="\r")cell+=c}
  if(cell||row.length){row.push(cell);rows.push(row)}
  return rows.filter(function(r){return r.some(function(x){return x.trim()})});
}
function findCol(head,re,not){for(var i=0;i<head.length;i++){if(re.test(head[i])&&!(not&&not.test(head[i])))return i}return -1}
var IMPORT=null;
$("i_file").addEventListener("change",function(){
  var f=this.files[0];if(!f)return;var rd=new FileReader(),no=function(h){$("i_preview").innerHTML='<p class="msg no">'+h+"</p>"};
  rd.onload=function(){
    var b=new Uint8Array(rd.result),text;
    if(b[0]===0xFF&&b[1]===0xFE)text=new TextDecoder("utf-16le").decode(b.subarray(2));else if(b[0]===0xFE&&b[1]===0xFF)text=new TextDecoder("utf-16be").decode(b.subarray(2));
    else text=new TextDecoder("utf-8").decode(b).replace(/^\uFEFF/,"");
    var rows=parseCSV(text);if(rows.length<2)return no("No rows found in this file.");
    var head=rows[0].map(function(h){return h.trim().toLowerCase()});
    var ci={phone:findCol(head,/phone|mobile|whatsapp/),name:findCol(head,/full.?name|^name$|first.?name/),pin:findCol(head,/pin|post.?code|zip/,/phone|pinterest/),
      district:findCol(head,/district|jilla/),place:findCol(head,/area|place|location|locality|where|city|town/,/phone|district/),
      created:findCol(head,/created/),ad:findCol(head,/^ad.?name/),camp:findCol(head,/campaign.?name/),form:findCol(head,/form.?name/)};
    if(ci.phone<0)return no("Could not find a phone number column. Columns in the file: "+esc(head.join(", ")));
    var def=$("i_src").value.trim()||"meta-form";
    function col(r,i){return i>=0?(r[i]||""):""}
    IMPORT=rows.slice(1).map(function(r){var ad=col(r,ci.ad)||col(r,ci.camp)||col(r,ci.form);
      return{phone:col(r,ci.phone).replace(/^p:/,""),name:col(r,ci.name),pin:col(r,ci.pin),district:col(r,ci.district).toLowerCase().replace(/[^a-z]/g,""),place:col(r,ci.place),created:col(r,ci.created),src:ad?("meta-"+ad):def}});
    var used=["phone","name","pin","district","place"].filter(function(k){return ci[k]>=0}).map(function(k){return k+" = <code>"+esc(head[ci[k]])+"</code>"}).join(", ");
    $("i_preview").innerHTML='<div class="out" style="margin:0;justify-items:stretch"><p><b>'+n1(IMPORT.length,"row","rows")+"</b>. Using "+used+'.</p><div style="overflow-x:auto"><table class="tb"><thead><tr>'+["Phone","Name","PIN","District","Place","Source"].map(function(h){return"<th>"+h+"</th>"}).join("")+"</tr></thead><tbody>"+IMPORT.slice(0,5).map(function(x){return"<tr>"+["phone","name","pin","district","place","src"].map(function(k){return"<td>"+esc(x[k])+"</td>"}).join("")+"</tr>"}).join("")+"</tbody></table></div>"+
      '<div class="acts"><button type="button" class="btn pri" id="i_go">Add '+n1(IMPORT.length,"person","people")+'</button><span class="msg" id="i_msg" role="status"></span></div></div>';
    $("i_go").onclick=runImport;
  };
  rd.readAsArrayBuffer(f);
});
function runImport(){
  var rows=IMPORT.slice(),tot={added:0,dup:0,bad:0},role=$("i_role").value,m=$("i_msg"),say=function(t,ok){m.textContent=t;m.className="msg "+(ok?"ok":"no")};$("i_go").disabled=true;
  (function next(){
    if(!rows.length){say("Done: "+tot.added+" added, "+tot.dup+" already on the list, "+tot.bad+" without a valid number.",true);load();return}
    var batch=rows.splice(0,100);
    api({action:"import",role:role,rows:batch}).then(function(j){if(!j.ok){say(j.message||j.error,false);$("i_go").disabled=false;return}tot.added+=j.added;tot.dup+=j.dup;tot.bad+=j.bad;say("Adding… "+tot.added+" so far",true);next()})
      .catch(function(){$("i_go").disabled=false;say("Lost the connection. Press the button again: people already added are skipped.",false)});
  })();
}
// visit counts: start again from zero (after testing); sign-ups are not touched
$("v_reset").addEventListener("click",function(){
  ask("Clear all visits?","Clear all visit counts? Sign-ups stay as they are. This cannot be undone.","Clear visits").then(function(y){if(y)save({action:"reset_visits"},"Nothing was cleared.").then(function(j){if(j.ok){toast("Visits start again from zero");load()}})});
});
// the lead sheet
$("sh_key").addEventListener("click",function(){
  var has=S.d&&S.d.sheet&&S.d.sheet.key;
  (has?ask("Make a new key?","The script already in your sheet stops working until you paste the new one and run setup again.","Make a new key","Keep this one"):Promise.resolve(true)).then(function(y){if(!y)return;
    save({action:"sheet_key"}).then(function(j){if(!j.ok)return;msg("sh_msg","Key made. Now copy the script into your sheet.",true);load()})});
});
$("sh_copy").addEventListener("click",function(){copy($("sh_code").value,function(){msg("sh_msg","Copied. Paste it in Apps Script.",true)})});
// Telegram
function tg(btn,action,good){btn.addEventListener("click",function(){btn.disabled=true;api({action:action}).then(function(j){btn.disabled=false;msg("tg_msg",j.ok?good(j):(j.message||j.error),j.ok);if(j.ok&&action==="tg_find")load()},function(){btn.disabled=false;msg("tg_msg","No connection. Try again.",false)})})}
tg($("tg_find"),"tg_find",function(j){return"Connected to "+j.chat+". Check Telegram for a message."});
tg($("tg_test"),"tg_test",function(){return"Sent. Check Telegram."});
tg($("tg_sum"),"summary_now",function(){return"Summary sent."});

// ---------- the team (main admin only) ----------
var TM={list:null,cur:null,can:{}};
function team(j){if(!j.ok){put("team",'<li class="empty">'+esc(j.message||"Could not load the team.")+"</li>");return}TM.list=j.team;
  $("ss_team").textContent=j.team.length?"You and "+n1(j.team.length,"other admin","other admins"):"Only you so far";
  put("team",j.team.length?j.team.map(function(p){return'<li><button type="button" data-tm="'+p.id+'"'+(p.active?"":' class="off"')+'><span class="av" aria-hidden="true">'+esc(initials(p.name)||"?")+'</span><span class="who"><b>'+esc(p.name)+"</b><span>"+esc(p.username)+" · "+(p.last_seen?"last here "+agoTag(p.last_seen):"not signed in yet")+"</span><span>"+esc(sumUp(p.can))+'</span></span><span class="flag">'+(p.active?"Change":"Off")+"</span></button></li>"}).join(""):'<li class="empty">Nobody else can sign in yet.</li>')}
function sumUp(c){var e=[],v=[];PAGES.forEach(function(p){if(c[p.key])(c[p.key]==="edit"?e:v).push(p.name)});return(e.length?"Can change "+e.join(", "):"")+(e.length&&v.length?". ":"")+(v.length?"Can see "+v.join(", "):"")+"."}
function teamLoad(){return api({action:"team_list"}).then(team,function(){team({ok:false,message:"No connection. Open this again."})})}
function teamPages(){
  $("tm_pages").innerHTML=PAGES.map(function(p){var now=TM.can[p.key]||"";
    return'<div><b id="tp_'+p.key+'">'+esc(p.name)+'</b><div class="seg" role="group" aria-labelledby="tp_'+p.key+'">'+[["","Hidden"],["view","View"]].concat(p.edit?[["edit","Edit"]]:[]).map(function(o){return'<button type="button" data-p="'+p.key+'" data-l="'+o[0]+'" aria-pressed="'+(now===o[0])+'">'+o[1]+"</button>"}).join("")+"</div><p>"+esc(now?p.view+(now==="edit"?" "+p.edit:""):"They do not see this page.")+"</p></div>"}).join("")}
function teamOpen(p){
  TM.cur=p;TM.can=p?Object.assign({},p.can):{today:"view",people:"view",places:"view"};
  $("tm_h").textContent=p?p.name:"Add an admin";$("tm_s").textContent=p?"Signs in as "+p.username+". Changes work from their next click.":"They get their own user name and password.";
  $("tm_name").value=p?p.name:"";$("tm_user").value=p?p.username:"";$("tm_user").disabled=!!p;$("tm_gt").textContent=p?"Save":"Add and make a password";
  $("tm_more").hidden=!p;if(p)$("tm_on").textContent=p.active?"Turn login off":"Turn login on";
  $("tm_msg").textContent="";$("tm_form").hidden=false;$("tm_done").hidden=true;teamPages();show($("tm_box"));$("tm_box").scrollTop=0;if(!p)$("tm_name").focus()}
function teamLogin(j){var p=j.team.filter(function(x){return x.id===j.id})[0];
  $("tm_h").textContent=p.name+"'s login";$("tm_s").textContent="Their browser asks for the user name and password when they open the address.";
  $("tm_login").textContent="FrescoKart admin\n"+location.origin+p.start+"\nUser name: "+p.username+"\nPassword: "+j.password;$("tm_form").hidden=true;$("tm_done").hidden=false;$("tm_box").scrollTop=0;$("tm_copy").focus()}
function teamDo(body,after){$("tm_go").disabled=true;return api(body).then(function(j){$("tm_go").disabled=false;if(!j.ok){msg("tm_msg",j.message||"Could not save. Try again.",false);return}team(j);after(j)},function(){$("tm_go").disabled=false;msg("tm_msg","No connection. Nothing was saved.",false)})}
$("team").addEventListener("click",function(e){var b=e.target.closest("[data-tm]");if(b)teamOpen(TM.list.filter(function(p){return p.id===+b.getAttribute("data-tm")})[0])});
$("tm_add").addEventListener("click",function(){teamOpen(null)});
$("tm_pages").addEventListener("click",function(e){var b=e.target.closest("[data-p]"),k,l;if(!b)return;k=b.getAttribute("data-p");l=b.getAttribute("data-l");if(l)TM.can[k]=l;else delete TM.can[k];
  $("tm_msg").textContent="";teamPages();$("tm_pages").querySelector('[data-p="'+k+'"][data-l="'+l+'"]').focus({preventScroll:true})});
$("tm_form").addEventListener("submit",function(e){e.preventDefault();var p=TM.cur,b={action:"team_save",name:$("tm_name").value,can:TM.can};if(p)b.id=p.id;else b.username=$("tm_user").value;
  teamDo(b,function(j){if(j.password)teamLogin(j);else{$("tm_box").close();toast("Saved")}})});
$("tm_pw").addEventListener("click",function(){var p=TM.cur;ask("Make a new password for "+p.name+"?","Their old password stops working at once.","Make a new one").then(function(y){if(y)teamDo({action:"team_password",id:p.id},teamLogin)})});
$("tm_on").addEventListener("click",function(){var p=TM.cur;teamDo({action:"team_active",id:p.id,on:!p.active},function(){$("tm_box").close();toast(p.name+(p.active?" can no longer sign in":" can sign in again"))})});
$("tm_del").addEventListener("click",function(){var p=TM.cur;ask("Remove "+p.name+"?","Their login is deleted. People and orders stay as they are.","Remove").then(function(y){if(y)teamDo({action:"team_delete",id:p.id},function(){$("tm_box").close();toast(p.name+" is removed")})})});
$("tm_copy").addEventListener("click",function(){copy($("tm_login").textContent,function(){toast("Copied")})});

// fit the page to the person signed in
(function(){
  each(document.querySelectorAll("#tabs a"),function(a){if(!see(a.getAttribute("href").slice(1)))a.remove()});
  $("tabs").style.gridTemplateColumns="repeat("+VIEWS.length+",1fr)";$("tabs").hidden=VIEWS.length<2;
  $("lab").hidden=!see("lab");$("near_all").hidden=!see("places");
  each(document.querySelectorAll("[data-page]"),function(a){if(!see(a.getAttribute("data-page")))a.remove()});
  $("others").hidden=see("setup")||!$("others").children.length;
  document.querySelector(".brand").setAttribute("href","#"+VIEWS[0]);
  ["people","links","setup"].forEach(function(p){if(!can(p))document.body.classList.add("ro-"+p)});
  if(!see("people")){document.body.classList.add("no-people");each(document.querySelectorAll("a[data-role]"),function(a){a.removeAttribute("href")})}
  $("set_ro").hidden=can("setup");$("set_team").hidden=!ME.owner;
  if(ME.owner){$("set_team").addEventListener("toggle",function(){if(this.open)teamLoad()});teamLoad()}
  if(!ME.owner){var hi=document.createElement("p");hi.className="foot";hi.textContent="Signed in as "+ME.name+".";$("main").appendChild(hi)}
})();

window.addEventListener("hashchange",route);window.addEventListener("resize",function(){dot();if(S.cur)grow()});
if(document.fonts&&document.fonts.ready){document.fonts.ready.then(dot);document.fonts.addEventListener("loadingdone",function(){dot();if(S.cur)grow()})}
route();load();setInterval(load,20000);setInterval(function(){times()},30000);
document.addEventListener("visibilitychange",function(){if(!document.hidden)load()});
})();
"""

PAGE = (r"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex"><meta name="theme-color" content="#ffffff"><title>FrescoKart admin</title>
<link rel="icon" href="/img/symbol-colour.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700..800&family=Noto+Sans+Malayalam:wght@400;500;600;700&family=Plus+Jakarta+Sans:ital,wght@0,500;0,600;0,700;0,800;1,300&display=swap">
<style>""" + STYLE + "</style></head><body>" + BODY + "<script>" + SCRIPT + "</script></body></html>")
