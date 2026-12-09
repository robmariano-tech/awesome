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

DARK = "0E0D0C"; RED = "E0301E"; AMBER = "F2A23A"
YEL = PatternFill("solid", fgColor="FFF2B3")
HEAD = PatternFill("solid", fgColor=DARK)
SUB = PatternFill("solid", fgColor="F3E3D3")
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
widths(g, [3, 110])
g["B2"] = "HYROBX Lisbon — Financial model (planning version)"; g["B2"].font = TITLE
lines = [
    "PERFORMANCE · FLOW · MIND — one convertible room. Lisbon first, Berlin next.",
    "",
    "HOW TO USE",
    "1. Yellow cells are inputs. Change them; everything else recalculates.",
    "2. 'Pricing' = membership prices, plan mix, VAT, founding-member offer, member growth and churn.",
    "3. 'Scenarios' = the 4 space options (A–D): rent, size, sharing with the Pilates partner, classes, monthly costs.",
    "4. 'Capex' = fit-out and equipment, Lean vs Premium, scaled by size and split with the partner when shared.",
    "5. 'Dashboard' = pick a scenario (A–D) and fit-out level; shows key numbers, break-even and payback.",
    "6. 'Monthly' = 36-month plan for the chosen scenario: members, revenue, costs, profit, cash.",
    "7. 'Compare' = all 4 scenarios side by side at steady state + profit at different member numbers.",
    "",
    "IMPORTANT",
    "• All numbers are planning estimates (Dec 2026), not quotes and not a confirmed investment.",
    "• Membership prices are consumer prices INCLUDING 23% VAT; the model uses net revenue (price ÷ 1.23).",
    "• Rents are asking rents from idealista (7 Dec 2026). Check VAT, deposit and licence for each space.",
    "• Profit is before tax, depreciation and owner salary (unless you add a salary line in Scenarios).",
    "• Sources and listings: lisbon/01 competitor scan, lisbon/04 + 05 locations and cost notes.",
]
for i, t in enumerate(lines, 4):
    g.cell(row=i, column=2, value=t)
    if t in ("HOW TO USE", "IMPORTANT"): g.cell(row=i, column=2).font = B

# ---------------------------------------------------------------- Pricing
p = wb.create_sheet("Pricing")
widths(p, [3, 40, 14, 14, 14, 50])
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
    (21, "Members on opening day (sold in pre-sale)", 60, NUM, "How many founding members are paid before doors open"),
    (23, "New members / month — year 1", 15, NUM, "Net of trials that don't convert"),
    (24, "New members / month — year 2", 10, NUM, ""),
    (25, "New members / month — year 3", 8, NUM, ""),
    (26, "Monthly churn (members who leave)", .04, PCT, "Boutique studios: 3–6% / month"),
    (28, "Spots per class", 14, NUM, "Room plan: 12–16"),
    (29, "Average class fill at maturity", .75, PCT, ""),
    (30, "Visits per member per week", 2.2, '0.0', ""),
]
for r, n, v, f, note in rows:
    p.cell(row=r, column=2, value=n)
    inp(p.cell(row=r, column=3, value=v), f)
    p.cell(row=r, column=6, value=note).font = NOTE
p["B11"] = "Net average membership (after VAT)"; p["E11"] = "=E10/(1+C12)"; p["E11"].number_format = EUR2; p["B11"].font = B
for r in (10, 11): p.cell(row=r, column=5).fill = TOT

