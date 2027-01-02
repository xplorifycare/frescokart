"""Reads a shop's price list, pasted from Excel or WhatsApp or typed by hand, into items for the app.

read(text, kind) answers with one row for each line: name, local name, section, unit, price, cuts and, when something
looks wrong, a note. Nothing is saved here: the admin page shows the rows, a person corrects them, and market.py saves.

Lines it understands, with or without a heading row:
  Ayala 240            Tomato 40/kg           Chilli powder 250g 90
  Mackerel, Ayala, kg, 240                    (cells from Excel, split by tabs or commas)
COMMON holds what Kerala shops usually sell, so "Mathi 160" becomes Sardine (Mathi) with its section and cuts. It has no
prices on purpose: every price comes from the shop.
"""
import csv
import re

UNIT_WORDS = {"kg": "kg", "kgs": "kg", "kilo": "kg", "kilogram": "kg", "കിലോ": "kg",
              "each": "each", "pc": "each", "pcs": "each", "piece": "each", "pieces": "each", "no": "each", "nos": "each", "number": "each", "എണ്ണം": "each",
              "pack": "pack", "packs": "pack", "packet": "pack", "packets": "pack", "pkt": "pack", "pkts": "pack", "box": "pack", "bottle": "pack", "tin": "pack", "tray": "pack", "jar": "pack", "can": "pack",
              "bunch": "bunch", "bunches": "bunch", "kettu": "bunch", "കെട്ട്": "bunch", "dozen": "dozen", "dz": "dozen"}
SIZE_WORDS = {"g": "g", "gm": "g", "gms": "g", "gr": "g", "gram": "g", "grams": "g", "ml": "ml", "l": "litre", "lt": "litre", "ltr": "litre", "ltrs": "litre",
              "litre": "litre", "litres": "litre", "liter": "litre", "liters": "litre"}
_WORDS = "|".join(sorted((re.escape(w) for w in list(UNIT_WORDS) + list(SIZE_WORDS)), key=len, reverse=True))
_NUM = r"\d[\d,]*(?:\.\d+)?"
_RS = r"(?:₹|rs\.?|inr)"
_END = r"(?![A-Za-z\u0D00-\u0D7F])"
RATE = re.compile(r"%s?\s*(%s)\s*(?:/-|/=|rs\.?)?\s*(?:/|\bper\b)\s*(1\s*)?(%s)%s" % (_RS, _NUM, _WORDS, _END), re.I)
SIZE = re.compile(r"(?<![\d.,/])(%s)\s*-?\s*(%s)%s\.?" % (_NUM, _WORDS, _END), re.I)
MARKED = re.compile(r"%s\s*(%s)(?:\s*/[-=])?|(?<![\d.,])(%s)\s*(?:/[-=]|rs\b\.?|rupees\b|₹)" % (_RS, _NUM, _NUM), re.I)
PRICE_CELL = re.compile(r"^\s*%s?\s*(%s)\s*(?:/[-=]|rs\.?)?\s*$" % (_RS, _NUM), re.I)
UNIT_CELL = re.compile(r"^\s*(?:per\s+)?(%s)\.?\s*$" % _WORDS, re.I)
SIZE_CELL = re.compile(r"^\s*(%s)\s*(%s)\.?\s*$" % (_NUM, _WORDS), re.I)
MALAYALAM = re.compile(r"[\u0D00-\u0D7F]")
MAX_LINES = 600

