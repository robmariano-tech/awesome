"""Build HYROBX Lisbon financial model (openpyxl, live formulas, yellow = input).

Run:  python3 lisbon/model/build_model.py  -> lisbon/HYROBX-Lisbon-financial-model.xlsx
"""
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule
from openpyxl.utils import get_column_letter as L

OUT = Path(__file__).resolve().parents[1] / "HYROBX-Lisbon-financial-model.xlsx"

DARK = "0E0D0C"; RED = "E0301E"
YEL = PatternFill("solid", fgColor="FFF2B3")
HEAD = PatternFill("solid", fgColor=DARK)
TOT = PatternFill("solid", fgColor="FBE1DC")
WH = Font(color="FFFFFF", bold=True)
B = Font(bold=True)
TITLE = Font(bold=True, size=16, color=RED)
NOTE = Font(italic=True, size=9, color="666666")
thin = Side(style="thin", color="CCCCCC")
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
EUR = '€#,##0;[Red]-€#,##0'
EUR2 = '€#,##0.00'
PCT = '0%'
NUM = '#,##0'

KEYS = ["A", "B", "C", "D", "E", "F", "G"]
SC = ["C", "D", "E", "F", "G", "H", "I"]          # scenario columns on Scenarios / Compare
LASTC = SC[-1]
N = len(KEYS)

wb = Workbook()

def hdr(ws, row, labels, col=1):
    for i, t in enumerate(labels):
        c = ws.cell(row=row, column=col + i, value=t)
        c.fill = HEAD; c.font = WH; c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

def inp(c, fmt=None):
    c.fill = YEL; c.border = BOX
    if fmt: c.number_format = fmt

def widths(ws, w):
    for i, x in enumerate(w, 1):
        ws.column_dimensions[L(i)].width = x

# ---------------------------------------------------------------- Guide
g = wb.active; g.title = "Guide"
widths(g, [3, 115])
g["B2"] = "HYROBX Lisbon — Financial model (planning version)"; g["B2"].font = TITLE
lines = [
    "PERFORMANCE · FLOW · MIND. Lisbon first, Berlin next.",
    "",
    "HOW TO USE",
    "1. Yellow cells are inputs. Change them; everything else recalculates.",
    "2. 'Pricing' = membership prices, plan mix, VAT, founding offer, growth, churn, coach bonus.",
    "3. 'Scenarios' = the 5 space options (A–E): rent, size, sharing, classes, coach pay, monthly costs.",
    "   E = the shared-hub proposal from the Pilates partner (Dec 2026): ~300 m², 50/50 shared costs, separate companies.",
    "   F = TOGETHER, 2 rooms: your hybrid red-light hot room with turf + her Reformer room; shared reception, showers, costs 50/50.",
    "   G = LEAN alone: own ~160 m² space, one convertible red-light hot room, self check-in, no reception.",
    "4. 'Capex' = fit-out and equipment, Lean vs Premium. A–D are scaled by size; E uses the partner proposal's shared works.",
    "5. 'Dashboard' = pick a scenario and fit-out level; key numbers, break-even and payback.",
    "6. 'Monthly' = 36-month plan for the chosen scenario. 'Compare' = all options side by side.",
    "",
    "IMPORTANT",
    "• Planning estimates (Dec 2026), not quotes and not a confirmed investment.",
    "• Membership prices INCLUDE 23% VAT; the model uses net revenue (price ÷ 1.23).",
    "• Coaches: base pay per class + bonus per class when average class fill reaches the target (Pricing).",
    "• Profit is before tax and depreciation. Owner salary is 0 unless set in Scenarios (e.g. minimum wage + social security).",
    "• Sources: lisbon/01 competitor scan, lisbon/04–06 locations, costs and partner notes.",
]
for i, t in enumerate(lines, 4):
    g.cell(row=i, column=2, value=t)
    if t in ("HOW TO USE", "IMPORTANT"): g.cell(row=i, column=2).font = B

# ---------------------------------------------------------------- Pricing
p = wb.create_sheet("Pricing")
widths(p, [3, 46, 14, 14, 14, 52])
p["B2"] = "Pricing, mix and member growth"; p["B2"].font = TITLE
hdr(p, 4, ["Membership plan", "Price / month (incl. VAT)", "Mix of members", "Weighted"], col=2)
plans = [("4 classes / month", 79, .20), ("8 classes / month", 125, .35),
         ("12 classes / month", 149, .20), ("Unlimited", 169, .25)]
