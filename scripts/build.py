import re,glob,json,collections,sys,os,bisect
S=sys.argv[1]
sess=json.load(open(f'{S}/sessions.json'))
def norm(t):
  t=re.sub(r'-\n\s*(?=[a-zäöüß])','',t); t=re.sub(r'(?<=[a-zäöüß])-\n\s*(?=[A-ZÄÖÜ][a-zäöüß])','-',t); t=re.sub(r'\n\s*(Seite )?\d+\s*\n','\n',t); return re.sub(r'\s+',' ',t)
PR=[('CDU',r'\bCDU\b'),('SPD',r'\bSPD\b'),('Grüne',r'GR[ÜU]NE|Grüne|Grünen|B[ÜU]NDNIS 90|Bündnis 90'),('FDP',r'\bFDP\b'),('Linke',r'LINKE|Linke|LiNKE'),('AfD',r'\bAfD\b'),('FWG',r'\bFWG\b'),('Piraten',r'Piraten|PiPa'),('Volt',r'VOLT|Volt\b'),('Andere',r'B[ÜU]NDNIS DEUTSCHLAND|Bündnis Deutschland|\bALFA\b|\bLKR\b|\bLi[Ll][Oo]\b|[Ff]raktionslos')]
def parties(s):
  ps=[p for p,r in PR if re.search(r,s)]
  if 'Andere' in ps and len(ps)>1: ps.remove('Andere')
  if 'FDP' in ps and 'Volt' in ps and len(ps)==2: return ['FDP']
  return ps
def wp(iso):  # Wahlperiode ab der konstituierenden Sitzung (z. B. 15.10.2004)
  y,m=int(iso[:4]),int(iso[5:7]);d=(y,m)
  for k,v in [((2025,11),'XI'),((2020,11),'X'),((2014,7),'IX'),((2009,11),'VIII'),((2004,10),'VII')]:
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
from names import Resolver,roster,TITLE,GENDER
RAW={}
for x in sess:
  d,m,y=x['date'].split('.'); iso=f'{y}-{m}-{d}'
  if os.path.exists(f'{S}/txt/{iso}.txt'): RAW[iso]=open(f'{S}/txt/{iso}.txt').read()
R=Resolver({iso:roster(r) for iso,r in RAW.items()},wp)
# party right after the name: "(CDU)" or ", CDU," – but not the next person in a list ("…, RH Baues (CDU)")
PTXT=re.compile(r'\s*[\(,]\s*(?!(?:RH|RF|Rh\.|Rf\.|Ratsherr|Ratsfrau|Herr|Frau|Bürgermeister|Oberbürgermeister|Stadt|Beigeordnete)\b)([^(),;:]{2,45})[),]')
# Gender per person from the form of address (RF/Ratsfrau/Bürgermeisterin vs. RH/Ratsherr/Bürgermeister).
# OBS[key][iso] counts the titles a resolved reference used in that session; "Bgm." says nothing about gender.
OBS=collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
GTITLE={t:g for t,g in GENDER.items() if not t.startswith('Bgm')}
def gender_of(k):
  """The MOST RECENT session with a clear majority decides, not the all-time majority, so people whose
  gender changed appear with their current gender throughout."""
  for iso in sorted(OBS.get(k,{}),reverse=True):
    c=OBS[k][iso]
    if c['f']!=c['m']: return 'f' if c['f']>c['m'] else 'm'
  return None
def refs(seg,iso,learn=False):
  """[(pos, member display name or None, stated party or None)] for each title+name reference in seg."""
  out=[]
  for mt in TITLE.finditer(seg):
    text=seg[mt.end():mt.end()+120]
    toks,dr,rest=R.parse(text)
    if not toks or toks[0] in ('Herr','Frau','Oberbürgermeister'): continue
    stated=None; pm=PTXT.match(rest); consumed=text[:len(text)-len(rest)]
    cand=[pm.group(1)] if pm else []
    if ',' in consumed: cand.append(consumed.split(',',1)[1])
    for c in cand:
      ps=parties(c)
      if len(ps)==1: stated=ps[0]; break
    k,_=R.resolve(iso,mt.group(1),text,stated,learn)
    if k is None and R.status=='unknown' and stated and len([t for t in toks if t!=','])==1:
      # not found where expected: the one person with that surname, else a misspelling of someone
      # seated in that session ("Paul" for Pauls). Never invent a surname-only person.
      k=R.unique_surname(toks[0]) or R.near_surname(iso,toks[0],stated)
    if learn and k and mt.group(1) in GTITLE: OBS[k][iso][GTITLE[mt.group(1)]]+=1
    end=mt.end()+len(consumed)+(pm.end() if pm else 0)
    out.append((mt.start(),k,stated,end))
  return out