W, C, F = "Whole, cleaned", "Curry cut", "Fry cut"
# English name, Malayalam name, section, unit, cuts, other ways people write it
COMMON = {
    "fish": [
        ("Sardine", "Mathi", "Fish", "kg", [W, "Head off"], "chaala,chala,mathy,sardines,മത്തി,ചാള"),
        ("Mackerel", "Ayala", "Fish", "kg", [W, C, F], "aila,ayila,അയല"),
        ("Seer fish", "Neymeen", "Fish", "kg", [C, "Fry slices", W], "neimeen,nei meen,ney meen,ayakoora,king fish,kingfish,seer,നെയ്മീൻ"),
        ("Tuna", "Choora", "Fish", "kg", [C, "Steaks"], "chura,ചൂര"),
        ("Yellowfin tuna", "Kera", "Fish", "kg", [C, "Steaks"], "kera choora,kera meen,കേര"),
        ("Anchovy", "Netholi", "Fish", "kg", [W], "nethili,natholi,kozhuva,anchovies,നെത്തോലി,കൊഴുവ"),
        ("Pearl spot", "Karimeen", "Fish", "kg", [W, "Scored for fry"], "pearlspot,കരിമീൻ"),
        ("Pomfret", "Avoli", "Fish", "kg", [W, C, F], "aavoli,white pomfret,vella avoli,ആവോലി"),
        ("Black pomfret", "Karutha avoli", "Fish", "kg", [W, C, F], "karuthavoli"),
        ("Pink perch", "Kilimeen", "Fish", "kg", [W, "Head off"], "threadfin bream,puthiyapla,കിളിമീൻ"),
        ("Trevally", "Vatta", "Fish", "kg", [C, F], "parava,വറ്റ"),
        ("Red snapper", "Chemballi", "Fish", "kg", [C, F], "snapper,chempalli,ചെമ്പല്ലി"),
        ("Cobia", "Motha", "Fish", "kg", [C, "Fry slices"], "modha,മോത"),
        ("Barracuda", "Sheelavu", "Fish", "kg", [C, F], "cheelavu,ഷീലാവ്"),
        ("Sole fish", "Manthal", "Fish", "kg", [W], "nangu,sole,മാന്തൾ"),
        ("Ribbon fish", "Vaala", "Fish", "kg", [W, C], "vala,വാള"),
        ("Grouper", "Kalava", "Fish", "kg", [C, "Fillet"], "hamour,കലവ"),
        ("Shark", "Sravu", "Fish", "kg", [C], "sraavu,സ്രാവ്"),
        ("Ray fish", "Thirandi", "Fish", "kg", [C], "stingray,തിരണ്ടി"),
        ("Tilapia", "Thilopia", "Fish", "kg", [W, C, F], "tilopia,silopia"),
        ("Rohu", "Rohu", "Fish", "kg", [C, F], ""),
        ("Catla", "Catla", "Fish", "kg", [C, F], "katla"),
        ("Snakehead", "Varaal", "Fish", "kg", [W, C], "varal,bral,വരാൽ"),
        ("Prawns", "Chemmeen", "Prawns and squid", "kg", ["Cleaned and deveined", "Whole"], "prawn,konju,konchu,shrimp,ചെമ്മീൻ,കൊഞ്ച്"),
        ("Squid", "Koonthal", "Prawns and squid", "kg", ["Rings", "Cleaned, whole"], "kanava,koondhal,calamari,കൂന്തൾ,കണവ"),
        ("Crab", "Njandu", "Prawns and squid", "kg", ["Cleaned, halved", "Whole"], "njand,ഞണ്ട്"),
        ("Mussels", "Kallummakkaya", "Prawns and squid", "kg", ["With shell", "Meat only"], "kallumakkaya,kadukka,mussel,കല്ലുമ്മക്കായ"),
        ("Clam meat", "Kakka irachi", "Prawns and squid", "kg", [], "kakka,clam,clams,കക്ക"),
    ],
    "meat": [
        ("Chicken, curry cut", "Kozhi", "Chicken", "kg", ["Small pieces", "Large pieces"], "chicken,kozhi irachi,broiler,broiler chicken,chicken curry cut,കോഴി,ചിക്കൻ"),
        ("Chicken, boneless", "Kozhi", "Chicken", "kg", ["Cubes", "Strips"], "boneless chicken,chicken boneless"),
        ("Chicken, whole", "Kozhi", "Chicken", "kg", ["With skin", "Without skin"], "whole chicken,chicken whole,full chicken"),
        ("Chicken leg", "Kozhi kaal", "Chicken", "kg", [], "chicken legs,drumstick chicken,chicken drumstick"),
        ("Chicken breast", "Kozhi", "Chicken", "kg", [], "breast"),
        ("Chicken liver", "Kozhi karal", "Chicken", "kg", [], "liver chicken"),
        ("Country chicken", "Naadan kozhi", "Chicken", "kg", ["Small pieces", "Large pieces"], "nadan kozhi,nadan chicken,നാടൻ കോഴി"),
        ("Beef, curry cut", "Beef", "Beef", "kg", ["Small pieces", "Large pieces"], "beef,pothu,buff,beef curry cut,poth irachi,ബീഫ്,പോത്ത്"),
        ("Beef, boneless", "Beef", "Beef", "kg", ["Cubes", "Strips"], "boneless beef,beef boneless"),
        ("Mutton, curry cut", "Aadu", "Mutton", "kg", ["Small pieces", "Large pieces"], "mutton,aattirachi,attirachi,goat,mutton curry cut,മട്ടൻ,ആട്"),
        ("Mutton, boneless", "Aadu", "Mutton", "kg", ["Cubes"], "boneless mutton,mutton boneless"),
        ("Duck", "Tharavu", "Duck and quail", "kg", ["Small pieces", "Large pieces"], "താറാവ്"),
        ("Quail", "Kaada", "Duck and quail", "each", [], "kada,കാട"),
        ("Eggs", "Mutta", "Eggs", "each", [], "egg,kozhi mutta,മുട്ട"),
        ("Duck eggs", "Tharavu mutta", "Eggs", "each", [], "duck egg"),
        ("Quail eggs", "Kaada mutta", "Eggs", "each", [], "quail egg,kada mutta"),
    ],
    "veg": [
        ("Tomato", "Thakkali", "Vegetables", "kg", [], "tomatoes,തക്കാളി"),
        ("Onion", "Savala", "Vegetables", "kg", [], "onions,sabola,big onion,സവാള"),
        ("Shallots", "Cheriya ulli", "Vegetables", "kg", [], "small onion,ulli,kunjulli,chuvannulli,shallot,ചെറിയ ഉള്ളി,ഉള്ളി"),
        ("Potato", "Urulakkizhangu", "Vegetables", "kg", [], "potatoes,kizhangu,ഉരുളക്കിഴങ്ങ്"),
        ("Carrot", "Carrot", "Vegetables", "kg", [], "carrots,കാരറ്റ്"),
        ("Beetroot", "Beetroot", "Vegetables", "kg", [], "beet root,ബീറ്റ്റൂട്ട്"),
        ("Beans", "Beans", "Vegetables", "kg", [], "french beans,ബീൻസ്"),
        ("Long beans", "Achinga payar", "Vegetables", "kg", [], "payar,achinga,പയർ,അച്ചിങ്ങ"),
        ("Cabbage", "Cabbage", "Vegetables", "kg", [], "കാബേജ്"),
        ("Cauliflower", "Cauliflower", "Vegetables", "kg", [], ""),
        ("Brinjal", "Vazhuthananga", "Vegetables", "kg", [], "vazhuthana,vazhuthinanga,egg plant,വഴുതനങ്ങ"),
        ("Lady's finger", "Vendakka", "Vegetables", "kg", [], "vendaykka,okra,ladies finger,ladys finger,venda,വെണ്ടക്ക"),
        ("Drumstick", "Muringakka", "Vegetables", "kg", [], "muringakkai,muringa,മുരിങ്ങക്ക"),
        ("Bitter gourd", "Pavakka", "Vegetables", "kg", [], "pavakkai,kaipakka,പാവക്ക"),
        ("Snake gourd", "Padavalanga", "Vegetables", "kg", [], "padavalam,പടവലങ്ങ"),
        ("Ivy gourd", "Kovakka", "Vegetables", "kg", [], "kovakkai,കോവക്ക"),
        ("Ash gourd", "Kumbalanga", "Vegetables", "kg", [], "kumbalam,കുമ്പളങ്ങ"),
        ("Pumpkin", "Mathanga", "Vegetables", "kg", [], "mathan,മത്തങ്ങ"),
        ("Cucumber", "Vellarikka", "Vegetables", "kg", [], "vellari,salad cucumber,വെള്ളരിക്ക"),
        ("Yam", "Chena", "Vegetables", "kg", [], "elephant yam,ചേന"),
        ("Colocasia", "Chembu", "Vegetables", "kg", [], "taro,ചേമ്പ്"),
        ("Tapioca", "Kappa", "Vegetables", "kg", [], "cassava,maracheeni,കപ്പ"),
        ("Raw banana", "Pacha kaya", "Vegetables", "kg", [], "pachakkaya,vazhakka,nendran raw,പച്ചക്കായ"),
        ("Raw mango", "Pacha manga", "Vegetables", "kg", [], "manga,പച്ച മാങ്ങ,മാങ്ങ"),
        ("Green chilli", "Pacha mulaku", "Vegetables", "kg", [], "pachamulaku,green chili,green chilly,പച്ചമുളക്"),
        ("Ginger", "Inji", "Vegetables", "kg", [], "ഇഞ്ചി"),
        ("Garlic", "Veluthulli", "Vegetables", "kg", [], "vellulli,വെളുത്തുള്ളി"),
        ("Capsicum", "Capsicum", "Vegetables", "kg", [], ""),
        ("Lemon", "Cherunaranga", "Vegetables", "kg", [], "lime,naranga,ചെറുനാരങ്ങ"),
        ("Curry leaves", "Kariveppila", "Leaves", "bunch", [], "kariveppila,curry leaf,കറിവേപ്പില"),
        ("Coriander leaves", "Malli ila", "Leaves", "bunch", [], "mallila,malliyila,coriander leaf,മല്ലിയില"),
        ("Mint", "Pudina", "Leaves", "bunch", [], "puthina,mint leaves,പുതിന"),
        ("Spinach", "Cheera", "Leaves", "bunch", [], "red spinach,chuvanna cheera,ചീര"),
        ("Coconut", "Thenga", "Fruits and coconut", "each", [], "nalikeram,തേങ്ങ,നാളികേരം"),
        ("Nendran banana", "Ethappazham", "Fruits and coconut", "kg", [], "nendran,ethakka,ethapazham,nenthrapazham,ഏത്തപ്പഴം,നേന്ത്രപ്പഴം"),
        ("Small banana", "Njalipoovan", "Fruits and coconut", "kg", [], "poovan,njali poovan,poovan pazham,ഞാലിപ്പൂവൻ"),
        ("Papaya", "Omakka", "Fruits and coconut", "kg", [], "pappaya,kappalanga,പപ്പായ"),
        ("Pineapple", "Kaithachakka", "Fruits and coconut", "kg", [], "കൈതച്ചക്ക"),
        ("Watermelon", "Thannimathan", "Fruits and coconut", "kg", [], "water melon,തണ്ണിമത്തൻ"),
        ("Apple", "Apple", "Fruits and coconut", "kg", [], "apples,ആപ്പിൾ"),
        ("Orange", "Orange", "Fruits and coconut", "kg", [], "oranges,ഓറഞ്ച്"),
        ("Grapes", "Munthiri", "Fruits and coconut", "kg", [], "മുന്തിരി"),
        ("Pomegranate", "Mathalam", "Fruits and coconut", "kg", [], "anar,മാതളം"),
        ("Ripe mango", "Mampazham", "Fruits and coconut", "kg", [], "mango,mangoes,മാമ്പഴം"),
    ],
    "grocery": [
        ("Matta rice", "Kuthari", "Rice and oil", "kg", [], "rose matta,palakkadan matta,കുത്തരി"),
        ("White rice", "Vellari", "Rice and oil", "kg", [], "ponni rice,pacha ari"),
        ("Coconut oil", "Velichenna", "Rice and oil", "pack", [], "വെളിച്ചെണ്ണ"),
        ("Sunflower oil", "Sunflower oil", "Rice and oil", "pack", [], ""),
        ("Wheat flour", "Atta", "Rice and oil", "pack", [], "aatta,gothambu podi,ആട്ട"),
        ("Rice powder", "Ari podi", "Rice and oil", "pack", [], "aripodi,puttu podi,അരിപ്പൊടി"),
        ("Sugar", "Panchasara", "Everyday", "kg", [], "പഞ്ചസാര"),
        ("Salt", "Uppu", "Everyday", "pack", [], "ഉപ്പ്"),
        ("Tea powder", "Chaya podi", "Everyday", "pack", [], "tea,chayapodi,ചായപ്പൊടി"),
        ("Coffee powder", "Kaappi podi", "Everyday", "pack", [], "coffee,kappi podi,കാപ്പിപ്പൊടി"),
        ("Green gram", "Cherupayar", "Everyday", "kg", [], "cheru payar,moong,ചെറുപയർ"),
        ("Chickpeas", "Kadala", "Everyday", "kg", [], "black chana,kadala,കടല"),
        ("Toor dal", "Thuvara parippu", "Everyday", "kg", [], "parippu,thuvaraparippu,പരിപ്പ്"),
        ("Urad dal", "Uzhunnu", "Everyday", "kg", [], "uzhunnu parippu,ഉഴുന്ന്"),
        ("Tamarind", "Puli", "Masalas", "pack", [], "valan puli,പുളി"),
        ("Chilli powder", "Mulaku podi", "Masalas", "pack", [], "mulakupodi,chili powder,മുളകുപൊടി"),
        ("Turmeric powder", "Manjal podi", "Masalas", "pack", [], "manjalpodi,turmeric,മഞ്ഞൾപ്പൊടി"),
        ("Coriander powder", "Malli podi", "Masalas", "pack", [], "mallipodi,മല്ലിപ്പൊടി"),
        ("Fish masala", "Meen masala", "Masalas", "pack", [], ""),
        ("Chicken masala", "Chicken masala", "Masalas", "pack", [], ""),
        ("Sambar powder", "Sambar podi", "Masalas", "pack", [], "sambar powder"),
        ("Mustard", "Kaduku", "Masalas", "pack", [], "mustard seeds,കടുക്"),
        ("Milk", "Paal", "Milk and bread", "pack", [], "പാൽ"),
        ("Curd", "Thairu", "Milk and bread", "pack", [], "തൈര്"),
        ("Bread", "Bread", "Milk and bread", "pack", [], ""),
    ],
}
SECTIONS = {
    "fish": ((r"prawn|chemmeen|konj|shrimp|squid|koonthal|kanava|crab|njandu|mussel|clam|kakka|lobster", "Prawns and squid"), (r"dry|dried|unakka", "Dried fish"), (r"", "Fish")),
    "meat": ((r"egg|mutta", "Eggs"), (r"duck|quail|tharavu|kaada", "Duck and quail"), (r"mutton|goat|aadu", "Mutton"), (r"beef|pothu|buff", "Beef"), (r"chicken|kozhi", "Chicken"), (r"", "More")),
    "veg": ((r"leaves|leaf|\bila\b|cheera|spinach|mint|pudina", "Leaves"), (r"apple|orange|grape|mango\b|melon|banana|pazham|papaya|guava|kiwi|dates|rambutan|dragon|litchi|lychee|sapota|chikku|coconut|thenga|fruit|berry|plum|pear\b", "Fruits and coconut"), (r"", "Vegetables")),
    "grocery": (
        (r"soap|detergent|shampoo|paste\b.*tooth|tooth|colgate|surf|ariel|vim\b|harpic|lizol|dettol|cleaner|floor|dish ?wash|diaper|pad\b|sanitary|tissue|broom|agarbathi|candle|hair|face|cream\b.*(face|skin)", "Home and care"),
        (r"masala|podi\b|powder|pepper|cardamom|clove|cumin|jeera|mustard|tamarind|spice|asafoetida|kayam|pickle|achar", "Masalas"),
        (r"rice|\bari\b|\batta\b|maida|\brava\b|flour|\boil\b|ghee|basmati|aata", "Rice and oil"),
        (r"milk|curd|butter|paneer|cheese|bread|bun\b|yogh?urt", "Milk and bread"),
        (r"biscuit|cookie|chips|mixture|snack|chocolate|cake|murukku|noodle|maggi|rusk|candy|toffee", "Snacks"),
        (r"juice|cola|soda|drink|water\b|pepsi|sprite|horlicks|boost|bournvita|squash", "Drinks"),
        (r"", "Everyday")),
}
HEADS = (("local", r"malayalam|local|മലയാളം"), ("sell", r"sell|sale|our price|offer price|\bsp\b"), ("price", r"price|rate|amount|^rs\b|₹|വില"), ("mrp", r"\bmrp\b"),
         ("section", r"section|category|group|department"), ("cuts", r"\bcuts?\b"), ("unit", r"unit|uom|^per$|pack|size|qty|quantity|weight"),
         ("name", r"item|name|product|description|particular|english|സാധനം"))