for i, (n, pr, mx) in enumerate(plans, 5):
    p.cell(row=i, column=2, value=n)
    inp(p.cell(row=i, column=3, value=pr), EUR)
    inp(p.cell(row=i, column=4, value=mx), PCT)
    p.cell(row=i, column=5, value=f"=C{i}*D{i}").number_format = EUR2
p["B9"] = "Mix total (must be 100%)"; p["D9"] = "=SUM(D5:D8)"; p["D9"].number_format = PCT; p["B9"].font = B
p["B10"] = "Average membership price (incl. VAT)"; p["E10"] = "=SUMPRODUCT(C5:C8,D5:D8)"; p["E10"].number_format = EUR2; p["B10"].font = B
p["B11"] = "Net average membership (after VAT)"; p["E11"] = "=E10/(1+C12)"; p["E11"].number_format = EUR2; p["B11"].font = B
for r in (10, 11): p.cell(row=r, column=5).fill = TOT
p.conditional_formatting.add("D9", CellIsRule(operator="notEqual", formula=["1"], fill=PatternFill("solid", fgColor="F4B6B6")))
rows = [
    (12, "VAT on memberships", .23, PCT, "Portugal standard rate; prices above include it"),
    (13, "Card / payment fees (% of revenue)", .025, PCT, "Stripe / booking-app payment fees"),
    (14, "Extra revenue per member / month (incl. VAT)", 15, EUR, "PT, red-light, workshops, HYROX prep, retail"),
    (15, "Drop-ins + class packs + ClassPass / month (incl. VAT)", 600, EUR, "Non-member income"),
    (16, "Corporate deals / month (incl. VAT)", 0, EUR, "e.g. 1 company at €600 = 600"),
    (18, "Founding members (pre-sale)", 100, NUM, "First 100 get the founding price"),
    (19, "Founding discount", .20, PCT, "Locked for the months below"),
    (20, "Founding price locked for (months)", 12, NUM, ""),
    (21, "Members on opening day (sold in pre-sale)", 60, NUM, "Founding members paid before doors open"),
    (23, "New members / month — year 1", 15, NUM, "Net of trials that don't convert"),
    (24, "New members / month — year 2", 10, NUM, ""),
    (25, "New members / month — year 3", 8, NUM, ""),
    (26, "Monthly churn (members who leave)", .04, PCT, "Boutique studios: 3–6% / month"),
    (29, "Average class fill at maturity (for capacity)", .75, PCT, "Partner plan: 40% at start, 60% from month 7"),
    (30, "Visits per member per week", 2.2, '0.0', ""),
    (32, "Coach bonus per class when fill ≥ target", 5, EUR, "Base pay + occupancy bonus (agreed idea, Dec 2026)"),
    (33, "Fill target for coach bonus", .60, PCT, ""),
]
for r, n, v, f, note in rows:
    p.cell(row=r, column=2, value=n)
    inp(p.cell(row=r, column=3, value=v), f)
    p.cell(row=r, column=6, value=note).font = NOTE
p["B28"] = "Spots per class are set per scenario (Scenarios row 24)."; p["B28"].font = NOTE

