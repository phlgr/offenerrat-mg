import re,glob,json,collections,sys,os
S=sys.argv[1]
sess=json.load(open(f'{S}/sessions.json'))
def norm(t):
  t=re.sub(r'-\n\s*(?=[a-zäöüß])','',t); t=re.sub(r'\n\s*(Seite )?\d+\s*\n','\n',t); return re.sub(r'\s+',' ',t)
PR=[('CDU',r'\bCDU\b'),('SPD',r'\bSPD\b'),('Grüne',r'GR[ÜU]NE|Grüne|Grünen|B[ÜU]NDNIS|Bündnis'),('FDP',r'\bFDP\b'),('Linke',r'LINKE|Linke|LiNKE'),('AfD',r'\bAfD\b'),('FWG',r'\bFWG\b'),('Piraten',r'Piraten'),('Volt',r'VOLT|Volt\b')]
def parties(s):
  ps=[p for p,r in PR if re.search(r,s)]
  if 'FDP' in ps and 'Volt' in ps and len(ps)==2: return ['FDP']
  return ps
def wp(iso):
  y,m=int(iso[:4]),int(iso[5:7]);d=(y,m)
  for k,v in [((2025,11),'XI'),((2020,11),'X'),((2014,7),'IX'),((2009,11),'VIII'),((2004,11),'VII')]:
    if d>=k: return v
  return 'VI'
TOP={
'Haushalt & Finanzen':r'außerplanmäßig|überplanmäßig|sparkasse|dringlichkeitsentscheidung|haushalt|finanz|steuer|gebühr|jahresabschluss|jahresrechnung|kredit|konsolid|sondervermögen',
'Stadtentwicklung & Bauen':r'stadtteil|wohnumfeld|masterplan|denkmal|verwaltungsgebäude|rathaus|bebauungsplan|flächennutzungsplan|stadtentwicklung|städtebau|quartier|innenstadt|sanierungsgebiet|wohnungsbau|wohnraum|bauvorhaben',
'Verkehr & Mobilität':r'verkehr|radweg|fahrrad|öpnv|\bbus|parken|parkplatz|mobilität|bahnhof|straßenbau',
'Umwelt, Klima & Energie':r'abfall|müll|entsorgung|abwasser|friedhof|klima|umwelt|\bbäume|baumschutz|natur|co2|emission|solar|photovoltaik|energie',
'Schule & Bildung':r'schule|bildung|ganztag|gymnas|grundschul|schulbau',
'Kinder, Jugend & Familie':r'\bkita|kindertages|jugend|kinder|familie',
'Soziales & Gesundheit':r'corona|pandemie|covid|begegnung|betreuung|ehrenamt|sozial|gesundheit|senior|armut|pflege|obdach|inklusion|gleichstell',
'Migration & Integration':r'flücht|asyl|integration|migra|geflüchtet',
'Sicherheit & Ordnung':r'ordnungsdienst|sicherheit|polizei|feuerwehr|kriminal|rettungsdienst|katastrophenschutz',
'Wirtschaft & Digitales':r'touris|verkaufsstellen|marketing|mgmg|ratsinformation|desksharing|wirtschaft|digital|gewerbe|ewmg|wfmg|breitband|einzelhandel|arbeitsplätze',
'Kultur & Sport':r'kultur|theater|museum|\bsport|bäder|musik|stadion|borussia|bibliothek',
'Stadtwerke & Beteiligungen':r'nvv|\bngn|stadtwerke|\bmags\b|gesellschaftsvertrag|aufsichtsrat|\bgmbh',
'Rat, Gremien & Personal':r'satzung für die|richtlinien für die fraktionen|städtetag|schiedsperson|zusatzname|anregung an den rat|niederschrift|ehrenbürger|umbesetzung|benennung|beigeordnete[nr]? |sachkundige|wahl der|wahl des|neuwahl|hare|entsendung|vertreter\*?innen in',
}
TOPK=list(TOP)
BOIL=re.compile(r'ausschuss für finanzen[\w ,\-]*|berichterstattung:[^.]{0,60}|stadtdirektor und -?kämmerer|ausschuss für [a-zäöüß ,\-]{0,90}?(?=empf|hat|beschl|\.|$)|hauptausschuss|haushaltsmittel|haushaltsrechtlich|finanzielle auswirkung\w*|finanzierung ist|im haushalt',re.I)
def topic(title,body):
  sc=collections.Counter(); tl=BOIL.sub(' ',title.lower()); bl=BOIL.sub(' ',body.lower())
  for k,r in TOP.items(): sc[k]=len(re.findall(r,tl))
  k,v=sc.most_common(1)[0]
  if v>0: return k
  bl=bl[:2500]
  for k,r in TOP.items(): sc[k]=len(re.findall(r,bl))
  k,v=sc.most_common(1)[0]
  return k if v>=3 else 'Sonstiges'