SIZE_ADJ = re.compile(r"^(?:(small|medium|big|large|cheriya|valiya)\s+(.+)|(.+?)[\s,]+(small|medium|big|large))$", re.I)


def key(s):
    """Two spellings of one name should meet: "Aayala " and "ayala", "Lady's finger" and "ladys finger"."""
    s = re.sub(r"[^a-z0-9\u0D00-\u0D7F]+", "", (s or "").lower())
    return re.sub(r"([a-z])\1+", r"\1", s)


_BY_KEY = {}
for _kind, _rows in COMMON.items():
    for _r in _rows:
        for _w in [_r[0], _r[1]] + _r[5].split(","):
            if _w:
                _BY_KEY.setdefault((_kind, key(_w)), _r)


def known(name, kind):
    """The common item behind a name as typed, and the size word that came with it ("Ayala big")."""
    hit = _BY_KEY.get((kind, key(name)))
    if hit:
        return hit, ""
    m = SIZE_ADJ.match(name.strip())
    if m:
        word, rest = (m.group(1), m.group(2)) if m.group(1) else (m.group(4), m.group(3))
        hit = _BY_KEY.get((kind, key(rest)))
        if hit:
            return hit, {"cheriya": "small", "valiya": "big"}.get(word.lower(), word.lower())
    return None, ""