# ---------------------------------------------------------------- Scenarios
s = wb.create_sheet("Scenarios")
widths(s, [3, 48] + [18] * N + [46])
s["B2"] = "The space options"; s["B2"].font = TITLE
hdr(s, 4, [""] + KEYS + ["Notes"], col=2)
NC = 3 + N  # notes column
srows = [
    (5, "Option", ["100 m² shared", "Lapa 150 m², shared", "100 m² alone", "~200 m² alone",
                   "Shared hub ~300 m² (partner proposal)", "TOGETHER: 2 rooms — your hybrid hot room + her Reformer room",
                   "LEAN alone: ~160 m², 1 hot room"], None, ""),
    (6, "Example listing", ["(Lapa 130 m² €1,000 — rejected, damp)", "R. Sant'Ana à Lapa", "Av. Infante Santo",
                            "LX Factory / Almirante Reis", "Paço de Arcos / Marvila / Beato",
                            "Paço de Arcos / Marvila / Beato (~€10/m²)", "Algés / Marvila / Linda-a-Velha"], None, "see lisbon/05, 06, 08"),
    (7, "Size (m²) — total space", [100, 150, 100, 200, 300, 300, 160], NUM, ""),
    (8, "Total rent / month", [1000, 1350, 1250, 3000, 3000, 3000, 1800], EUR, "Asking rent; E = partner budget"),
    (9, "Partner pays share of space", [.5, .5, 0, 0, .5, .5, 0], PCT, "Rent, utilities and shared fit-out"),
    (10, "HYROBX classes / week", [25, 30, 40, 50, 40, 40, 40], NUM, "E: own 90 m² room; F/G: one 120–130 m² hybrid hot room"),
    (11, "Classes / week coached by Rob (unpaid)", [8, 8, 8, 8, 8, 8, 8], NUM, "Set 0 if all coaches are paid"),
    (12, "Coach base pay per class", [28, 28, 28, 28, 28, 22, 22], EUR, "F/G: hiring mix (interns + part-time contract), see lisbon/07"),
    (13, "Utilities €/m² / month (energy, water, internet)", [5, 5, 5, 5, 2.27, 2.67, 4], EUR2, "E: €680 total; F: €800 total (heat in your room); G: €640"),
    (14, "Insurance (own)", [60, 60, 100, 120, 60, 60, 100], EUR, ""),
    (15, "Booking software + app (own)", [120, 120, 150, 180, 120, 120, 150], EUR, "G: incl. self check-in / door access"),
    (16, "Accountant (own)", [150, 150, 200, 250, 150, 150, 200], EUR, ""),
    (17, "Cleaning + towels", [200, 200, 350, 500, 250, 250, 350], EUR, "E/F: your 50% of €500"),
    (18, "Marketing (ads, content)", [600, 600, 900, 1000, 750, 750, 900], EUR, "E/F: €600 own + €150 shared"),
    (19, "Music licence", [40, 40, 60, 70, 40, 40, 60], EUR, ""),
    (20, "Maintenance / security", [100, 100, 150, 200, 140, 140, 150], EUR, "E/F: your 50% of €280"),
    (21, "Other / contingency", [30, 30, 90, 80, 100, 100, 90], EUR, "E/F: your 50% of €200"),
    (22, "Reception / manager", [0, 0, 0, 1800, 700, 700, 0], EUR, "E/F: your 50% of €1,400; G: self check-in"),
    (23, "Owner salary (optional)", [0, 0, 0, 0, 0, 0, 0], EUR, "Gerente on min. wage ≈ €1,330 with TSU (lisbon/07)"),
    (24, "Spots per class", [14, 14, 14, 16, 14, 16, 16], NUM, "E: 90 m² room; F/G: 120–130 m² room"),
    (25, "Other income / month (net)", [0, 0, 0, 0, 700, 0, 300], EUR,
     "E: Hot Pilates result share (her proposal); F: none (two separate businesses); G: off-peak room hire / PT"),
]
for r, n, vals, f, note in srows:
    s.cell(row=r, column=2, value=n)
    for j, v in enumerate(vals):
        inp(s.cell(row=r, column=3 + j, value=v), f)
    s.cell(row=r, column=NC, value=note).font = NOTE
calc = [
    (27, "Your rent", "={c}8*(1-{c}9)", EUR),
    (28, "Your utilities", "={c}13*{c}7*(1-{c}9)", EUR),
    (29, "Other fixed costs", "=SUM({c}14:{c}23)", EUR),
    (30, "FIXED COSTS / month", "=SUM({c}27:{c}29)", EUR),
    (31, "Paid classes / month", "=MAX(0,{c}10-{c}11)*52/12", NUM),
    (32, "Coach costs / month (at target fill, incl. bonus)", "={c}31*({c}12+Pricing!$C$32)", EUR),
    (33, "TOTAL COSTS / month (before card fees)", "={c}30+{c}32", EUR),
    (34, "Max members (capacity)", "=ROUND({c}10*{c}24*Pricing!$C$29/Pricing!$C$30,0)", NUM),
]
for r, n, f, fmt in calc:
    s.cell(row=r, column=2, value=n).font = B
    for c in SC:
        cell = s[f"{c}{r}"]; cell.value = f.format(c=c); cell.number_format = fmt
        if r in (30, 33): cell.fill = TOT; cell.font = B

# ---------------------------------------------------------------- Capex
x = wb.create_sheet("Capex")
widths(x, [3, 50, 11, 11, 9, 9] + [11] * (2 * N))
x["B2"] = "Fit-out + equipment (one-off) — your share"; x["B2"].font = TITLE
x["B3"] = ("Options A–D: base prices for a 100 m² room, scaled by size and split with the partner when shared. "
           "Option E: see the block below (partner proposal).")