# --- Wortmeldung or not? -------------------------------------------------------------------------
# Names also appear in attendance lists, committee appointments, election results and conflict-of-
# interest notes. A reference counts as a Wortmeldung if it stands alone (usually with a verb:
# "RH X erklärt …") or belongs to a speaker list ("Diskussionsteilnehmer: RH A (CDU), RH B (SPD)").
# Runs of three or more names without such a header are treated as lists, not speeches.
LISTGAP=re.compile(r'[\s,;/.\-–]*(?:und|sowie)?[\s,;]*(?:\d+\.)?[\s,;]*(?:(?:Bisherige[sr]?|Neue[sr]?|persönlich(?:e[sr]?)?|stellv(?:ertretende[sr]?)?\.?|Stellvertr(?:eter(?:in)?)?\.?|Vertreter(?:in)?|Mitglied(?:er)?|bisher|neu)\s*:?\s*)*[\s,;]*')
SPEAKERHEAD=re.compile(r'(Diskussionsteilnehm\w*(?:\*innen)?|Wortmeldung\w*|Redner(?:liste|innen)?|Es sprechen|beteiligen sich|Zu (?:Tagesordnungs)?[Pp]unkt [\d.]+\s*:)\s*:?')
SENTENCE=re.compile(r'\b(beschlie\w*|beschlossen|Beschluss\w*|Abstimmung\w*|erklärt|fragt|bittet|teilt|stellt|führt|weist|verweist|regt)\b')
def speaker_head(seg,pos):
  """a speaker-list header shortly before pos, with only names/officials in between"""
  win=seg[max(0,pos-400):pos]; ms=list(SPEAKERHEAD.finditer(win))
  return bool(ms) and not SENTENCE.search(win[ms[-1].end():])
NOSPEECH_BEFORE=re.compile(r'(Mitglied(?:er)?|Stellvertret\w*|Stellvertr\.|stellv\.|Vertreter\w*|bisher\w*|anstelle|anstatt|Nachfolge\w*|[Ff]ür|neu\w*|gewählt\w*|benannt\w*|vorgeschlagen\w*|Kandidat\w*|Anwesend\w*|Entschuldigt\w*|Abwesend\w*)\s*:?\s*(?:\d+\.\s*)?$')
NOSPEECH_AFTER=re.compile(r'^[^.]{0,70}?(nicht teil|befangen|=\s*\d+\s*Stimmen|\d+\s*Stimmen|gewählt|benannt|bestellt|entsandt)')
def speaking(seg,rs):
  rs=sorted(rs,key=lambda r:r[0]); flags=[True]*len(rs); i=0; prevhead=False
  while i<len(rs):
    j=i
    while j+1<len(rs) and rs[j+1][0]-rs[j][3]<60 and LISTGAP.fullmatch(seg[rs[j][3]:rs[j+1][0]]): j+=1
    # a speaker list may be split into several runs (e.g. by a line with an official's name)
    head=speaker_head(seg,rs[i][0]) or (i>0 and prevhead and rs[i][0]-rs[i-1][3]<80)
    if j-i+1>=3 and not head:
      for x in range(i,j+1): flags[x]=False
    elif not head:
      for x in range(i,j+1):
        if NOSPEECH_BEFORE.search(seg[max(0,rs[x][0]-40):rs[x][0]]) or NOSPEECH_AFTER.search(seg[rs[x][3]:rs[x][3]+90]): flags[x]=False
    prevhead=head; i=j+1
  return [r for r,f in zip(rs,flags) if f]
WP_ORDER=['VI','VII','VIII','IX','X','XI']
# first Wahlperiode in which a party sat in the Rat Mönchengladbach (AfD and Piraten from 2014)
PARTY_FROM={'AfD':'IX','Piraten':'IX','Volt':'X'}
def party_ok(p,w): return WP_ORDER.index(w)>=WP_ORDER.index(PARTY_FROM.get(p,'VI'))
def party_of(k,w):
  """Fraktion of member k in Wahlperiode w: as stated in that WP, else the nearest WP
  (earlier wins on ties) where it was stated – never a party that wasn't in the council yet."""
  i=WP_ORDER.index(w)
  for dist in range(len(WP_ORDER)):
    for j in (i-dist,i+dist):
      if 0<=j<len(WP_ORDER):
        c=R.party.get((k,WP_ORDER[j]))
        if c:
          p=c.most_common(1)[0][0]
          if party_ok(p,w): return p
  return None
_TL={}
def timeline(k):
  """[(iso, party)] per session in which k's Fraktion is stated. Within a Wahlperiode, an isolated
  label that differs from both the previous and the next labelled session (which agree) is treated
  as a mislabel; anything else stands – so real switches (Gutowski: Piraten -> FDP in Dec 2016) and
  sparse but correct labels (Schoutz: AfD in 2014) are kept."""
  if k not in _TL:
    overall=collections.Counter()
    for c in R.dated.get(k,{}).values(): overall.update(c)
    raw=[]
    for d,c in sorted(R.dated.get(k,{}).items()):
      ok={q:n for q,n in c.items() if party_ok(q,wp(d))}
      if not ok: continue
      top=max(ok.values()); tied=[q for q,n in ok.items() if n==top]
      # tie within a session: stay with the previous session's Fraktion, else the overall dominant one
      p=raw[-1][1] if raw and raw[-1][1] in tied else max(tied,key=lambda q:overall[q])
      raw.append((d,p))
    out=[]
    for i,(d,p) in enumerate(raw):
      prev=raw[i-1] if i>0 and wp(raw[i-1][0])==wp(d) else None
      nxt=raw[i+1] if i+1<len(raw) and wp(raw[i+1][0])==wp(d) else None
      out.append((d,prev[1] if prev and nxt and prev[1]==nxt[1]!=p else p))
    _TL[k]=out
  return _TL[k]