def section_for(name, kind):
    for pattern, section in SECTIONS[kind]:
        if re.search(pattern, name, re.I):
            return section
    return "More"


def _float(s):
    return float(s.replace(",", ""))


def _shelf(s, kind):
    """A section from the shop's own sheet, in our words when it is one of ours."""
    s = _tidy(s)
    if kind == "veg":
        return {"fruit": "Fruits and coconut", "fruits": "Fruits and coconut", "vegetable": "Vegetables", "leaf": "Leaves"}.get(s.lower(), s)
    return s


def _tidy(s):
    s = re.sub(r"\s+", " ", s or "").strip(" \t-–—:;,.*•=|/()[]")
    if re.search(r"[A-Za-z]", s):
        letters = re.sub(r"[^A-Za-z]", "", s)
        if len(letters) > 3 and letters.isupper():
            s = s.title()
        s = s[:1].upper() + s[1:]
    return s


def _cells(line, comma=True):
    if "\t" in line:
        return [c.strip() for c in line.split("\t")]
    if "|" in line or ";" in line:
        return [c.strip() for c in re.split(r"[|;]", line)]
    if comma and "," in line:
        if '"' in line:
            return [c.strip() for c in next(csv.reader([line]))]
        return [c.strip() for c in re.split(r"(?<!\d),|,(?!\d{2,3}(?!\d))", line)]  # not the comma inside 1,080
    return [line.strip()]