x["B3"].font = NOTE
lab = []
for k in KEYS: lab += [f"{k} Lean", f"{k} Prem."]
hdr(x, 5, ["Item", "Lean (100 m²)", "Premium (100 m²)", "Scale", "Shared?"] + lab, col=2)
items = [
    ("Deposit / guarantee (months of rent)", 2, 3, "rent", "yes"),
    ("Licences, architect, project", 2500, 5000, "fixed", "yes"),
    ("Light works: paint, acoustic, electrics, lighting", 8000, 12000, "area", "yes"),
    ("Ventilation / climate + dehumidifying", 6000, 12000, "area", "yes"),
    ("Infrared heat panels", 5000, 10000, "area", "yes"),
    ("Red-light panels", 2000, 6000, "fixed", "yes"),
    ("Floors: turf + premium Flow floor", 5000, 10000, "area", "yes"),
    ("Performance kit: rig + rings, sleds, KB/DB, SkiErg/rower", 15000, 25000, "kit", "no"),
    ("Curved treadmills (0 = outdoor running instead)", 0, 0, "fixed", "no"),
    ("Flow / Mind kit: mats, blocks, bolsters", 1500, 3000, "fixed", "no"),
    ("AV: projector, sound, lighting scenes", 5000, 10000, "fixed", "yes"),
    ("Motorised curtains", 2000, 5000, "area", "yes"),
    ("WC / changing / shower", 8000, 20000, "changing", "yes"),
    ("Brand, website, booking set-up, photos", 3000, 7000, "fixed", "no"),
    ("Pre-launch marketing (founding 100)", 2000, 5000, "fixed", "no"),
    ("Contingency (% of the above)", .10, .10, "pct", "no"),
]
dv_scale = DataValidation(type="list", formula1='"area,kit,changing,fixed,rent,pct"', allow_blank=False)
dv_sh = DataValidation(type="list", formula1='"yes,no"', allow_blank=False)
x.add_data_validation(dv_scale); x.add_data_validation(dv_sh)
first = 6
last = first + len(items) - 1
for i, (n, l, pm, sc_, sh) in enumerate(items):
    r = first + i
    x.cell(row=r, column=2, value=n)
    fmt = PCT if sc_ == "pct" else (NUM if sc_ == "rent" else EUR)
    inp(x.cell(row=r, column=3, value=l), fmt); inp(x.cell(row=r, column=4, value=pm), fmt)
    inp(x.cell(row=r, column=5, value=sc_)); inp(x.cell(row=r, column=6, value=sh))
    dv_scale.add(x.cell(row=r, column=5)); dv_sh.add(x.cell(row=r, column=6))
    for k, scol in enumerate(SC[:4]):        # A–D use the generic method
        for lvl in (0, 1):
            col = 7 + k * 2 + lvl
            base = f"${'C' if lvl == 0 else 'D'}{r}"
            m2 = f"Scenarios!{scol}$7"; rent = f"Scenarios!{scol}$8"; part = f"Scenarios!{scol}$9"
            if sc_ == "pct":
                cl = L(col); f = f"={base}*SUM({cl}{first}:{cl}{r-1})"
            else:
                f = (f"={base}*IF($E{r}=\"rent\",{rent},1)"
                     f"*IF($E{r}=\"area\",({m2}/100)^0.9,1)"
                     f"*IF($E{r}=\"kit\",IF({m2}>=200,1.4,1),1)"
                     f"*IF($E{r}=\"changing\",IF({m2}>=200,1.6,IF({m2}>=150,1.3,1)),1)"
                     f"*IF($F{r}=\"yes\",1-{part},1)")
            x.cell(row=r, column=col, value=f).number_format = EUR
    for k in range(4, N):
        for lvl in (0, 1):
            x.cell(row=r, column=7 + k * 2 + lvl, value=f"see {KEYS[k]} block").font = NOTE
tr = last + 1
x.cell(row=tr, column=2, value="TOTAL UPFRONT (your share)").font = B

