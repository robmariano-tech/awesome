from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter as L
OUT='/home/user/awesome/research/HYROBX-house-business-model.xlsx'
wb=Workbook()
EUR='€#,##0;[Red]-€#,##0'; PCT='0%'; NUM='#,##0'
BLUE=Font(color='1F4E9E',bold=True); BOLD=Font(bold=True); H=Font(bold=True,size=14); GREY=Font(color='777777',italic=True,size=9)
INFILL=PatternFill('solid',fgColor='FFF4D6'); HEAD=PatternFill('solid',fgColor='1C1C1E'); SUB=PatternFill('solid',fgColor='EFEDE8'); KEY=PatternFill('solid',fgColor='E3F0E6')
WH=Font(color='FFFFFF',bold=True)

# ---------------- Inputs ----------------
ws=wb.active; ws.title='Inputs'
ws['A1']='Blue and The Bear × HYROBX — business model inputs'; ws['A1'].font=H
ws['A2']='Yellow cells are assumptions: change them and every sheet updates. Amounts are per month and net of VAT unless stated. Estimates, not quotes — replace with real figures when you have them.'; ws['A2'].font=GREY
I={}; r=4
def sec(t):
    global r
    ws.cell(r,1,t).font=WH
    for c in range(1,4): ws.cell(r,c).fill=HEAD
    r+=1
def inp(key,label,val,fmt=EUR,note=''):
    global r
    ws.cell(r,1,label); c=ws.cell(r,2,val); c.font=BLUE; c.fill=INFILL; c.number_format=fmt
    ws.cell(r,3,note).font=GREY; I[key]=f"Inputs!$B${r}"; r+=1
sec('REFORMER STUDIO (their concept, ground floor)')
inp('mach','Machines',12,NUM,'Their plan: 12 Megacore. 11 if machine 6 is removed from the opening')
inp('cpw','Classes per week',38,NUM,'e.g. 6 a day Mon–Fri + 4 Sat + 4 Sun')
inp('wpm','Weeks per month',4.33,'0.00')
inp('price','Average net revenue per visit',22,EUR,'After VAT, discounts, Urban Sports Club / ClassPass. Ask their price list')
inp('occ0','Occupancy in month 1',0.30,PCT)
inp('occM','Occupancy when mature',0.70,PCT,'Good boutique studios: 60–75%')
inp('mtm','Months until mature',12,NUM)
inp('inst','Instructor cost per class',40,EUR,'Freelance reformer instructor in Berlin')
inp('cafe0','Café profit in month 1',0,EUR,'Café revenue minus goods and café-only costs')
inp('cafeM','Café profit when mature',1500,EUR,'9–11 seats + take-away')
sec('HOUSE FIXED COSTS')
inp('rent','Warm rent (whole house)',5750,EUR,'Their figure: €5,500–6,000 warm')
inp('mgr','House manager salary incl. employer costs',5000,EUR,'Market rate; ~€4,000 gross + ~21% employer costs')
inp('staff','Front desk / café staff',5000,EUR,'Part-time / mini-jobs to cover opening hours')
inp('other','Electricity, marketing, software, cleaning, insurance, accountant',4000,EUR)
sec('OPENING BUDGET & FINANCING')
inp('cap_mach','Reformer machines',50000,EUR,'Their figure')
inp('cap_fit','Fit-out: bar, café, glass wall, lighting, floor, signs, changing rooms',115000,EUR,'Estimate €80–150k — ask their budget')
inp('cap_dep','Rent deposit',17250,EUR,'Usually 3 months')
inp('cap_mkt','Pre-opening marketing & launch',8000,EUR)
inp('own','Their own cash',30000,EUR,'Check with them')
inp('loan','Loan used',250000,EUR,'Approved up to €300k')
inp('rate','Loan interest rate per year',0.06,'0.0%')
inp('yrs','Loan term (years)',7,NUM)
sec('HYROBX (only in the "House + HYROBX" sheet)')
inp('hyM','HYROBX revenue when mature',26400,EUR,'Group classes ~€16.4k + semi-private / PT ~€10k (earlier estimate)')
inp('hy0','HYROBX revenue in month 1 (% of mature)',0.35,PCT)
inp('hymtm','HYROBX months until mature',12,NUM)
inp('hyfix','HYROBX fixed direct costs (group coaches, software, maintenance)',7500,EUR)
inp('hyvar','HYROBX variable costs (% of revenue, PT coach pay)',0.18,PCT)
inp('hyx','Extra house costs because of HYROBX (cleaning, energy, desk)',1500,EUR)
inp('hycap','HYROBX equipment + fit-out',65000,EUR,'Lean scenario B ~€50–63k + flooring')
inp('hyloan','…financed by an extra loan of',65000,EUR,'Same rate and term as above')
sec('PARTNERSHIP — what Rob gets')
inp('robcash','Rob\'s cash into the house',0,EUR)
inp('pctA','A · Rob\'s share of the whole house (their offer)',0.25,PCT)
inp('pctB','B · Alternative share of the whole house',0.40,PCT)
inp('pctC','C · Rob\'s share of a separate HYROBX unit',0.60,PCT,'HYROBX unit pays the house a space fee (below)')
inp('fee','   …space fee HYROBX pays the house (% of HYROBX revenue)',0.15,PCT)
inp('pctD','D · Rob gets this % of HYROBX revenue (no ownership)',0.25,PCT)
inp('wcap','Fair-share check: weight of capital & risk',0.5,PCT,'The rest is weighted by who creates the profit')
inp('loanrisk','Fair-share check: count loan risk as capital at',0.25,PCT,'Whoever signs the loan carries this risk')
ws.column_dimensions['A'].width=62; ws.column_dimensions['B'].width=14; ws.column_dimensions['C'].width=70