def _heading(cells):
    """Which column is which, if this row is the heading of a table."""
    if len([c for c in cells if c]) < 2 or any(PRICE_CELL.match(c) for c in cells if c):
        return None
    found = {}
    for i, c in enumerate(cells):
        for what, pattern in HEADS:
            if what not in found and c and re.search(pattern, c, re.I):
                found[what] = i
                break
    for better in ("sell", "price", "mrp"):
        if better in found:
            found["price"] = found[better]
            break
    return found if "name" in found and "price" in found else None


def _measure(size, unit, kind):
    """(unit, words to add to the name): 1 kg of fish sells by weight, 250 g of chilli powder is a pack."""
    if size:
        n, word = size
        w = word.lower()
        shown = ("%g" % n)
        if w in SIZE_WORDS:
            return "pack", "%s %s" % (shown, SIZE_WORDS[w])
        u = UNIT_WORDS[w]
        if u == "kg":
            return ("kg", "") if n == 1 and kind != "grocery" else ("pack", shown + " kg")
        if u == "dozen":
            return "pack", "%g" % (12 * n)
        if u == "each":
            return ("each", "") if n == 1 else ("pack", shown)
        return u, ""
    if unit:
        u = UNIT_WORDS.get(unit.lower())
        if u == "dozen":
            return "pack", "12"
        if u:
            return u, ""
    return None, ""