SP=re.compile(r'\b(?:RH|RF|Rh\.|Rf\.|Ratsherr|Ratsfrau|Bürgermeister(?:in)?|Bgm\.?)\s+((?:Dr\.\s+)?[A-ZÄÖÜ][\wäöüßé\-]+(?:-[A-ZÄÖÜ][\wäöüß]+)?)\s*(?:\(|,)\s*([^),;:]{2,45})[),]')
members=collections.defaultdict(collections.Counter)
NAMEONLY=re.compile(r'\b(?:RH|RF|Rh\.|Rf\.|Ratsherr|Ratsfrau|Bürgermeister(?:in)?)\s+((?:Dr\.\s+)?(?:[A-Z]\.\s)?[A-ZÄÖÜ][\wäöüßé\-]+)')
NM=json.load(open(f'{S}/namemap.json')) if os.path.exists(f'{S}/namemap.json') else {}
def lookup(n,w):
  d=NM.get(n.replace('Dr. ',''))
  if not d: return None
  return d.get(w) or max(d.get('_all',{'?':0}).items(),key=lambda kv:kv[1])[0]
recs=dict(sessions=[],speech=[],motions=[],votes=[],disrupt=[])
DIS=[('Geschäftsordnungsantrag',r'geschäftsordnungsantrag|zur geschäftsordnung'),('Persönliche Erklärung',r'persönliche erklärung'),('Zwischenruf',r'zwischenruf'),('Ordnungsruf',r'ordnungsruf'),('Getrennte/geheime Abstimmung beantragt',r'beantragt (?:eine )?(?:getrennte|geheime|namentliche) abstimmung|(?:getrennte|geheime|namentliche) abstimmung beantragt')]
for x in sess:
  d,m,y=x['date'].split('.'); iso=f'{y}-{m}-{d}'
  dur=None
  if x['start'] and x['end']:
    a=[int(v) for v in x['start'].split(':')]; b=[int(v) for v in x['end'].split(':')]; dur=(b[0]*60+b[1])-(a[0]*60+a[1]); dur=dur if dur>0 else None
  f=f'{S}/txt/{iso}.txt'
  srec=dict(d=iso,wp=wp(iso),dur=dur,prot=os.path.exists(f))
  recs['sessions'].append(srec)
  if not srec['prot']: continue
  t=norm(open(f).read()); srec['words']=len(t.split())
  # skip TOC: body starts at first Abstimmungsergebnis minus ~ 3000 chars? use position of "Tagesordnung" end: first occurrence of 'Abstimmungsergebnis'
  first=t.find('Abstimmungsergebnis')
  # body start = last occurrence of first item heading pattern before first vote
  segs=re.split(r'Abstimmungsergebnis',t)
  # first segment includes attendance+TOC: keep only last 3000 chars
  segs[0]=segs[0][-3000:]
  lasttp=None
  for i,seg in enumerate(segs):
    if i>0:
      r=seg[:200].lower()
      if 'kenntnis' in r[:60]: c='Kenntnisnahme'
      elif re.search(r'abgelehnt|nicht beschlossen|nicht be- schlossen',r[:120]): c='Abgelehnt'
      elif 'einstimmig' in r[:90]: c='Einstimmig'
      elif re.search(r'mehrheit|ja-stimmen|beschlossen|zugestimmt',r[:120]): c='Mehrheitlich'
      elif re.search(r'vertagt|zurückgestellt|zurückgezogen|verwiesen|abgesetzt|geschoben',r[:120]): c='Vertagt'
      else: c='Sonstiges'
      prev=segs[i-1]; title=prev[:200] if i>1 else prev[-1200:]
      tp=topic(title,prev)
      if len(prev)<400 and i>1 and lasttp: tp=lasttp
      lasttp=tp
      recs['votes'].append([iso,c,tp])
      mm=re.findall(r'Antrag (?:der|des|von) ([^;:]{3,90}?) vom (\d\d\.\d\d\.\d{4})',prev[:1500])
      if mm:
        ps=parties(mm[0][0])
        if ps: recs['motions'].append([iso,ps,tp,c,mm[0][1]])
    if i==len(segs)-1: continue
    title=seg[:200] if i>0 else seg[-1200:]
    nxt=segs[i+1][:0]
    tp=topic(title,seg)
    seen=set()
    for mt in SP.finditer(seg):
      ps=parties(mt.group(2))
      if len(ps)!=1: continue
      name=mt.group(1).replace('Dr. ','Dr. ')
      if name in('Herr','Frau','Oberbürgermeister'): continue
      members[(name.replace('Dr. ',''),srec['wp'])][ps[0]]+=1
      if name.replace('Dr. ','') not in seen: seen.add(name.replace('Dr. ','')); recs['speech'].append([iso,name.replace('Dr. ',''),ps[0],tp])
    if NM:
      for mt in NAMEONLY.finditer(seg):
        n=mt.group(1).replace('Dr. ','')
        if n in seen or n in ('Herr','Frau'): continue
        pp=lookup(n,srec['wp'])
        if pp: seen.add(n); recs['speech'].append([iso,n,pp,tp])
    # disruptions
    low=seg.lower()
    for typ,rx in DIS:
      for md in re.finditer(rx,low):
        ctx=seg[max(0,md.start()-220):md.end()+60]
        sp=list(NAMEONLY.finditer(ctx)); who=None; off=md.start()-max(0,md.start()-220)
        sp=[q for q in sp if lookup(q.group(1).replace('Dr. ',''),srec['wp'])]
        if sp:
          q=min(sp,key=lambda q:abs(q.start()-off)); n=q.group(1).replace('Dr. ','')
          who=[n,lookup(n,srec['wp'])]
        else:
          ps=parties(ctx[150:300])
          if len(ps)==1: who=[None,ps[0]]
        recs['disrupt'].append([iso,typ,who[0] if who else None,who[1] if who else None,tp])
