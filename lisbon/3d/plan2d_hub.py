"""2D plan of the CLUB 1062 × HYROBX Lisbon hub (same layout as hub-app.js). Writes lisbon/CLUB1062-HYROBX-hub-2D-plan.html"""
from pathlib import Path

S = 32          # px per metre
OX, OY = 60, 70  # plan origin in the SVG
W, D = 20, 15
ROOMS = [  # id, name, x0, x1, z0, z1, fill, stroke, owner
    ("hyrobx", "HYROBX · Hybrid red-light room", 0, 12, 0, 10, "#2a1512", "#E0301E", "HYROBX"),
    ("reformer", "CLUB 1062 · Reformer room", 12.2, 20, 0, 10, "#26211c", "#B9AFA2", "CLUB 1062"),
    ("corridor", "Corridor · acoustic buffer", 0, 20, 10.15, 11.25, "#1b1917", "#6E675D", "Shared"),
    ("wc", "WC + showers", 0, 6.5, 11.4, 15, "#2b2216", "#F2A23A", "Shared"),
    ("pt", "PT / assessment", 6.6, 9.5, 11.4, 15, "#2a1512", "#E0301E", "HYROBX"),
    ("massage", "Massage", 9.6, 12.2, 11.4, 15, "#26211c", "#B9AFA2", "CLUB 1062"),
    ("lounge", "Reception · coffee · lounge", 12.3, 20, 11.4, 15, "#2b2216", "#F2A23A", "Shared"),
]
X = lambda m: OX + m * S
Y = lambda m: OY + m * S

def rect(x0, z0, x1, z1, **a):
    attrs = " ".join(f'{k.replace("_", "-")}="{v}"' for k, v in a.items())
    return f'<rect x="{X(x0):.1f}" y="{Y(z0):.1f}" width="{(x1-x0)*S:.1f}" height="{(z1-z0)*S:.1f}" {attrs}/>'

def text(x, z, t, size=11, fill="#F3EEE6", anchor="middle", weight="400"):
    return f'<text x="{X(x):.1f}" y="{Y(z):.1f}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}" font-family="Helvetica, Arial">{t}</text>'

svg = []
for rid, name, x0, x1, z0, z1, fill, stroke, owner in ROOMS:
    svg.append(rect(x0, z0, x1, z1, fill=fill, stroke=stroke, stroke_width=2))
# HYROBX equipment
for i in range(4):
    for j in range(3):
        cx, cz = 1.6 + i * 2.9, 1.8 + j * 3.0
        svg.append(rect(cx - 0.95, cz - 0.45, cx + 0.95, cz + 0.45, fill="none", stroke="#E0301E", stroke_dasharray="4 3", stroke_width=1.3))
svg.append(rect(0.5, 7.65, 10.5, 9.55, fill="#1f4a2a", opacity=0.9))
svg.append(text(5.5, 8.75, "roll-out turf lane 10 m · sleds", 10, "#cfe6c6"))
svg.append(rect(0.3, 0.25, 9.3, 0.65, fill="#3a3430"))
svg.append(text(4.8, 1.05, "wall rig · bars · rings", 9, "#A39C91"))
for zz in (1.1, 3.5):
    svg.append(rect(0.15, zz, 0.65, zz + 2.2, fill="#3a3430"))
svg.append(text(0.9, 6.2, "KB / DB shelving", 9, "#A39C91", "start"))
for k in range(2):
    svg.append(rect(11.25, 0.9 + k * 1.0, 11.75, 1.15 + k * 1.0, fill="#555"))
    svg.append(rect(10.65, 2.45 + k * 0.9, 11.15, 4.75 + k * 0.9, fill="#555"))
svg.append(text(10.3, 6.2, "Ski + Row", 9, "#A39C91", "end"))
svg.append(f'<line x1="{X(11.95)}" y1="{Y(4.3)}" x2="{X(11.95)}" y2="{Y(9.5)}" stroke="#7aa7ff" stroke-width="4"/>')
svg.append(text(11.6, 7.2, "projection wall", 9, "#7aa7ff", "end"))
svg.append(f'<path d="M{X(0.1)} {Y(10.0)} q 8 -6 16 0 t 16 0 t 16 0 t 16 0 t 16 0 t 16 0 t 16 0 t 16 0 t 16 0 t 16 0 t 16 0 t 16 0 t 16 0 t 16 0 t 16 0 t 16 0" stroke="#8e1c12" fill="none" stroke-width="2"/>')
svg.append(text(6, 4.9, "HYROBX", 20, "#F3EEE6", weight="700"))
svg.append(text(6, 5.7, "Hybrid red-light room · ~120 m² · 14–16 per class", 11, "#FF7A66"))
svg.append(text(6, 7.15, "infrared / red-light ceiling (12 panels, dashed)", 10, "#A39C91"))
# Reformers
for i in range(4):
    for zc in (2.9, 6.6):
        cx = 13.6 + i * 1.75
        svg.append(rect(cx - 0.33, zc - 1.2, cx + 0.33, zc + 1.2, fill="#8a5a36", stroke="#c9a37a", stroke_width=1))