CUT_END = re.compile(r"^(.+?)[\s,/(-]+((?:curry|biriyani|biryani|fry|small|medium|big)\s+(?:cut|slices?|pieces?)|steaks?|slices?|fillets?|cleaned|whole)\)?$", re.I)


def _row(line, kind, name, price, local="", section="", size=None, unit="", cuts=None, note=""):
    name, local = _tidy(name), _tidy(local)
    hit, adj = known(name, kind)
    m = None if hit or cuts else CUT_END.match(name)
    if m and known(m.group(1), kind)[0]:  # "Neymeen curry cut": the fish we know, sold that one way
        name, cuts = m.group(1), [m.group(2)[0].upper() + m.group(2)[1:].lower()]
        hit, adj = known(name, kind)
    if not hit and local:
        hit, adj = known(local, kind)[0], ""
        keep = True
    else:
        keep = False
    u, extra = _measure(size, unit, kind)
    if hit:
        if not keep and (not local or key(local) == key(hit[0])):  # also when the two names came the other way round
            name, local = hit[0], hit[1]
            if adj:
                name += ", " + adj
        section = section or hit[2]
        cuts = cuts if cuts else list(hit[4])
        u = u or hit[3]
    u = u or ("pack" if kind == "grocery" else "kg")
    if extra and extra.lower() not in name.lower():
        name = "%s, %s" % (name, extra)
    if u != "kg" and cuts:  # cuts are for what is weighed out
        cuts = []
    if not name:
        note = "No name found"
    elif price is None:
        note = "No price found"
    elif not 1 <= price <= 50000:
        note = "Check this price"
    elif u == "kg" and price < 10:
        note = note or "Low for a kilo: check"
    return {"name": name[:60], "local": "" if key(local) == key(name) else local[:60], "section": (_shelf(section, kind) or section_for(name + " " + local, kind))[:40], "unit": u,
            "price": None if price is None else round(price, 2), "cuts": [c[:40] for c in (cuts or [])][:6], "note": note, "line": line.strip()[:120]}