# normalize motions dedupe by (iso, date, parties)
u={};[u.setdefault((m[0],m[4],tuple(m[1])),m) for m in recs['motions']]; recs['motions']=list(u.values())
recs['topics']=TOPK+['Sonstiges']
nm=collections.defaultdict(dict)
for (n,w),c in members.items():
  nm[n][w]=c.most_common(1)[0][0]; nm[n].setdefault('_all',collections.Counter()).update(c)
json.dump(nm,open(f'{S}/namemap.json','w'),ensure_ascii=False)
# dedupe disruptions per session/type/name
u={};[u.setdefault((r[0],r[1],r[2] or id(r)),r) for r in recs['disrupt']]; recs['disrupt']=list(u.values())
json.dump(recs,open(f'{S}/records.json','w'),ensure_ascii=False)
C=collections.Counter
print('speech',len(recs['speech']),'members',len(set(r[1] for r in recs['speech'])))
print(C(r[3] for r in recs['speech']).most_common())
print('votes',len(recs['votes']),C(r[2] for r in recs['votes']).most_common(6))
print('motions',len(recs['motions']))
print('disrupt',len(recs['disrupt']),C((r[1],r[3]) for r in recs['disrupt']).most_common(30))
print(C((r[1],r[2]) for r in recs['speech']).most_common(25))