def party_at(k,iso):
  """Fraktion of k at a session: the smoothed stated Fraktion at or before that date within the same
  Wahlperiode (else the next one after it), falling back to party_of for WPs without any label."""
  w=wp(iso); tl=[(d,p) for d,p in timeline(k) if wp(d)==w]
  if not tl: return party_of(k,w)
  before=[p for d,p in tl if d<=iso]
  return before[-1] if before else tl[0][1]
for iso,raw in RAW.items(): refs(norm(raw),iso,learn=True)
R.stats.clear()
members=collections.defaultdict(collections.Counter)
recs=dict(sessions=[],speech=[],motions=[],votes=[],disrupt=[])
KEYS={}  # display name -> member key
DIS=[('Geschäftsordnungsantrag',r'geschäftsordnungsantrag|zur geschäftsordnung'),('Persönliche Erklärung',r'persönliche erklärung'),('Zwischenruf',r'zwischenruf'),('Ordnungsruf',r'ordnungsruf'),('Getrennte/geheime Abstimmung beantragt',r'beantragt (?:eine )?(?:getrennte|geheime|namentliche) abstimmung|(?:getrennte|geheime|namentliche) abstimmung beantragt')]
for x in sess:
  d,m,y=x['date'].split('.'); iso=f'{y}-{m}-{d}'
  dur=None
  if x['start'] and x['end']:
    a=[int(v) for v in x['start'].split(':')]; b=[int(v) for v in x['end'].split(':')]; dur=(b[0]*60+b[1])-(a[0]*60+a[1]); dur=dur if dur>0 else None
  f=f'{S}/txt/{iso}.txt'
  pdf=next((i for i,l in x['docs'] if 'Niederschrift' in l),None)
  srec=dict(d=iso,wp=wp(iso),dur=dur,prot=os.path.exists(f),pdf=pdf)
  recs['sessions'].append(srec)
  if not srec['prot']: continue
  raw=open(f).read(); t=norm(raw); srec['words']=len(t.split())
  # pdftotext separates pages by \f: offsets of each page start in the normalized text
  pstart=[0]; cut=0
  for pg in raw.split('\f')[:-1]: cut+=len(pg)+1; pstart.append(len(norm(raw[:cut])))
  def page(pos): return bisect.bisect_right(pstart,pos)
  # skip TOC: body starts at first Abstimmungsergebnis minus ~ 3000 chars? use position of "Tagesordnung" end: first occurrence of 'Abstimmungsergebnis'
  first=t.find('Abstimmungsergebnis')
  # body start = last occurrence of first item heading pattern before first vote
  segs=re.split(r'Abstimmungsergebnis',t)
  # first segment includes attendance+TOC: keep only last 3000 chars
  segoff=[];o=0
  for sg in segs: segoff.append(o); o+=len(sg)+len('Abstimmungsergebnis')
  segoff[0]=max(0,len(segs[0])-3000)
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
    for pos,k,stated,_ in speaking(seg,refs(seg,iso)):
      if k is None: continue
      if stated and not party_ok(stated,srec['wp']): stated=None
      # the timeline already contains every stated label; using it (rather than this mention's own
      # label) drops the occasional neighbour's label and handles switches within a Wahlperiode
      p=party_at(k,iso) or stated
      if not p: continue
      if stated: members[(R.name(k),srec['wp'])][p]+=1
      if k not in seen: seen.add(k); KEYS[R.name(k)]=k; recs['speech'].append([iso,R.name(k),p,tp,page(segoff[i]+pos)])
    # disruptions
    low=seg.lower()
    for typ,rx in DIS:
      for md in re.finditer(rx,low):
        ctx=seg[max(0,md.start()-220):md.end()+60]
        off=md.start()-max(0,md.start()-220); who=None
        sp=[(q,k,party_at(k,iso) or st) for q,k,st,_ in refs(ctx,iso) if k]
        sp=[x for x in sp if x[2]]
        if sp:
          q,k,p=min(sp,key=lambda x:abs(x[0]-off))
          who=[R.name(k),p]; KEYS[R.name(k)]=k
        else:
          ps=parties(ctx[150:300])
          if len(ps)==1: who=[None,ps[0]]
        recs['disrupt'].append([iso,typ,who[0] if who else None,who[1] if who else None,tp,page(segoff[i]+md.start())])
# normalize motions dedupe by (iso, date, parties)
u={};[u.setdefault((m[0],m[4],tuple(m[1])),m) for m in recs['motions']]; recs['motions']=list(u.values())
recs['topics']=TOPK+['Sonstiges']
recs['gender']={n:gender_of(k) for n,k in KEYS.items()}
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
print("namen",dict(R.stats))
print('gender',C(recs['gender'].values()))