def months_sheet(name,with_hy):
    s=wb.create_sheet(name)
    s['A1']=('Their concept alone — reformer studio + café, basement unused' if not with_hy else 'The house with HYROBX — reformer studio + café + HYROBX'); s['A1'].font=H
    s['A2']='Monthly, net of VAT, before tax. Months 1–24 from opening.'; s['A2'].font=GREY
    hdr=4; s.cell(hdr,1,'Line').font=WH
    for m in range(1,25): c=s.cell(hdr,2+m,f'M{m}'); c.font=WH; c.alignment=Alignment(horizontal='center')
    s.cell(hdr,27,'Year 1').font=WH; s.cell(hdr,28,'Year 2').font=WH; s.cell(hdr,2,'').font=WH
    for c in range(1,29): s.cell(hdr,c).fill=HEAD
    rows={}; rr=[hdr+1]
    def line(key,label,f,fmt=EUR,total=True,bold=False,fill=None):
        r=rr[0]; s.cell(r,1,label)
        if bold: s.cell(r,1).font=BOLD
        for m in range(1,25):
            col=L(2+m); prev=L(1+m)
            c=s.cell(r,2+m,'='+f(m,col,prev)); c.number_format=fmt
            if bold: c.font=BOLD
            if fill: c.fill=fill
        if total:
            for k,(a,b) in enumerate([(3,14),(15,26)]):
                c=s.cell(r,27+k,f'=SUM({L(a)}{r}:{L(b)}{r})'); c.number_format=fmt; c.font=BOLD
        if fill: s.cell(r,1).fill=fill
        rows[key]=r; rr[0]+=1
    def blank(t=None):
        if t: s.cell(rr[0],1,t).font=BOLD; [setattr(s.cell(rr[0],c),'fill',SUB) for c in range(1,29)]
        rr[0]+=1
    R=lambda k,col: f'{col}{rows[k]}'
    ramp=lambda m,mt: f'MIN(1,({m}-1)/MAX(1,{mt}-1))'
    blank('Reformer studio')
    line('occ','Occupancy',lambda m,c,p:f"{I['occ0']}+({I['occM']}-{I['occ0']})*{ramp(m,I['mtm'])}",PCT,False)
    line('places','Places per month',lambda m,c,p:f"{I['mach']}*{I['cpw']}*{I['wpm']}",NUM)
    line('visits','Visits',lambda m,c,p:f"{R('places',c)}*{R('occ',c)}",NUM)
    line('rev','Studio revenue',lambda m,c,p:f"{R('visits',c)}*{I['price']}")
    line('cafe','Café profit',lambda m,c,p:f"{I['cafe0']}+({I['cafeM']}-{I['cafe0']})*{ramp(m,I['mtm'])}")
    line('instr','Instructors',lambda m,c,p:f"-{I['cpw']}*{I['wpm']}*{I['inst']}")
    line('scontr','Studio + café contribution',lambda m,c,p:f"{R('rev',c)}+{R('cafe',c)}+{R('instr',c)}",bold=True)
    if with_hy:
        blank('HYROBX')
        line('hyr','HYROBX ramp (% of mature)',lambda m,c,p:f"{I['hy0']}+(1-{I['hy0']})*{ramp(m,I['hymtm'])}",PCT,False)
        line('hyrev','HYROBX revenue',lambda m,c,p:f"{I['hyM']}*{R('hyr',c)}")
        line('hycost','HYROBX direct costs',lambda m,c,p:f"-({I['hyfix']}+{I['hyvar']}*{R('hyrev',c)})")
        line('hyx','Extra house costs for HYROBX',lambda m,c,p:f"-{I['hyx']}")
        line('hycontr','HYROBX contribution',lambda m,c,p:f"{R('hyrev',c)}+{R('hycost',c)}+{R('hyx',c)}",bold=True)
    blank('Shared house costs')
    line('rent','Warm rent',lambda m,c,p:f"-{I['rent']}")
    line('mgr','House manager',lambda m,c,p:f"-{I['mgr']}")
    line('staff','Front desk / café staff',lambda m,c,p:f"-{I['staff']}")
    line('other','Other running costs',lambda m,c,p:f"-{I['other']}")
    blank('Result')
    hy=lambda c:(f"+{R('hycontr',c)}" if with_hy else '')
    line('op','Operating result (before loan & tax)',lambda m,c,p:f"{R('scontr',c)}{hy(c)}+{R('rent',c)}+{R('mgr',c)}+{R('staff',c)}+{R('other',c)}",bold=True)
    pay=f"PMT({I['rate']}/12,{I['yrs']}*12,-{I['loan']})"
    if with_hy: pay=f"({pay}+PMT({I['rate']}/12,{I['yrs']}*12,-{I['hyloan']}))"
    line('loanp','Loan repayment',lambda m,c,p:f"-{pay}")
    line('net','Result after loan',lambda m,c,p:f"{R('op',c)}+{R('loanp',c)}",bold=True,fill=KEY)
    capex=f"({I['cap_mach']}+{I['cap_fit']}+{I['cap_dep']}+{I['cap_mkt']}"+(f"+{I['hycap']}" if with_hy else '')+")"
    funds=f"({I['own']}+{I['loan']}+{I['robcash']}"+(f"+{I['hyloan']}" if with_hy else '')+")"
    line('cash','Cash in the bank (after opening spend)',lambda m,c,p:(f"{funds}-{capex}+{R('net',c)}" if m==1 else f"{p}{rr[0]}+{R('net',c)}"),total=False,bold=True)
    s.column_dimensions['A'].width=42; s.column_dimensions['B'].width=2
    for m in range(3,29): s.column_dimensions[L(m)].width=10.5
    s.freeze_panes='C5'
    return s,rows,capex,funds