# ---------------------------------------------------------------- Scenarios
s = wb.create_sheet("Scenarios")
widths(s, [3, 46, 17, 17, 17, 17, 44])
s["B2"] = "The 4 space options"; s["B2"].font = TITLE
hdr(s, 4, ["", "A", "B", "C", "D", "Notes"], col=2)
SC = ["C", "D", "E", "F"]
srows = [
    (5, "Option", ["Your offer, shared", "Lapa 150 m², shared", "100 m² alone", "~200 m² alone"], None, ""),
    (6, "Example listing", ["Partner space (TBC)", "R. Sant'Ana à Lapa", "Av. Infante Santo", "LX Factory / Almirante Reis"], None, "see lisbon/05"),
    (7, "Size (m²)", [100, 150, 100, 200], NUM, ""),
    (8, "Total rent / month", [1000, 1350, 1250, 3000], EUR, "Asking rent; check VAT"),
    (9, "Partner (Pilates) pays share of space", [.5, .5, 0, 0], PCT, "Rent, utilities and shared fit-out"),
    (10, "HYROBX classes / week", [25, 30, 40, 50], NUM, "Our slots in the room"),
    (11, "Classes / week coached by Rob (unpaid)", [8, 8, 8, 8], NUM, "Set 0 if all coaches are paid"),
    (12, "Coach cost per class", [25, 25, 25, 25], EUR, "Freelance coach, Lisbon"),
    (13, "Utilities €/m² / month (energy, water, internet)", [5, 5, 5, 5], EUR2, "Heat panels use power"),
    (14, "Insurance", [60, 60, 100, 120], EUR, ""),
    (15, "Booking software + app", [120, 120, 150, 180], EUR, "Momence / Mindbody / Glofox"),
    (16, "Accountant", [150, 150, 200, 250], EUR, ""),
    (17, "Cleaning + towels", [200, 200, 350, 500], EUR, ""),
    (18, "Marketing (ads, content)", [600, 600, 900, 1000], EUR, ""),
    (19, "Music licence (SPA/PassMúsica)", [40, 40, 60, 70], EUR, ""),
    (20, "Maintenance + small kit", [100, 100, 150, 200], EUR, ""),
    (21, "Other (bank, phone, misc.)", [30, 30, 90, 80], EUR, ""),
    (22, "Manager / front desk salary", [0, 0, 0, 1800], EUR, "D: needs a part-time manager"),
    (23, "Owner salary (optional)", [0, 0, 0, 0], EUR, "Add to see profit after paying yourself"),
]
for r, n, vals, f, note in srows:
    s.cell(row=r, column=2, value=n)
    for j, v in enumerate(vals):
        c = s.cell(row=r, column=3 + j, value=v)
        inp(c, f)
    s.cell(row=r, column=7, value=note).font = NOTE
calc = [
    (25, "Your rent", "={c}8*(1-{c}9)", EUR),
    (26, "Your utilities", "={c}13*{c}7*(1-{c}9)", EUR),
    (27, "Other fixed costs", "=SUM({c}14:{c}23)", EUR),
    (28, "FIXED COSTS / month", "=SUM({c}25:{c}27)", EUR),
    (29, "Paid classes / month", "=MAX(0,{c}10-{c}11)*52/12", NUM),
    (30, "Coach costs / month", "={c}29*{c}12", EUR),
    (31, "TOTAL COSTS / month (before card fees)", "={c}28+{c}30", EUR),
    (32, "Max members (capacity)", "=ROUND({c}10*Pricing!$C$28*Pricing!$C$29/Pricing!$C$30,0)", NUM),
]
for r, n, f, fmt in calc:
    s.cell(row=r, column=2, value=n).font = B
    for c in SC:
        cell = s[f"{c}{r}"]; cell.value = f.format(c=c); cell.number_format = fmt
        if r in (28, 31): cell.fill = TOT; cell.font = B

# ---------------------------------------------------------------- Capex
x = wb.create_sheet("Capex")
widths(x, [3, 46, 11, 11, 9, 9] + [12] * 8)
x["B2"] = "Fit-out + equipment (one-off) — your share"; x["B2"].font = TITLE
x["B3"] = "Base prices for a 100 m² room. Scale: area = grows with m²; kit = +40% at 200 m²; changing = bigger at 150/200 m²; rent = months of rent. Shared = split with partner."
x["B3"].font = NOTE
hdr(x, 5, ["Item", "Lean (100 m²)", "Premium (100 m²)", "Scale", "Shared?",
           "A Lean", "A Prem.", "B Lean", "B Prem.", "C Lean", "C Prem.", "D Lean", "D Prem."], col=2)