svg.append(rect(12.6, 0.1, 19.6, 0.25, fill="#cfd8de"))
svg.append(text(16.1, 9.1, "CLUB 1062 · Reformer · ~78 m²", 12, "#F3EEE6", weight="700"))
svg.append(text(16.1, 9.7, "8 Megaformer-style machines", 10, "#B9AFA2"))
# front rooms
svg.append(text(3.25, 12.9, "WC + showers", 11, "#F3EEE6", weight="700"))
svg.append(text(3.25, 13.5, "~23 m² · shared", 10, "#F2A23A"))
for i in range(4):
    svg.append(f'<line x1="{X(0.9+i*1.5)}" y1="{Y(13.45)}" x2="{X(0.9+i*1.5)}" y2="{Y(15)}" stroke="#7a6a52" stroke-width="1.5"/>')
svg.append(text(8.05, 12.6, "PT", 11, "#F3EEE6", weight="700")); svg.append(text(8.05, 13.15, "~10 m²", 10, "#FF7A66"))
svg.append(text(10.9, 12.6, "Massage", 11, "#F3EEE6", weight="700")); svg.append(text(10.9, 13.15, "~9 m²", 10, "#B9AFA2"))
svg.append(rect(13.7, 12.0, 16.3, 12.65, fill="#8a5a36"))
svg.append(rect(16.9, 11.45, 19.9, 12.05, fill="#141414"))
svg.append(text(16.1, 13.45, "Reception · coffee · lounge", 11, "#F3EEE6", weight="700"))
svg.append(text(16.1, 14.0, "~28 m² · shared · one entrance", 10, "#F2A23A"))
svg.append(text(10, 10.85, "corridor · acoustic buffer ~22 m²", 9, "#A39C91"))
# doors (gaps)
for x0, x1, z in ((8.6, 10.4, 10.15), (13.2, 14.6, 10.15), (4.4, 5.4, 11.3), (7.4, 8.4, 11.3), (10.4, 11.4, 11.3)):
    svg.append(f'<line x1="{X(x0)}" y1="{Y(z)}" x2="{X(x1)}" y2="{Y(z)}" stroke="#0e0d0c" stroke-width="5"/>')
svg.append(f'<line x1="{X(12.25)}" y1="{Y(11.7)}" x2="{X(12.25)}" y2="{Y(14.2)}" stroke="#0e0d0c" stroke-width="5"/>')
# entrance
svg.append(f'<line x1="{X(17.4)}" y1="{Y(15)}" x2="{X(18.8)}" y2="{Y(15)}" stroke="#F2A23A" stroke-width="6"/>')
svg.append(f'<path d="M{X(18.1)} {Y(16.1)} L{X(18.1)} {Y(15.3)} M{X(17.85)} {Y(15.55)} L{X(18.1)} {Y(15.3)} L{X(18.35)} {Y(15.55)}" stroke="#F2A23A" stroke-width="2" fill="none"/>')
svg.append(text(18.1, 16.6, "ENTRANCE · street", 9, "#F2A23A"))
# outer wall
svg.append(rect(0, 0, W, D, fill="none", stroke="#F3EEE6", stroke_width=3.5))
# dimensions
svg.append(f'<line x1="{X(0)}" y1="{Y(-0.9)}" x2="{X(20)}" y2="{Y(-0.9)}" stroke="#A39C91" marker-start="url(#a)" marker-end="url(#a)"/>')
svg.append(text(10, -1.15, "≈ 20 m", 11, "#A39C91"))
svg.append(f'<line x1="{X(-0.9)}" y1="{Y(0)}" x2="{X(-0.9)}" y2="{Y(15)}" stroke="#A39C91" marker-start="url(#a)" marker-end="url(#a)"/>')
svg.append(f'<text x="{X(-1.25)}" y="{Y(7.5)}" font-size="11" fill="#A39C91" text-anchor="middle" transform="rotate(-90 {X(-1.25)} {Y(7.5)})" font-family="Helvetica">≈ 15 m</text>')
svg.append(f'<line x1="{X(0)}" y1="{Y(17.3)}" x2="{X(5)}" y2="{Y(17.3)}" stroke="#F3EEE6" stroke-width="3"/>')
svg.append(text(2.5, 17.0, "5 m", 10, "#F3EEE6"))
svgw, svgh = OX + W * S + 40, OY + 18 * S