sA,rA,capA,funA=months_sheet('Their concept alone',False)
sB,rB,capB,funB=months_sheet('House + HYROBX',True)
A="'Their concept alone'"; Bn="'House + HYROBX'"

# ---------------- Rob's share ----------------
f=wb.create_sheet('Rob share')
f['A1']="Is 25% fair? — what Rob receives under different deals"; f['A1'].font=H
f['A2']='Based on the "House + HYROBX" sheet. Month 24 = mature. Profit shares are paid only from profit; a loss year pays €0.'; f['A2'].font=GREY
def row(r,label,formula,fmt=EUR,bold=False,note=''):
    f.cell(r,1,label); c=f.cell(r,2,'='+formula); c.number_format=fmt
    if bold: f.cell(r,1).font=BOLD; c.font=BOLD
    f.cell(r,3,note).font=GREY
m24='Z'
f['A4']='WHO CREATES THE PROFIT (month 24)'; f['A4'].font=WH
for c in range(1,4): f.cell(4,c).fill=HEAD
row(5,'Reformer studio + café contribution',f"{Bn}!{m24}{rB['scontr']}",note='Revenue minus instructors (before shared costs)')
row(6,'HYROBX contribution',f"{Bn}!{m24}{rB['hycontr']}",note='Revenue minus its own coaches and extra costs')
row(7,'HYROBX share of what pays the house',"B6/(B5+B6)",PCT,True)
row(8,'House result after loan, month 24',f"{Bn}!{m24}{rB['net']}",bold=True)
row(9,'Their concept alone, result after loan, month 24',f"{A}!{m24}{rA['net']}")
row(10,'Profit HYROBX adds to the house each month',"B8-B9",bold=True,note='Includes the HYROBX loan repayment')
f['A12']='WHO PUTS IN CAPITAL & RISK'; f['A12'].font=WH
for c in range(1,4): f.cell(12,c).fill=HEAD
row(13,'Their cash + loan risk counted as capital',f"{I['own']}+{I['loanrisk']}*({I['loan']}+{I['hyloan']})",note='They sign the loan')
row(14,"Rob's cash",f"{I['robcash']}")
row(15,"Rob's share of capital & risk","B14/(B13+B14)",PCT)
row(16,'Fair-share estimate for Rob',f"{I['wcap']}*B15+(1-{I['wcap']})*B7",PCT,True,'Weighted: capital & risk vs. who creates the profit. A starting point for talks, not a rule')
f['A18']='WHAT ROB RECEIVES'; f['A18'].font=WH
for c,t in enumerate(['Deal','Year 1','Year 2','Per month at M24'],start=1): f.cell(18,c,t).font=WH
for c in range(1,5): f.cell(18,c).fill=HEAD
Y1=f"{Bn}!AA{rB['net']}"; Y2=f"{Bn}!AB{rB['net']}"; MM=f"{Bn}!{m24}{rB['net']}"
hyrev=lambda col:f"{Bn}!{col}{rB['hyrev']}"; hyc=lambda col:f"{Bn}!{col}{rB['hycontr']}"
hyloanpay=f"PMT({I['rate']}/12,{I['yrs']}*12,-{I['hyloan']})"
deals=[
 ("A · 25% of the whole house (their offer)",f"{I['pctA']}*MAX(0,{Y1})",f"{I['pctA']}*MAX(0,{Y2})",f"{I['pctA']}*MAX(0,{MM})"),
 ("B · Alternative % of the whole house",f"{I['pctB']}*MAX(0,{Y1})",f"{I['pctB']}*MAX(0,{Y2})",f"{I['pctB']}*MAX(0,{MM})"),
 ("C · Separate HYROBX unit: Rob's % after space fee & HYROBX loan",
   f"{I['pctC']}*MAX(0,{hyc('AA')}-{I['fee']}*{hyrev('AA')}-12*{hyloanpay})",
   f"{I['pctC']}*MAX(0,{hyc('AB')}-{I['fee']}*{hyrev('AB')}-12*{hyloanpay})",
   f"{I['pctC']}*MAX(0,{hyc(m24)}-{I['fee']}*{hyrev(m24)}-{hyloanpay})"),
 ("D · % of HYROBX revenue, paid monthly",f"{I['pctD']}*{hyrev('AA')}",f"{I['pctD']}*{hyrev('AB')}",f"{I['pctD']}*{hyrev(m24)}"),
 ("Fair-share estimate (row 16) of the whole house","B16*MAX(0,"+Y1+")","B16*MAX(0,"+Y2+")","B16*MAX(0,"+MM+")"),
]
for i,(lab,a,b,c) in enumerate(deals):
    r=19+i; f.cell(r,1,lab)
    for k,fx in enumerate([a,b,c]): x=f.cell(r,2+k,'='+fx); x.number_format=EUR