items = [
    ("Deposit / guarantee (months of rent)", 2, 3, "rent", "yes"),
    ("Licences, architect, project", 2500, 5000, "fixed", "yes"),
    ("Light works: paint, acoustic, electrics, lighting", 8000, 12000, "area", "yes"),
    ("Ventilation / climate for hot ↔ cool", 6000, 12000, "area", "yes"),
    ("Infrared heat panels", 5000, 10000, "area", "yes"),
    ("Red-light panels", 2000, 6000, "fixed", "yes"),
    ("Floors: turf + premium Flow floor", 5000, 10000, "area", "yes"),
    ("Performance kit: rig + rings, sleds, KB/DB, SkiErg/rower", 15000, 25000, "kit", "no"),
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
for i, (n, l, pm, sc, sh) in enumerate(items):
    r = first + i
    x.cell(row=r, column=2, value=n)
    fmt = PCT if sc == "pct" else (NUM if sc == "rent" else EUR)
    inp(x.cell(row=r, column=3, value=l), fmt); inp(x.cell(row=r, column=4, value=pm), fmt)
    inp(x.cell(row=r, column=5, value=sc)); inp(x.cell(row=r, column=6, value=sh))
    dv_scale.add(x.cell(row=r, column=5)); dv_sh.add(x.cell(row=r, column=6))
    for k, scol in enumerate(SC):
        for lvl in (0, 1):
            col = 7 + k * 2 + lvl
            base = f"${'C' if lvl == 0 else 'D'}{r}"
            m2 = f"Scenarios!{scol}$7"; rent = f"Scenarios!{scol}$8"; part = f"Scenarios!{scol}$9"
            if sc == "pct":
                cl = L(col)
                f = f"={base}*SUM({cl}{first}:{cl}{r-1})"
            else:
                f = (f"={base}*IF($E{r}=\"rent\",{rent},1)"
                     f"*IF($E{r}=\"area\",({m2}/100)^0.9,1)"
                     f"*IF($E{r}=\"kit\",IF({m2}>=200,1.4,1),1)"
                     f"*IF($E{r}=\"changing\",IF({m2}>=200,1.6,IF({m2}>=150,1.3,1)),1)"
                     f"*IF($F{r}=\"yes\",1-{part},1)")
            c = x.cell(row=r, column=col, value=f); c.number_format = EUR
tr = last + 1
x.cell(row=tr, column=2, value="TOTAL UPFRONT (your share)").font = B
for col in range(7, 15):
    c = x.cell(row=tr, column=col, value=f"=SUM({L(col)}{first}:{L(col)}{last})")
    c.number_format = EUR; c.font = B; c.fill = TOT
x.cell(row=tr + 2, column=2, value="Note: the brief's early fit-out range €60–95k excludes deposit, working capital, structural works and changing rooms.").font = NOTE
CAPEX_TOTAL_ROW = tr

# ---------------------------------------------------------------- Dashboard
d = wb.create_sheet("Dashboard", 1)
widths(d, [3, 44, 18, 4, 44, 18])
d["B2"] = "HYROBX Lisbon — Dashboard"; d["B2"].font = TITLE
d["B4"] = "Choose scenario (A / B / C / D)"; d["B4"].font = B
inp(d["C4"]); d["C4"] = "A"
d["B5"] = "Fit-out level (Lean / Premium)"; d["B5"].font = B
inp(d["C5"]); d["C5"] = "Lean"
d["B6"] = "Working capital buffer (months of costs)"; d["B6"].font = B
inp(d["C6"], NUM); d["C6"] = 3
dv1 = DataValidation(type="list", formula1='"A,B,C,D"'); dv2 = DataValidation(type="list", formula1='"Lean,Premium"')
d.add_data_validation(dv1); d.add_data_validation(dv2); dv1.add(d["C4"]); dv2.add(d["C5"])
d["E4"] = "Scenario index"; d["F4"] = '=MATCH(C4,{"A","B","C","D"},0)'
d["E5"] = "Option"; d["F5"] = "=INDEX(Scenarios!C5:F5,F4)"
d["E6"] = "Example listing"; d["F6"] = "=INDEX(Scenarios!C6:F6,F4)"
for c in ("E4", "E5", "E6"): d[c].font = NOTE

def sel(row):  # value from Scenarios row for chosen scenario
    return f"INDEX(Scenarios!$C${row}:$F${row},Dashboard!$F$4)"

kp = [
    (8, "THE SPACE", None, None),
    (9, "Size (m²)", "=" + sel(7), NUM),
    (10, "Your rent / month", "=" + sel(25), EUR),
    (11, "Max members (capacity)", "=" + sel(32), NUM),
    (13, "ONE-OFF COSTS", None, None),
    (14, "Fit-out + equipment (your share)", f'=INDEX(Capex!$G${CAPEX_TOTAL_ROW}:$N${CAPEX_TOTAL_ROW},(F4-1)*2+IF(C5="Premium",2,1))', EUR),
    (15, "Working capital buffer", "=C6*" + sel(31), EUR),
    (16, "TOTAL CASH NEEDED BEFORE OPENING", "=C14+C15", EUR),
    (18, "MONTHLY (at steady state)", None, None),
    (19, "Fixed costs", "=" + sel(28), EUR),
    (20, "Coach costs", "=" + sel(30), EUR),
    (21, "Total costs", "=" + sel(31), EUR),
    (22, "Net revenue per member (after VAT, fees, + extras)",
     "=(Pricing!E10+Pricing!C14)/(1+Pricing!C12)*(1-Pricing!C13)", EUR2),
    (23, "Other net revenue (drop-ins, corporate)", "=(Pricing!C15+Pricing!C16)/(1+Pricing!C12)*(1-Pricing!C13)", EUR),
    (24, "BREAK-EVEN MEMBERS", "=ROUNDUP(MAX(0,C21-C23)/C22,0)", NUM),
    (25, "Break-even as % of capacity", "=C24/C11", PCT),
    (27, "36-MONTH PLAN (see 'Monthly')", None, None),
    (28, "Members after 12 months", "=Monthly!O17", NUM),
    (29, "Monthly profit in month 12", "=Monthly!O39", EUR),
    (30, "Profit year 1", "=SUM(Monthly!D39:O39)", EUR),
    (31, "Profit year 2", "=SUM(Monthly!P39:AA39)", EUR),
    (32, "Profit year 3", "=SUM(Monthly!AB39:AM39)", EUR),
    (33, "First month with profit", '=IFERROR(INDEX(Monthly!D4:AM4,MATCH(TRUE,INDEX(Monthly!D39:AM39>0,0),0)),"not in 36 m")', NUM),
    (34, "Payback month (cash back to zero)", '=IFERROR(INDEX(Monthly!D4:AM4,MATCH(TRUE,INDEX(Monthly!D41:AM41>=0,0),0)),"after 36 m")', NUM),
    (35, "Lowest cash point (max cash needed)", "=MIN(Monthly!C41:AM41)", EUR),
]
for r, n, f, fmt in kp:
    d.cell(row=r, column=2, value=n)
    if f is None:
        d.cell(row=r, column=2).font = Font(bold=True, color=RED)
        continue
    c = d.cell(row=r, column=3, value=f); c.number_format = fmt
    if r in (16, 24, 34): c.fill = TOT; c.font = B; d.cell(row=r, column=2).font = B
d["B37"] = "Profit = before tax, depreciation and owner salary (unless set in Scenarios). Prices include 23% VAT; model uses net."
d["B37"].font = NOTE

# ---------------------------------------------------------------- Monthly
m = wb.create_sheet("Monthly")
m.column_dimensions["A"].width = 3; m.column_dimensions["B"].width = 38; m.column_dimensions["C"].width = 12
for k in range(4, 40): m.column_dimensions[L(k)].width = 10
m["B2"] = "36-month plan — chosen scenario on Dashboard"; m["B2"].font = TITLE
hdr(m, 4, ["Month", "Opening"] + list(range(1, 37)), col=2)
m["B4"] = "Month"
S = "Dashboard!$F$4"
def sc(row): return f"INDEX(Scenarios!$C${row}:$F${row},{S})"
labels = {
    6: "Year", 8: "MEMBERS", 9: "New members", 10: "Members leaving (churn)", 11: "Members (end of month)",
    12: "of which founding price", 14: "Capacity", 15: "Class fill (approx.)",
    17: "Members (end of month)",
    19: "REVENUE (net of VAT)", 20: "Memberships", 21: "Founding discount", 22: "Extras (PT, red-light, workshops)",
    23: "Drop-ins / packs / corporate", 24: "Card fees", 25: "NET REVENUE",
    27: "COSTS", 28: "Rent (your share)", 29: "Utilities (your share)", 30: "Other fixed costs", 31: "Coaches",
    32: "TOTAL COSTS",
    39: "PROFIT / LOSS", 41: "CASH (cumulative, after fit-out)",
}
for r, t in labels.items():
    m.cell(row=r, column=2, value=t)
    if t.isupper() or r in (25, 32, 39, 41): m.cell(row=r, column=2).font = B
# opening column C
m["C11"] = "=Pricing!C21"; m["C17"] = "=C11"
m["C41"] = "=-(Dashboard!C14)"
m["C41"].number_format = EUR
for k in range(36):
    col = L(4 + k); prev = L(3 + k); mo = k + 1
    m[f"{col}6"] = f"=ROUNDUP({col}4/12,0)"
    m[f"{col}9"] = f"=CHOOSE({col}6,Pricing!$C$23,Pricing!$C$24,Pricing!$C$25)"
    m[f"{col}10"] = f"=ROUND({prev}11*Pricing!$C$26,0)"
    m[f"{col}11"] = f"=MIN({col}14,{prev}11-{col}10+{col}9)"
    m[f"{col}12"] = f"=IF({col}4<=Pricing!$C$20,MIN({col}11,Pricing!$C$18),0)"
    m[f"{col}14"] = f"={sc(32)}"
    m[f"{col}15"] = f"={col}11*Pricing!$C$30/({sc(10)}*Pricing!$C$28)"
    m[f"{col}17"] = f"={col}11"
    m[f"{col}20"] = f"={col}11*Pricing!$E$10/(1+Pricing!$C$12)"
    m[f"{col}21"] = f"=-{col}12*Pricing!$E$10*Pricing!$C$19/(1+Pricing!$C$12)"
    m[f"{col}22"] = f"={col}11*Pricing!$C$14/(1+Pricing!$C$12)"
    m[f"{col}23"] = f"=(Pricing!$C$15+Pricing!$C$16)/(1+Pricing!$C$12)"
    m[f"{col}24"] = f"=-SUM({col}20:{col}23)*Pricing!$C$13"
    m[f"{col}25"] = f"=SUM({col}20:{col}24)"
    m[f"{col}28"] = f"={sc(25)}"
    m[f"{col}29"] = f"={sc(26)}"
    m[f"{col}30"] = f"={sc(27)}"
    m[f"{col}31"] = f"={sc(30)}"
    m[f"{col}32"] = f"=SUM({col}28:{col}31)"
    m[f"{col}39"] = f"={col}25-{col}32"
    m[f"{col}41"] = f"={prev}41+{col}39"
    m[f"{col}4"] = mo
for r in range(4, 42):
    for k in range(3, 40):
        c = m.cell(row=r, column=k)
        if r in (9, 10, 11, 12, 14, 17, 6): c.number_format = NUM
        elif r == 15: c.number_format = PCT
        elif r >= 20: c.number_format = EUR
        if r in (25, 32, 39, 41) and k >= 3: c.font = B; c.fill = TOT
m.conditional_formatting.add("C39:AM41", CellIsRule(operator="lessThan", formula=["0"], font=Font(color="C00000", bold=True)))
m.freeze_panes = "C5"

# ---------------------------------------------------------------- Compare
cpa = wb.create_sheet("Compare")
widths(cpa, [3, 46, 17, 17, 17, 17])
cpa["B2"] = "All 4 options side by side (steady state)"; cpa["B2"].font = TITLE
hdr(cpa, 4, ["", "A", "B", "C", "D"], col=2)
crow = [
    (5, "Option", "=Scenarios!{c}5", None),
    (6, "Size (m²)", "=Scenarios!{c}7", NUM),
    (7, "Your rent / month", "=Scenarios!{c}25", EUR),
    (8, "Upfront — Lean (your share)", None, EUR),
    (9, "Upfront — Premium (your share)", None, EUR),
    (10, "Total costs / month", "=Scenarios!{c}31", EUR),
    (11, "Break-even members", "=ROUNDUP(MAX(0,Scenarios!{c}31-Dashboard!$C$23)/Dashboard!$C$22,0)", NUM),
    (12, "Capacity (max members)", "=Scenarios!{c}32", NUM),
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
hdr(cpa, 16, ["Members", "A", "B", "C", "D"], col=2)
for i, mem in enumerate([30, 40, 50, 60, 80, 100, 120, 150, 200, 250]):
    r = 17 + i
    inp(cpa.cell(row=r, column=2, value=mem), NUM)
    for c in SC:
        cell = cpa[f"{c}{r}"]
        cell.value = (f'=IF($B{r}>Scenarios!{c}$32,"over capacity",'
                      f"$B{r}*Dashboard!$C$22+Dashboard!$C$23-Scenarios!{c}$31)")
        cell.number_format = EUR
cpa.conditional_formatting.add("C17:F26", CellIsRule(operator="lessThan", formula=["0"], font=Font(color="C00000", bold=True)))
cpa["B28"] = "Uses steady-state prices (no founding discount). Profit before tax, depreciation and owner salary."
cpa["B28"].font = NOTE

for ws in wb.worksheets:
    ws.sheet_view.showGridLines = False
wb.save(OUT)
print("saved", OUT)
