# FrescoKart

**[FrescoKart](https://frescokart.com) is a marketplace of nearby shops in Kerala, India.** People order fish, meat, vegetables and groceries from several shops near them in one order, and one local rider delivers it all. It is getting ready to launch, place by place, and homes, shop owners and riders can join the list for their area.

- Website: <https://frescokart.com> (Malayalam: <https://frescokart.com/ml/>)
- Join the list: <https://frescokart.com/join/>
- Instagram: [@frescokart](https://www.instagram.com/frescokart) · Facebook: [frescokart.india](https://www.facebook.com/frescokart.india)

This repository holds the website and its server. Before launch, every button on the home page leads to the waiting list at `/join/`. Sign-ups and orders are saved on a server and read on password-protected admin pages. The page of an earlier service (ready-to-cook kits, paused) is kept unpublished as `frescokart-landing.html`.

## What is in this repository

| Path | What it is |
| --- | --- |
| `web/` | The site visitors see: the home page (`index.html`, `home.css`, `home.js`, written by hand, English and Malayalam), `privacy.html` and `img/`. |
| `build_search.py` | Writes what search engines read: the business facts in `web/index.html`, the Malayalam page `web/ml/`, `sitemap.xml` and `robots.txt`. Run it after changing the home page or its words. |
| `web/join/` | The waiting list at `/join/` for the pre-launch demand test: customers, shop owners and riders sign up by area. |
| `web/app/` | The customer app at `/app/` (shops marketplace): shops near you, one basket from several shops, pay on delivery, live order. Installable from the browser. Before any shop is added it shows a "coming soon" screen with the join list. |
| `kits-app/` | The earlier ready-to-cook kit app, parked here (not served) for when kits come back. `menu.js` is generated. |
| `frescokart-landing.html` | The earlier kit page, kept (unpublished) for when kits come back. Its script holds the kit menu. |
| `build_site.py` | Copies the kit menu from `frescokart-landing.html` into `kits-app/menu.js`. It no longer touches the home page. |
| `server/app.py` | The server: orders, sign-ups, area votes, admin page and CSV downloads. SQLite when you run it yourself, Postgres on Vercel. |
| `server/team.py` | Team logins for the admin pages: who may see and change what. |
| `server/demand.py`, `server/demand_admin.py` | The waiting list behind `/join/` and its live dashboard at `/admin/leads`. |
| `api/` | The Vercel functions. Each file is a few lines that point Vercel at `server/app.py`. |
| `server/market.py`, `web/app/`, `web/partner/`, `web/rider/`, `web/ui/` | The shops marketplace pilot: the customer, shop and rider apps and their server code. See below. |
| `vercel.json`, `requirements.txt`, `.python-version` | Vercel settings. |

## Run it on your computer

Needs Python 3.9 or newer and nothing else.

```
python server/app.py
```

Open <http://127.0.0.1:8080>, and <http://127.0.0.1:8080/admin> with user name `admin`. The first start prints a random admin password and saves it in `server/data/admin_password.txt`. More settings are in [server/README.md](server/README.md).

## Deploy on Vercel

On Vercel the page and the API live in one project. The data is kept in a Postgres database that you add from Vercel's Storage tab, because a Vercel function cannot keep a database file between requests.

1. **Import the repository.** In Vercel choose Add New, then Project, pick this repository and click Import. If it is not listed, use "Adjust GitHub App Permissions" and give Vercel access to it.
2. **Leave the build settings alone.** Framework Preset "Other" is right. `vercel.json` already sets the output folder (`web`) and turns the build step off.
3. **Add the admin password.** Under Environment Variables add `FK_ADMIN_PASSWORD` with a long password. Without it the admin page stays closed. Optional: `FK_NOTIFY_WEBHOOK`, a URL that receives `{"text": "..."}` for every new order or sign-up.
4. **Deploy.**
5. **Add the database.** Open the project, go to Storage, create a Neon (Postgres) database, then Connect Project and tick Development, Preview and Production. Vercel adds `DATABASE_URL` for you.
6. **Redeploy** so the new settings are used: Deployments, the latest one, the three-dot menu, Redeploy.
7. **Check it.** Open `https://your-project.vercel.app/api/health?deep=1`. You should see `{"ok": true, "db": "postgres"}`. Place a test order on the site, then open `/admin` (user `admin`) and look for it.
8. **Add your domain** under Settings, Domains, and point your ads at it. The live site is at <https://frescokart.com>; `vercel.json` forwards the old `frescokart.vercel.app` pages there, except `/api/`, which the lead sheet's script still calls at the old address.

Until a database is connected, `/api/health` says so and the page quietly falls back to opening WhatsApp with the order written out, so nothing breaks.

Use the production address for ads and sharing. Preview deployments can sit behind Vercel's own sign-in.

## The app

`/app/` is the customer app of the shops marketplace (see "Shops marketplace" below). People install it from the browser: on Android, Chrome offers "Install app" and the app shows a one-tap card; on iPhone, Safari's Share menu has "Add to Home Screen" and the app's card shows the steps.

Before any shop is added on `/admin/market`, the app's home says FrescoKart is coming soon and sends people to the waiting list, so an app installed now shows the shops by itself on the day they are added. Once there are shops, the app asks for the customer's place (a post office name or PIN code) and shows only the shops near it; where there are none yet, it offers the waiting list for that place. Its orders, basket and details stay in that phone's browser; there is no login yet.

The earlier kit app (kits, fish, cook-along mode) is parked in `kits-app/`. To bring it back, move it under `web/` at its own address and set `PAUSED` to `false` in its `app.js`.

## The waiting list (demand test)

`/join/` collects interest before launch from all of Kerala, in English and Malayalam. A visitor picks who they are (customer, shop owner, rider), types their PIN code (or picks district, then place) and leaves a WhatsApp number. That is all that is required. Places that share a PIN code count together as one area. Visitors then see their place in that area and the area's rank in Kerala, get a personal share link, a button for the area's WhatsApp group, and a few optional questions: what they buy, **which nearby shops they buy from**, their flat or street, and whether they would order in the first week.

`/admin/leads` (same password as `/admin`) refreshes by itself every 20 seconds and shows:

- sign-ups today and in total, the top PIN areas against their targets, every district, and whether an area is ready (homes, shops and riders all reached)
- which poster, place or ad brought people (visits, sign-ups, conversion)
- the shops customers asked for, ranked, and whether that shop has signed up yet. Walk in with "27 of your customers asked for you".
- the people who brought the most neighbours, and the areas people typed in themselves
- everyone, with a one-tap WhatsApp welcome message in their language, a status (new, welcomed, in group, pre-booked…), a note and delete
- tools: tracked links with QR codes, add someone by hand, import a Meta lead-form CSV, edit areas, targets and WhatsApp group links, and Telegram alerts

**Team logins.** You sign in as `admin` with `FK_ADMIN_PASSWORD` and see everything. Under Setup > Team you can add other admins: each gets a user name, a password (shown once) and, for every page, Hidden, View or Edit. The server checks this on every request and leaves out the data of hidden pages, so a hidden tab cannot be read another way. Only `admin` can manage the team. The pages and what View and Edit mean are listed in `server/team.py`.

**Town links and tracked links.** `/join/thrissur` opens the page with a district picked, `/join/kakkanad` or `/join/682030` with a PIN area picked. The link tool on `/admin/leads` builds these with a source name for each poster, place and ad, for example `/join/kakkanad?src=poster-kakkanad-infopark&lang=ml`. Add `&role=shop` or `&role=rider` for shop and rider posters. On day 10, use the **Week-1 ask** button next to each customer on `/admin/leads`: it opens WhatsApp with a personal link that takes them straight to "Would you order in our first week?" on their own page. For a broadcast, ask them to reply YES and set their status to "Pre-booked" yourself.

**Phone alerts (Telegram).** Create a bot with @BotFather, add its token as `FK_TG_TOKEN` in Vercel and redeploy, press Start in the bot, then press "Find my chat" on `/admin/leads`. Every sign-up then reaches your phone, and Vercel Cron sends a summary each evening around 9 PM IST (`crons` in `vercel.json`). Set `CRON_SECRET` in Vercel so nobody else can trigger it.

**When a shop does not answer.** The same bot tells you when a shop leaves an order unanswered for 2 minutes (`FK_M_ANSWER_SECS`), with the shop's number to call. The check runs whenever a customer, shop or rider app asks for news. If no app is open at all, nothing triggers it, so once you are on a paid Vercel plan add `{"path": "/api/m/tick", "schedule": "* * * * *"}` to `crons` in `vercel.json`: then it runs every minute by itself. The free plan allows one run a day only.

**Share preview.** WhatsApp shows `web/img/og.jpg` when someone shares the link.

**Kerala places.** `web/join/data/places.json` and `server/kerala_places.py` come from the Department of Posts PIN directory on data.gov.in (5,057 post offices, 1,427 PIN areas). Run `python build_places.py` to refresh them; it takes 15 minutes or more because the site only gives 10 rows per request. Place names use postal spellings (Edapally, Calicut); the page's search ignores doubled letters, so "edappally" still finds Edapally.

## Shops marketplace pilot

The marketplace, separate from the kit orders: customers order fresh food from shops near them, a shop packs and weighs it, and one rider collects from every shop and delivers. Its tables all start with `m_`, so the kit orders are untouched.

| Address | Who uses it |
| --- | --- |
| `/app/` | Customers. Shops, search, one basket from several shops, checkout with pay-on-delivery (cash or UPI to the rider), live order with a delivery code. |
| `/partner/` | Shop owners. Log in with the shop's mobile number and PIN. New orders ring and fill the screen; the shop picks a ready time, packs and weighs, and hands over to the rider who shows the pickup PIN. Daily prices and stock, and today's sales. |
| `/rider/` | Riders. Log in with mobile and PIN, go online, accept an order, pick up from each shop, collect the money and finish with the customer's 4-digit code. |
| `/admin/market` | You, with the admin password. Add shops and riders, each with the postal PIN code they work from, give PINs, follow every order, set or change the rider, cancel. Also adds and removes demo shops for testing (only on your own computer: on Vercel the demo button is blocked unless `FK_M_DEMO=1`, because real customers would see the demo shops). |
| `/admin/market/shop?id=` | One shop: its details, FSSAI number, which places see it, and its price list. Paste a list from Excel or WhatsApp, open a CSV file or start from the common items, check the rows, then save. Read by `server/price_list.py`. |

How an order moves: placed, then each shop accepts (or turns it down; the rest of the order carries on), packs and marks it ready, a rider claims it and picks up from every shop, and it is delivered when the rider enters the customer's code. Customers pay for what each shop actually packed, so a lighter fish costs less. Everything is rounded to whole rupees.

To try it, open `/admin/market`, press **Add demo shops and rider** (PIN 1234, mobiles 90000 00001 to 90000 00004 for shops and 90000 00009 for the rider), place an order at `/app/`, then use `/partner/` and `/rider/`. Remove the demo data before real customers arrive.

Limits of this pilot: no online payment yet, no maps (riders get map links; distance is a straight line between the middles of two PIN code areas, from `server/kerala_geo.py`, so shops can join only in the four districts that file covers; `build_geo.py` makes it), riders take one order at a time, orders are checked every 8 seconds rather than pushed, and the shop's ring only plays while the app is open on screen. The fees and pay are examples; set the real ones with the settings below.

## Change the page

Edit `web/index.html`, `web/home.css` and `web/home.js` directly, then commit. Every piece of text is in `home.js` in English and Malayalam (the `data-t` keys in the page). Every button goes to `/join/` with a source tag (`home-hero`, `home-shop`, …), so the sign-ups dashboard shows which button brought people; a link to the home page with its own `?src=` keeps that tag instead. The business WhatsApp number is in the footer, and it is also written in `web/privacy.html`.

## Settings

| Variable | What it does |
| --- | --- |
| `FK_ADMIN_PASSWORD` | Admin password. Required on Vercel. |
| `FK_NOTIFY_WEBHOOK` | URL that receives `{"text": "..."}` for every new order and sign-up. |
| `DATABASE_URL` | Postgres address. Vercel adds it when you connect the database. Locally use `FK_DATABASE_URL`. |
| `FK_SECRET` | Secret behind the daily visitor code. If empty, one is made and kept in the database. |
| `FK_LIMIT_ORDERS`, `FK_LIMIT_LEADS`, `FK_LIMIT_VOTES` | Requests allowed per visitor per hour. Defaults 8, 10 and 60. |
| `FK_LIMIT_STATUS` | Order-status checks per visitor per hour, from the app. Default 300. |
| `FK_TG_TOKEN` | Telegram bot token for sign-up alerts and the evening summary. |
| `FK_TG_CHAT` | Optional. The chat that gets the alerts; the admin page can find it for you instead. |
| `CRON_SECRET` | Optional. Vercel sends it with the daily summary call, so nobody else can trigger it. |
| `FK_D_LIMIT_JOIN` | Waiting-list sign-ups allowed per visitor per hour. Default 12. |

| `FK_M_RANGE_KM` | How far from a home its shops may be, in a straight line between the two PIN code areas. Default 6, which is about 8 km by road. |
| `FK_M_RIDER_KM` | How far from a rider's place the shops of an order may be for the rider to be offered it, in a straight line. Default 8. |
| `FK_M_DELIVERY_FEE`, `FK_M_EXTRA_SHOP_FEE`, `FK_M_FREE_OVER` | Delivery fee for one shop, extra for each more shop, and the basket value that makes delivery free. Defaults 30, 10 and 1599 (examples). |
| `FK_M_SHOP_FEE_PCT` | FrescoKart's share of a new shop's sales. Default 10 (example; each shop can have its own on the admin page). |
| `FK_M_FREE_DAYS` | Days a new shop pays no fee, counted from its first order. Default 30. Each shop can have its own on the admin page. |
| `FK_M_ANSWER_SECS` | How long a shop may leave an order unanswered before you get a Telegram. Default 120 seconds. |
| `FK_M_RIDER_TRIP`, `FK_M_RIDER_EXTRA` | Rider pay per trip and per extra pickup. Defaults 40 and 10 (examples). |
| `FK_M_LIMIT_ORDERS`, `FK_M_LIMIT_STATUS` | Marketplace orders and live-order checks per visitor per hour. Defaults 12 and 900. |

## Before you run ads

- Have a lawyer review `web/privacy.html`. It is a plain-language template. Update its cookies section if you add Meta Pixel, Google Ads or analytics.
- Prices and offers are worked out in the visitor's browser, and the server only checks that a basket is sensible. Confirm price and availability on WhatsApp for each order before it goes out.
- Back up the database now and then. Neon has its own backup and export tools, and the admin page can download every table as CSV.
