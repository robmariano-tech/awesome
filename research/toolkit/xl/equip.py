from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
OUT='/home/user/awesome/research/HYROBX-equipment-price-options.xlsx'
EUR='€#,##0;[Red]-€#,##0'
wb=Workbook(); ws=wb.active; ws.title='Price options'
BLUE=Font(color='1F4E9E'); BOLD=Font(bold=True); H=Font(bold=True,size=14); GREY=Font(color='777777',italic=True,size=9)
IN=PatternFill('solid',fgColor='FFF4D6'); HEAD=PatternFill('solid',fgColor='1C1C1E'); SUB=PatternFill('solid',fgColor='EFEDE8'); NK=PatternFill('solid',fgColor='FDE7DA'); TOT=PatternFill('solid',fgColor='E3F0E6')
WH=Font(color='FFFFFF',bold=True)
ws['A1']='HYROBX ground floor — equipment price options (full commercial / list prices, incl. 19% VAT)'; ws['A1'].font=H
ws['A2']='Yellow = editable. Prices from the brands\' EU web shops, Nov 2026; "est." = my estimate. Paste the BLK BOX quote in row 5 when it arrives — it replaces the rig estimate in all options.'; ws['A2'].font=GREY
ws['A4']='BLK BOX quote received (rig + cables, incl. VAT) — leave 0 until it arrives'; ws['A4'].font=BOLD
ws['B5']=0; ws['B5'].fill=IN; ws['B5'].number_format=EUR; ws['B5'].font=BLUE; ws['A5']='→ BLK BOX quote total'
hdr=['Item','Lean · qty','Lean · unit','Lean · total','Mid · qty','Mid · unit','Mid · total','Premium · qty','Premium · unit','Premium · total','Nike · unit (free weights only)','Nike · total','Source / note']
r=7
for c,t in enumerate(hdr,1):
    x=ws.cell(r,c,t); x.font=WH; x.fill=HEAD; x.alignment=Alignment(wrap_text=True,vertical='center')
ws.row_dimensions[r].height=32
items=[
 ('CARDIO — the "engine"',None),
 ('Curved treadmill',(2,3500),(2,5018),(2,8865.5),None,'Lean: AssaultRunner Pro-type (est.) · Mid: AssaultRunner Elite ~€3,950 ex VAT · Premium: Woodway Curve €8,865.50'),
 ('Concept2 SkiErg + floor stand',(2,1400),(2,1400),(2,1400),None,'Concept2 EU'),
 ('Concept2 RowErg',(2,1200),(2,1200),(2,1200),None,'Concept2 EU'),
 ('Air bike',(2,887),(2,979),(2,1500),None,'Rogue Echo €886.55 · Assault Classic €979 · Assault Elite (est.)'),
 ('Concept2 StrengthErg',(2,1895),(2,1895),(2,1895),None,'Concept2 EU'),
 ('STRENGTH — rig & platforms',None),
 ('BLK BOX wall rig (5 bays, 6 m)',(1,6807),(1,6807),(1,6807),None,'Quoted online €6,807.16 — replaced by the real quote (row 5)'),
 ('Cable column / pulley in rack bays',(1,2000),(3,2000),(3,2500),None,'Estimate — ask BLK BOX'),
 ('Lifting platform',(2,800),(3,800),(3,1100),None,'est.'),
 ('Landmine attachment',(2,150),(2,150),(2,250),None,'est.'),
 ('FREE WEIGHTS — Nike Strength can replace this block',None),
 ('Barbells (2 × 20 kg, 2 × 15 kg)',(4,300),(4,400),(4,550),345,'Nike Shield 20 kg €360 / 15 kg €330'),
 ('Barbell holder / plate tree',(1,250),(1,400),(1,600),250,'Nike plate tree & barbell holder €250'),
 ('Bumper plates ~400 kg (price per kg)',(400,3),(400,3.5),(400,5),4.5,'Nike Rubber Bumper from €45 per plate (per-kg est.)'),
 ('Dumbbells 2.5–30 kg, 12 pairs + rack (set)',(1,1600),(1,2000),(1,3500),2400,'Nike Grind dumbbells + storage rack €350 (set est.)'),
 ('Kettlebells 8–32 kg (16 bells)',(16,60),(16,80),(16,110),65,'Nike rubber-coated from €35 (avg est.)'),
 ('Adjustable bench',(4,250),(4,350),(4,600),600,'Nike adjustable €600 (€510 on sale)'),
 ('Soft plyo box',(4,150),(4,200),(4,275),275,'Nike soft plyo €275 (€220 on sale)'),
 ('Heavy sandbag 20/30/40/50 kg',(4,110),(4,125),(4,175),175,'Nike sandbag from €150 (est. avg)'),
 ('Barbell collars (pairs)',(4,25),(4,35),(4,50),50,'Nike collars €50'),
 ('HYROX — official race equipment',None),
 ('HYROX sled (Centr) + pull rope',(2,710),(2,710),(2,710),None,'Centr × HYROX €469.95 + €239.95'),
 ('Wall balls 4/6/9 kg + slam balls',(8,80),(8,80),(8,90),None,'Centr wall ball from €79.95'),
 ('Wall-ball target 2.70/3.00 m',(2,130),(2,130),(2,130),None,'Centr €129.95'),
 ('Turf with lane marks (m²)',(28,45),(28,60),(28,75),None,'7.3 × 3.9 m'),
 ('FLOOR, SCREENS, LOOK',None),
 ('Sports rubber floor (m²)',(107,35),(107,45),(107,65),None,'Premium incl. acoustic layer (est.)'),
 ('Screens + cameras + mini PC',(1,2000),(1,4200),(1,6000),None,'est.'),
 ('Sound system + neon logo',(1,1500),(1,2800),(1,4000),None,'est.'),
]
first=r+1; rows=[]; nikerows=[]
for it in items:
    r+=1
    if it[1] is None:
        ws.cell(r,1,it[0]).font=BOLD
        for c in range(1,14): ws.cell(r,c).fill=NK if 'Nike' in it[0] else SUB
        continue
    name,lean,mid,prem,nike,note=it; ws.cell(r,1,name)
    for k,(q,u) in enumerate([lean,mid,prem]):
        cq=2+3*k; ws.cell(r,cq,q).fill=IN; ws.cell(r,cq+1,u).fill=IN; ws.cell(r,cq+1).number_format=EUR
        ws.cell(r,cq,q).font=BLUE; ws.cell(r,cq+1).font=BLUE
        f=f'=B{r}*C{r}' if k==0 else (f'=E{r}*F{r}' if k==1 else f'=H{r}*I{r}')
        if name.startswith('BLK BOX'): f=f'=IF($B$5>0,0,{f[1:]})'
        if name.startswith('Cable column'): f=f'=IF($B$5>0,0,{f[1:]})'
        ws.cell(r,cq+2,f).number_format=EUR
    if nike is not None:
        ws.cell(r,11,nike).fill=IN; ws.cell(r,11).font=BLUE; ws.cell(r,11).number_format=EUR
        ws.cell(r,12,f'=E{r}*K{r}').number_format=EUR; nikerows.append(r)
    ws.cell(r,13,note).font=GREY; rows.append(r)