# Custom blocks for options E, F, G (your share)
blocks = {
    "E": ("Option E — shared hub (partner proposal, Dec 2026): your share", [
        ("Shared works + Hot Pilates studio (your 50%)", 15000, 22250, "Proposal: €44,500 upper estimate total, €22,250 each; Hot studio €14k of it"),
        ("Deposit (your share)", 3000, 3000, "Proposal: €3,000 each"),
        ("Performance kit: rig, sleds, KB/DB, SkiErg/rower", 15000, 25000, "Exclusive HYROBX equipment"),
        ("Impact floor + turf, acoustic mats (90 m² room)", 4000, 8000, "Proposal: impact-resistant floor + insulation"),
        ("AV, lighting scenes, projector (own room)", 3000, 8000, ""),
        ("Infrared / red-light in HYROBX room (optional)", 0, 6000, "Hot studio is shared; this is extra for HOT PERFORMANCE"),
        ("Brand, website, booking set-up, photos", 3000, 7000, "Umbrella brand costs shared — TBC"),
        ("Pre-launch marketing (founding 100)", 2000, 5000, ""),
    ]),
    "F": ("Option F — TOGETHER, 2 rooms: your hybrid hot room (your share)", [
        ("Shared works: WC/showers, reception, coffee counter, acoustics (your 50%)", 11000, 15250, "Her estimate €44.5k incl. €14k hot studio → ~€30.5k common works, €15.25k each"),
        ("Deposit (your share)", 3000, 3000, "Her proposal: €3,000 each"),
        ("Infrared + red-light ceiling, electrics, ventilation/dehumidifier (~130 m²)", 16000, 26000, "All yours — the hot room is your room. GET QUOTES"),
        ("Wall rig / bars + rings, bands", 3000, 5000, "Wall-mounted, keeps the floor free"),
        ("Free weights: KB, DB, sandbags, wall balls", 5000, 8000, "Hot kettlebell / hot strength"),
        ("2 sleds + roll-out turf lane", 3000, 5000, "HYROX-inspired; turf rolls away for Mind / mobility"),
        ("2 SkiErg + 2 RowErg (refurbished → new)", 2800, 4400, "No treadmills: outdoor runs"),
        ("Impact floor (rubber tiles) + acoustic underlay", 4000, 5500, "Next to a Reformer room: vibration matters"),
        ("Curtains (manual), projector, sound, smart light scenes", 4000, 8000, ""),
        ("Brand, website, booking set-up", 2000, 4000, ""),
        ("Pre-launch marketing (founding 100)", 2000, 4000, ""),
    ]),
    "G": ("Option G — LEAN alone: own ~160 m², one hot room", [
        ("Deposit (2 months)", 3600, 3600, ""),
        ("Licences, project", 2000, 4000, ""),
        ("Light works: paint, electrics, acoustic panels", 5000, 9000, ""),
        ("WC / shower (if not existing)", 6000, 12000, "Choose a space that already has WC + water"),
        ("Infrared + red-light ceiling, electrics, ventilation (120–130 m² room)", 16000, 26000, "Whole cost — no partner contribution. GET QUOTES"),
        ("Wall rig / bars + rings, bands", 3000, 5000, ""),
        ("Free weights: KB, DB, sandbags, wall balls", 5000, 8000, ""),
        ("2 sleds + roll-out turf lane", 3000, 5000, ""),
        ("2 SkiErg + 2 RowErg (refurbished → new)", 2800, 4400, "No treadmills: outdoor runs"),
        ("Impact floor (rubber tiles)", 4500, 6000, ""),
        ("Curtains (manual), projector, sound, smart light scenes", 4000, 8000, ""),
        ("Brand, website, booking + self check-in set-up", 2000, 4000, ""),
        ("Pre-launch marketing (founding 100)", 2000, 4000, ""),
    ]),
}
totals = {}
eb = tr + 3
for key in KEYS[4:]:
    title, its = blocks[key]
    x.cell(row=eb, column=2, value=title).font = Font(bold=True, color=RED)
    hdr(x, eb + 1, ["Item", "Lean", "Premium", "", "Note"], col=2)
    r0 = eb + 2
    for i, (n, l, pm, note) in enumerate(its):
        r = r0 + i
        x.cell(row=r, column=2, value=n)
        inp(x.cell(row=r, column=3, value=l), EUR); inp(x.cell(row=r, column=4, value=pm), EUR)
        x.cell(row=r, column=6, value=note).font = NOTE
    rc = r0 + len(its)
    x.cell(row=rc, column=2, value="Contingency (% of the above)")
    inp(x.cell(row=rc, column=3, value=.10), PCT); inp(x.cell(row=rc, column=4, value=.10), PCT)
    x.cell(row=rc + 1, column=2, value=f"TOTAL option {key} (your share)").font = B
    for col in ("C", "D"):
        c = x[f"{col}{rc+1}"]; c.value = f"=SUM({col}{r0}:{col}{rc-1})*(1+{col}{rc})"
        c.number_format = EUR; c.font = B; c.fill = TOT
    totals[key] = rc + 1
    eb = rc + 4