rows = [("HYROBX hybrid red-light room", "HYROBX", 120), ("CLUB 1062 Reformer room", "CLUB 1062", 78), ("PT / assessment", "HYROBX", 10),
        ("Massage", "CLUB 1062", 9), ("WC + showers", "Shared", 23), ("Reception · coffee · lounge", "Shared", 28), ("Corridor · acoustic buffer", "Shared", 22)]
tbl = "".join(f"<tr><td>{n}</td><td>{o}</td><td class='n'>~{a}</td></tr>" for n, o, a in rows)
tot = sum(a for *_, a in rows)
html = f"""<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>CLUB 1062 × HYROBX — Lisbon hub 2D plan</title><style>
@page {{ size: 297mm 210mm; margin: 0; }}
*{{box-sizing:border-box;margin:0;padding:0}} body{{background:#0E0D0C;color:#F3EEE6;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
.p{{width:297mm;height:210mm;padding:11mm 13mm;display:grid;grid-template-columns:1fr 82mm;gap:8mm}}
.k{{font-size:7.5pt;letter-spacing:.24em;text-transform:uppercase;color:#E0301E;font-weight:700}} h1{{font-size:21pt;font-weight:300;margin:2mm 0 1mm}} .sub{{color:#A39C91;font-size:9pt;margin-bottom:3mm}}
table{{width:100%;border-collapse:collapse;font-size:8.6pt}} th{{text-align:left;font-size:6.6pt;letter-spacing:.14em;text-transform:uppercase;color:#A39C91;border-bottom:1px solid #A39C91;padding:1.4mm 1mm}} td{{border-bottom:1px solid #2E2A26;padding:1.5mm 1mm;color:#D9D2C6}} td.n{{text-align:right}} tr.t td{{font-weight:700;color:#fff;border:0}}
.lg{{display:grid;gap:1.6mm;margin-top:4mm;font-size:8.3pt;color:#D9D2C6}} .lg i{{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:-1px}}
.mode{{margin-top:4mm;font-size:8.2pt;color:#D9D2C6}} .mode b{{color:#F3EEE6}} .mode div{{padding:1.3mm 0;border-bottom:1px solid #2E2A26}}
.note{{font-size:7.2pt;color:#8f887d;margin-top:4mm;line-height:1.4}}
</style></head><body><section class="p"><div>
<div class="k">Lisbon · shared hub · schematic plan</div><h1>CLUB 1062 × HYROBX: two studios, one home</h1>
<div class="sub">~300 m² gross (~290 m² net) · two independent companies · shared reception, coffee, WC + showers</div>
<svg viewBox="0 0 {svgw} {svgh}" width="100%" style="max-height:160mm"><defs><marker id="a" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#A39C91"/></marker></defs>{''.join(svg)}</svg>
</div><div>
<div class="k">Room schedule</div>
<table><tr><th>Room</th><th>Operator</th><th class="n">m²</th></tr>{tbl}<tr class="t"><td>Total (net)</td><td></td><td class="n">~{tot}</td></tr></table>
<div class="lg"><div><i style="background:#E0301E"></i>HYROBX (exclusive)</div><div><i style="background:#B9AFA2"></i>CLUB 1062 (exclusive)</div><div><i style="background:#F2A23A"></i>Shared · costs 50/50</div></div>
<div class="k" style="margin-top:5mm">HYROBX room · 4 modes</div>
<div class="mode"><div><b>Hot performance</b>: red light on, 30–34 °C · hot strength, hot kettlebell</div><div><b>Hybrid arena</b>: turf down, heat off · sleds, Ski/Row, wall balls + outdoor runs</div><div><b>Mobility</b>: turf rolled away, mats, warm</div><div><b>Mind &amp; recovery</b>: curtains closed, projection, red glow</div></div>
<div class="note">Schematic only: not a surveyed building. Final layout depends on the property. Requirements: ground floor, ceiling ≥ 3 m, power for the hot ceiling (~15–20 kW), licence of use for fitness + coffee counter. Acoustic wall (double stud + insulation) between HYROBX and Reformer.</div>
<div class="note">December 2026 · preliminary, non-binding</div>
</div></section></body></html>"""
out = Path(__file__).resolve().parents[1] / "CLUB1062-HYROBX-hub-2D-plan.html"
out.write_text(html, encoding="utf-8")
print("saved", out)