f['A25']='Note: option C still leaves the house the space fee plus 40% of HYROBX profit; the reformer studio stays 100% theirs.'; f['A25'].font=GREY
f.column_dimensions['A'].width=62; f.column_dimensions['B'].width=14; f.column_dimensions['C'].width=14; f.column_dimensions['D'].width=18

# ---------------- Overview ----------------
o=wb.create_sheet('Overview',0)
o['A1']='Blue and The Bear × HYROBX — does it make sense?'; o['A1'].font=H
o['A2']='Change the yellow cells on "Inputs". All figures are estimates, before tax.'; o['A2'].font=GREY
for c,t in enumerate(['','Their concept alone','House + HYROBX'],start=1): o.cell(4,c,t).font=WH; o.cell(4,c).fill=HEAD
KP=[('Opening budget',capA,capB),
 ('Money available at opening (own cash + loans)',funA,funB),
 ('Year 1 result after loan',f"{A}!AA{rA['net']}",f"{Bn}!AA{rB['net']}"),
 ('Year 2 result after loan',f"{A}!AB{rA['net']}",f"{Bn}!AB{rB['net']}"),
 ('Monthly result at month 24 (after loan)',f"{A}!Z{rA['net']}",f"{Bn}!Z{rB['net']}"),
 ('Lowest cash in the bank (months 1–24)',f"MIN({A}!C{rA['cash']}:Z{rA['cash']})",f"MIN({Bn}!C{rB['cash']}:Z{rB['cash']})"),
 ('Extra cash needed (if lowest cash < 0)',f"-MIN(0,MIN({A}!C{rA['cash']}:Z{rA['cash']}))",f"-MIN(0,MIN({Bn}!C{rB['cash']}:Z{rB['cash']}))"),
]
for i,(lab,a,b) in enumerate(KP):
    r=5+i; o.cell(r,1,lab)
    for k,fx in enumerate([a,b]): c=o.cell(r,2+k,'='+fx); c.number_format=EUR