def _free(line, kind):
    """One line of plain writing: a name, perhaps a size, and a price."""
    s = re.sub(r"^\s*(?:\d{1,3}\s*[.)]\s+|[-*•–]\s*)", "", line)
    local = ""
    m = re.search(r"\(([^()]{2,40})\)", s)
    if m and not SIZE.search(m.group(1)) and not PRICE_CELL.match(m.group(1)):
        local, s = m.group(1), s[:m.start()] + " " + s[m.end():]
    price, size, unit, note = None, None, "", ""
    m = RATE.search(s)
    if m:
        price, unit = _float(m.group(1)), m.group(3)
        if unit.lower() in SIZE_WORDS:
            size, unit = (1, unit), ""
        s = s[:m.start()] + " " + s[m.end():]
    m = SIZE.search(s)
    if m:
        left = s[:m.start()] + " " + s[m.end():]
        if price is None and m.group(2).lower() in UNIT_WORDS and not re.search(r"(?<![A-Za-z\d])\d", left):
            price, unit = _float(m.group(1)), m.group(2)  # "Kera 380 kg" with no other number: that is the price
        else:
            size = (_float(m.group(1)), m.group(2))
        s = left
    if price is None:
        m = MARKED.search(s)
        if m:
            price = _float(m.group(1) or m.group(2))
            s = s[:m.start()] + " " + s[m.end():]
    if price is None:
        nums = list(re.finditer(r"(?<![\w.,])%s(?![\w%%])" % _NUM, s))
        if nums:
            m = nums[-1]
            price = _float(m.group(0))
            s = s[:m.start()] + " " + s[m.end():]
            if len(nums) > 1:
                note = "Two numbers here: check the price"
                if kind != "grocery":
                    s = re.sub(r"(?<![\w.,])%s\s*$" % _NUM, "", s.strip())
    if not unit and not size:
        m = re.search(r"(?:\b(?:per|a)\s+)?(?<![A-Za-z\u0D00-\u0D7F])(%s)%s\.?\s*$" % ("|".join(re.escape(w) for w in UNIT_WORDS), _END), s.strip(" -–:,"), re.I)
        if m and len(s.strip(" -–:,")) > len(m.group(0)):
            unit, s = m.group(1), s.strip(" -–:,")[:m.start()]
    elif unit and re.search(r"\bper\s*$", s):
        s = re.sub(r"\bper\s*$", "", s)
    if not local and MALAYALAM.search(s) and re.search(r"[A-Za-z]{3}", s):  # "Ayala അയല"
        local = " ".join(w for w in s.split() if MALAYALAM.search(w))
        s = " ".join(w for w in s.split() if not MALAYALAM.search(w))
    return _row(line, kind, s, price, local=local, size=size, unit=unit, note=note)