x.cell(row=eb - 2, column=2, value="Partner proposal also suggests a €9,540 cash reserve each — covered by the Dashboard working-capital buffer.").font = NOTE

for col in range(7, 7 + 2 * N):
    k = (col - 7) // 2
    if k < 4:
        v = f"=SUM({L(col)}{first}:{L(col)}{last})"
    else:
        v = f"={'C' if (col - 7) % 2 == 0 else 'D'}{totals[KEYS[k]]}"
    c = x.cell(row=tr, column=col, value=v); c.number_format = EUR; c.font = B; c.fill = TOT
CAPEX_TOTAL_ROW = tr
CAP_FIRST, CAP_LAST = L(7), L(6 + 2 * N)

# ---------------------------------------------------------------- Dashboard
d = wb.create_sheet("Dashboard", 1)
widths(d, [3, 48, 18, 4, 30, 40])
d["B2"] = "HYROBX Lisbon — Dashboard"; d["B2"].font = TITLE
d["B4"] = "Choose scenario (A–E)"; d["B4"].font = B; inp(d["C4"]); d["C4"] = "F"
d["B5"] = "Fit-out level (Lean / Premium)"; d["B5"].font = B; inp(d["C5"]); d["C5"] = "Lean"
d["B6"] = "Working capital buffer (months of costs)"; d["B6"].font = B; inp(d["C6"], NUM); d["C6"] = 3
dv1 = DataValidation(type="list", formula1='"' + ",".join(KEYS) + '"'); dv2 = DataValidation(type="list", formula1='"Lean,Premium"')
d.add_data_validation(dv1); d.add_data_validation(dv2); dv1.add(d["C4"]); dv2.add(d["C5"])
d["E4"] = "Scenario index"; d["F4"] = '=MATCH(C4,{' + ",".join(f'"{k}"' for k in KEYS) + '},0)'
d["E5"] = "Option"; d["F5"] = f"=INDEX(Scenarios!C5:{LASTC}5,F4)"
d["E6"] = "Example listing"; d["F6"] = f"=INDEX(Scenarios!C6:{LASTC}6,F4)"
for c in ("E4", "E5", "E6"): d[c].font = NOTE

def sel(row):
    return f"INDEX(Scenarios!$C${row}:${LASTC}${row},Dashboard!$F$4)"

kp = [
    (8, "THE SPACE", None, None),
    (9, "Size (m²) — total space", "=" + sel(7), NUM),
    (10, "Your rent / month", "=" + sel(27), EUR),
    (11, "Max members (capacity)", "=" + sel(34), NUM),
    (13, "ONE-OFF COSTS", None, None),
    (14, "Fit-out + equipment (your share)",
     f'=INDEX(Capex!${CAP_FIRST}${CAPEX_TOTAL_ROW}:${CAP_LAST}${CAPEX_TOTAL_ROW},(F4-1)*2+IF(C5="Premium",2,1))', EUR),
    (15, "Working capital buffer", "=C6*" + sel(33), EUR),
    (16, "TOTAL CASH NEEDED BEFORE OPENING", "=C14+C15", EUR),
    (18, "MONTHLY (at steady state)", None, None),
    (19, "Fixed costs", "=" + sel(30), EUR),
    (20, "Coach costs (incl. bonus)", "=" + sel(32), EUR),
    (21, "Total costs", "=" + sel(33), EUR),
    (22, "Net revenue per member (after VAT, fees, + extras)",
     "=(Pricing!E10+Pricing!C14)/(1+Pricing!C12)*(1-Pricing!C13)", EUR2),
    (23, "Other net revenue (drop-ins, corporate)", "=(Pricing!C15+Pricing!C16)/(1+Pricing!C12)*(1-Pricing!C13)", EUR),
    (24, "Other income (Hot Pilates share, sublets)", "=" + sel(25), EUR),
    (25, "BREAK-EVEN MEMBERS", "=ROUNDUP(MAX(0,C21-C23-C24)/C22,0)", NUM),
    (26, "Break-even as % of capacity", "=C25/C11", PCT),
    (28, "36-MONTH PLAN (see 'Monthly')", None, None),
    (29, "Members after 12 months", "=Monthly!O17", NUM),
    (30, "Monthly profit in month 12", "=Monthly!O39", EUR),
    (31, "Profit year 1", "=SUM(Monthly!D39:O39)", EUR),
    (32, "Profit year 2", "=SUM(Monthly!P39:AA39)", EUR),
    (33, "Profit year 3", "=SUM(Monthly!AB39:AM39)", EUR),
    (34, "First month with profit", '=IFERROR(INDEX(Monthly!D4:AM4,MATCH(TRUE,INDEX(Monthly!D39:AM39>0,0),0)),"not in 36 m")', NUM),
    (35, "Payback month (cash back to zero)", '=IFERROR(INDEX(Monthly!D4:AM4,MATCH(TRUE,INDEX(Monthly!D41:AM41>=0,0),0)),"after 36 m")', NUM),
    (36, "Lowest cash point (max cash needed)", "=MIN(Monthly!C41:AM41)", EUR),
]
for r, n, f, fmt in kp:
    d.cell(row=r, column=2, value=n)
    if f is None:
        d.cell(row=r, column=2).font = Font(bold=True, color=RED); continue
    c = d.cell(row=r, column=3, value=f); c.number_format = fmt
    if r in (16, 25, 35): c.fill = TOT; c.font = B; d.cell(row=r, column=2).font = B