pay=f"PMT({I['rate']}/12,{I['yrs']}*12,-{I['loan']})"
fixed=f"({I['cpw']}*{I['wpm']}*{I['inst']}+{I['rent']}+{I['mgr']}+{I['staff']}+{I['other']}-{I['cafeM']})"
cap=f"({I['mach']}*{I['cpw']}*{I['wpm']}*{I['price']})"
o.cell(12,1,'Break-even occupancy of the reformer classes (incl. loan)')
c=o.cell(12,2,f"=({fixed}+{pay})/{cap}"); c.number_format=PCT
c=o.cell(12,3,f"=MAX(0,({fixed}+{pay}+PMT({I['rate']}/12,{I['yrs']}*12,-{I['hyloan']})-'House + HYROBX'!Z{rB['hycontr']})/{cap})"); c.number_format=PCT
o.cell(13,1,'Occupancy assumed when mature'); c=o.cell(13,2,f"={I['occM']}"); c.number_format=PCT; c=o.cell(13,3,f"={I['occM']}"); c.number_format=PCT
o.cell(15,1,'ROB').font=WH
for c in range(1,4): o.cell(15,c).fill=HEAD
o.cell(16,1,'HYROBX share of what pays the house (M24)'); c=o.cell(16,3,"='Rob share'!B7"); c.number_format=PCT
o.cell(17,1,'25% of the house: Rob per month at M24'); c=o.cell(17,3,"='Rob share'!D19"); c.number_format=EUR
o.cell(18,1,'25% of the house: Rob in year 1'); c=o.cell(18,3,"='Rob share'!B19"); c.number_format=EUR
o.cell(19,1,'Fair-share estimate for Rob'); c=o.cell(19,3,"='Rob share'!B16"); c.number_format=PCT
for r in (9,11,12,17,19): o.cell(r,1).font=BOLD
o.column_dimensions['A'].width=58; o.column_dimensions['B'].width=22; o.column_dimensions['C'].width=22
wb.save(OUT); print('saved')