def _table(line, cells, head, kind):
    def at(what):
        i = head.get(what)
        return cells[i] if i is not None and i < len(cells) else ""
    price = None
    m = RATE.search(at("price")) or PRICE_CELL.match(at("price"))
    unit, size = "", None
    if m:
        price = _float(m.group(1))
        if m.re is RATE and m.group(3).lower() in UNIT_WORDS:
            unit = m.group(3)
    if price == 0:
        price = None
    u = at("unit")
    if SIZE_CELL.match(u):
        m = SIZE_CELL.match(u)
        size = (_float(m.group(1)), m.group(2))
    elif UNIT_CELL.match(u):
        unit = UNIT_CELL.match(u).group(1)
    name = at("name")
    if not size:
        m = SIZE.search(name)
        if m and not (unit and UNIT_WORDS.get(m.group(2).lower()) == "kg" and _float(m.group(1)) == 1):
            size, name = (_float(m.group(1)), m.group(2)), name[:m.start()] + " " + name[m.end():]
    row = _row(line, kind, name, price, local=at("local"), section=at("section"), size=size, unit=unit,
               cuts=[_tidy(c) for c in re.split(r"[/;+]|,\s", at("cuts")) if _tidy(c)])
    m = PRICE_CELL.match(at("mrp")) if head.get("mrp") != head.get("price") else None
    if m and 1 <= _float(m.group(1)) <= 50000:
        row["mrp"] = round(_float(m.group(1)), 2)
        if price and price > row["mrp"]:
            row["note"] = row["note"] or "More than the MRP"
    return row


def _guess(line, cells, kind):
    """A table without a heading: tell the cells apart by what is in them."""
    cells = [c for c in cells if c]
    if len(cells) >= 3 and re.fullmatch(r"\d{1,3}[.)]?", cells[0]) and any(PRICE_CELL.match(c) or RATE.search(c) for c in cells[1:]):
        cells = cells[1:]
    texts, nums, unit, size, price, note = [], [], "", None, None, ""
    for c in cells:
        if PRICE_CELL.match(c):
            nums.append(_float(PRICE_CELL.match(c).group(1)))
        elif SIZE_CELL.match(c):
            m = SIZE_CELL.match(c)
            size = (_float(m.group(1)), m.group(2))
        elif UNIT_CELL.match(c):
            unit = UNIT_CELL.match(c).group(1)
        elif RATE.fullmatch(c.strip()):
            m = RATE.fullmatch(c.strip())
            price, unit = _float(m.group(1)), m.group(3)
        else:
            texts.append(c)
    if price is None and nums:
        price = nums[-1]
        if len(nums) > 1:
            note = "Two numbers here: check the price"
    if not texts or price is None:
        return _free(" ".join(cells), kind)
    name, local, section = texts[0], "", ""
    sections = {s.lower() for _, s in SECTIONS[kind]} | {"fruits", "vegetable", "fruit", "leaves", "masala", "spices", "grocery", "groceries", "meat", "fish"}
    for t in texts[1:]:
        if t.lower() in sections and not section:
            section = t
        elif not local:
            local = t
        elif not section:
            section = t
    if not size:
        m = SIZE.search(name)
        if m:
            size, name = (_float(m.group(1)), m.group(2)), name[:m.start()] + " " + name[m.end():]
    return _row(line, kind, name, price, local=local, section=section, size=size, unit=unit, note=note)


def read(text, kind):
    """(rows, how many lines were left out because the list is too long, the lines passed over because they have no number)"""
    lines = [x for x in (text or "").replace("\r", "\n").split("\n") if x.strip()]
    left, lines = max(0, len(lines) - MAX_LINES), lines[:MAX_LINES]
    head, rows, seen, passed = None, [], {}, []
    for line in lines:
        cells = _cells(line)
        if head is None and not rows:
            head = _heading(cells)
            if head:
                continue
        if head and len(cells) > 1:
            r = _table(line, cells, head, kind)
        elif len([c for c in cells if c]) > 1:
            r = _guess(line, cells, kind)
        else:
            r = _free(line, kind)
        if not re.search(r"\d", line) and r["price"] is None and not (head and len(cells) > 1):
            if not known(r["name"], kind)[0]:  # a title such as "Today's price list"; an item we know stays, to get its price
                passed.append(_tidy(line)[:60])
                continue
        k = (key(r["name"]), r["unit"])
        if r["name"] and k in seen:
            r["note"] = r["note"] or "Twice in this list"
        seen[k] = True
        rows.append(r)
    return rows, left, passed


def common(kind):
    """Every common item of this kind, without a price, to fill in at the shop."""
    return [{"name": r[0], "local": "" if r[0] == r[1] else r[1], "section": r[2], "unit": r[3], "price": None, "cuts": list(r[4]), "note": "", "line": ""} for r in COMMON[kind]]