d["B38"] = "Profit = before tax and depreciation (owner salary only if set in Scenarios). Prices include 23% VAT; model uses net."
d["B38"].font = NOTE

# ---------------------------------------------------------------- Monthly
m = wb.create_sheet("Monthly")
m.column_dimensions["A"].width = 3; m.column_dimensions["B"].width = 40; m.column_dimensions["C"].width = 12
for k in range(4, 40): m.column_dimensions[L(k)].width = 10
m["B2"] = "36-month plan — chosen scenario on Dashboard"; m["B2"].font = TITLE
hdr(m, 4, ["Month", "Opening"] + list(range(1, 37)), col=2)
S = "Dashboard!$F$4"
def sc(row): return f"INDEX(Scenarios!$C${row}:${LASTC}${row},{S})"
labels = {
    6: "Year", 8: "MEMBERS", 9: "New members", 10: "Members leaving (churn)", 11: "Members (end of month)",
    12: "of which founding price", 14: "Capacity", 15: "Class fill (approx.)", 17: "Members (end of month)",
    19: "REVENUE (net of VAT)", 20: "Memberships", 21: "Founding discount", 22: "Extras (PT, red-light, workshops)",
    23: "Drop-ins / packs / corporate", 24: "Card fees", 25: "Other income (Hot Pilates share, sublets)", 26: "NET REVENUE",
    28: "COSTS", 29: "Rent (your share)", 30: "Utilities (your share)", 31: "Other fixed costs",
    32: "Coaches (base + bonus when fill ≥ target)", 33: "TOTAL COSTS",
    39: "PROFIT / LOSS", 41: "CASH (cumulative, after fit-out)",
}
for r, t in labels.items():
    m.cell(row=r, column=2, value=t)
    if t.isupper() or r in (26, 33, 39, 41): m.cell(row=r, column=2).font = B
m["C11"] = "=Pricing!C21"; m["C17"] = "=C11"
m["C41"] = "=-(Dashboard!C14)"
for k in range(36):
    col = L(4 + k); prev = L(3 + k)
    m[f"{col}4"] = k + 1
    m[f"{col}6"] = f"=ROUNDUP({col}4/12,0)"
    m[f"{col}9"] = f"=CHOOSE({col}6,Pricing!$C$23,Pricing!$C$24,Pricing!$C$25)"
    m[f"{col}10"] = f"=ROUND({prev}11*Pricing!$C$26,0)"
    m[f"{col}11"] = f"=MIN({col}14,{prev}11-{col}10+{col}9)"
    m[f"{col}12"] = f"=IF({col}4<=Pricing!$C$20,MIN({col}11,Pricing!$C$18),0)"
    m[f"{col}14"] = f"={sc(34)}"
    m[f"{col}15"] = f"={col}11*Pricing!$C$30/({sc(10)}*{sc(24)})"
    m[f"{col}17"] = f"={col}11"
    m[f"{col}20"] = f"={col}11*Pricing!$E$10/(1+Pricing!$C$12)"
    m[f"{col}21"] = f"=-{col}12*Pricing!$E$10*Pricing!$C$19/(1+Pricing!$C$12)"
    m[f"{col}22"] = f"={col}11*Pricing!$C$14/(1+Pricing!$C$12)"
    m[f"{col}23"] = f"=(Pricing!$C$15+Pricing!$C$16)/(1+Pricing!$C$12)"
    m[f"{col}24"] = f"=-SUM({col}20:{col}23)*Pricing!$C$13"
    m[f"{col}25"] = f"={sc(25)}"
    m[f"{col}26"] = f"=SUM({col}20:{col}25)"
    m[f"{col}29"] = f"={sc(27)}"
    m[f"{col}30"] = f"={sc(28)}"
    m[f"{col}31"] = f"={sc(29)}"
    m[f"{col}32"] = f"={sc(31)}*({sc(12)}+IF({col}15>=Pricing!$C$33,Pricing!$C$32,0))"
    m[f"{col}33"] = f"=SUM({col}29:{col}32)"
    m[f"{col}39"] = f"={col}26-{col}33"
    m[f"{col}41"] = f"={prev}41+{col}39"