last=r
r+=1; ws.cell(r,1,'BLK BOX quote (replaces rig + cables when filled in)')
for col in 'DGJ': ws[f'{col}{r}']='=$B$5'; ws[f'{col}{r}'].number_format=EUR
quoterow=r
r+=2
ws.cell(r,1,'TOTAL incl. VAT').font=BOLD
for col in 'DGJ':
    ws[f'{col}{r}']=f'=SUM({col}{first}:{col}{quoterow})'; ws[f'{col}{r}'].number_format=EUR; ws[f'{col}{r}'].font=BOLD; ws[f'{col}{r}'].fill=TOT
tot=r; r+=1
ws.cell(r,1,'TOTAL ex VAT (what the business really pays if it reclaims VAT)')
for col in 'DGJ': ws[f'{col}{r}']=f'={col}{tot}/1.19'; ws[f'{col}{r}'].number_format=EUR
r+=2
ws.cell(r,1,'NIKE VARIANT — Mid option with the free weights from Nike Strength').font=BOLD
r+=1; ws.cell(r,1,'Free weights in Mid (standard brands)'); fwm=r
ws[f'G{r}']='='+'+'.join(f'G{x}' for x in nikerows); ws[f'G{r}'].number_format=EUR
r+=1; ws.cell(r,1,'Same free weights from Nike Strength'); fwn=r
ws[f'G{r}']=f'=SUM(L{nikerows[0]}:L{nikerows[-1]})'; ws[f'G{r}'].number_format=EUR
r+=1; ws.cell(r,1,'Difference (Nike − standard)')
ws[f'G{r}']=f'=G{fwn}-G{fwm}'; ws[f'G{r}'].number_format=EUR
r+=1; ws.cell(r,1,'TOTAL Mid with Nike free weights, incl. VAT').font=BOLD
ws[f'G{r}']=f'=G{tot}-G{fwm}+G{fwn}'; ws[f'G{r}'].number_format=EUR; ws[f'G{r}'].font=BOLD; ws[f'G{r}'].fill=TOT
r+=2
for t in ['Notes',
 '• Nike Strength sells free weights, benches, boxes and simple racks — no cardio machines, no wall rig with cables, no race-spec HYROX sled. The engine, rig and HYROX gear stay with Concept2, BLK BOX and Centr in every option.',
 '• Nike is built and priced mainly for home / light-commercial use: check warranty for commercial use before ordering for a studio with ~150 classes a month.',
 '• Nike Black Friday sale (up to 40% off selected items) runs until 30.11.2026; prices above are regular prices unless marked.',
 '• Ask every supplier for a bundled studio quote: usually 10–15% below list. A Nike / BLK BOX sponsorship or brand partnership could reduce cost further.']:
    ws.cell(r,1,t).font=BOLD if t=='Notes' else GREY; r+=1
ws.column_dimensions['A'].width=50
for c,w in zip('BCDEFGHIJKLM',[8,10,11,8,10,11,8,10,11,12,11,70]): ws.column_dimensions[c].width=w
ws.freeze_panes='B8'
wb.save(OUT)