for r in range(4, 42):
    for k in range(3, 40):
        c = m.cell(row=r, column=k)
        if r in (6, 9, 10, 11, 12, 14, 17): c.number_format = NUM
        elif r == 15: c.number_format = PCT
        elif r >= 20: c.number_format = EUR
        if r in (26, 33, 39, 41): c.font = B; c.fill = TOT
m.conditional_formatting.add("C39:AM41", CellIsRule(operator="lessThan", formula=["0"], font=Font(color="C00000", bold=True)))
m.freeze_panes = "C5"

# ---------------------------------------------------------------- Compare
cpa = wb.create_sheet("Compare")
widths(cpa, [3, 48] + [18] * N)
cpa["B2"] = "All options side by side (steady state)"; cpa["B2"].font = TITLE
hdr(cpa, 4, [""] + KEYS, col=2)
crow = [
    (5, "Option", "=Scenarios!{c}5", None),
    (6, "Size (m²) — total space", "=Scenarios!{c}7", NUM),
    (7, "Your rent / month", "=Scenarios!{c}27", EUR),
    (8, "Upfront — Lean (your share)", None, EUR),
    (9, "Upfront — Premium (your share)", None, EUR),
    (10, "Total costs / month", "=Scenarios!{c}33", EUR),
    (11, "Break-even members",
     "=ROUNDUP(MAX(0,Scenarios!{c}33-Dashboard!$C$23-Scenarios!{c}25)/Dashboard!$C$22,0)", NUM),
    (12, "Capacity (max members)", "=Scenarios!{c}34", NUM),
    (13, "Break-even as % of capacity", "={c}11/{c}12", PCT),
]
for r, n, f, fmt in crow:
    cpa.cell(row=r, column=2, value=n)
    for k, c in enumerate(SC):
        if r == 8: v = f"=Capex!{L(7 + k*2)}{CAPEX_TOTAL_ROW}"
        elif r == 9: v = f"=Capex!{L(8 + k*2)}{CAPEX_TOTAL_ROW}"
        else: v = f.format(c=c)
        cell = cpa[f"{c}{r}"]; cell.value = v
        if fmt: cell.number_format = fmt
        if r == 11: cell.fill = TOT; cell.font = B
cpa["B15"] = "Monthly profit at different member numbers"; cpa["B15"].font = Font(bold=True, color=RED)
hdr(cpa, 16, ["Members"] + KEYS, col=2)
for i, mem in enumerate([30, 40, 50, 60, 80, 100, 120, 150, 200, 250]):
    r = 17 + i
    inp(cpa.cell(row=r, column=2, value=mem), NUM)
    for c in SC:
        cell = cpa[f"{c}{r}"]
        cell.value = (f'=IF($B{r}>Scenarios!{c}$34,"over capacity",'
                      f"$B{r}*Dashboard!$C$22+Dashboard!$C$23+Scenarios!{c}$25-Scenarios!{c}$33)")
        cell.number_format = EUR
cpa.conditional_formatting.add(f"C17:{LASTC}26", CellIsRule(operator="lessThan", formula=["0"], font=Font(color="C00000", bold=True)))
cpa["B28"] = "Steady-state prices (no founding discount), coach bonus included. Before tax and depreciation."
cpa["B28"].font = NOTE

for ws in wb.worksheets:
    ws.sheet_view.showGridLines = False
wb.save(OUT)
print("saved", OUT)
