import re,glob,json,collections,sys,os,bisect
from gremien import GREMIEN,RAT
from parse import minutes_id
S=sys.argv[1]
# every Gremium fetched into S/<kgrnr>/ (scripts/fetch.py). A session is keyed by "<ISO date>#<kgrnr>_<id>":
# it sorts by date and its first 10 characters are the date, which is all wp() and the name resolver read.
sess=[]
for g in GREMIEN:
  if not os.path.exists(f'{S}/{g}/sessions.json'): continue
  for x in json.load(open(f'{S}/{g}/sessions.json')):
    d,m,y=x['date'].split('.'); x['iso']=f'{y}-{m}-{d}'; x['g']=g; x['sid']=f"{x['iso']}#{g}_{x['ksinr']}"
    x['txt']=f"{S}/{g}/txt/{x['iso']}_{x['ksinr']}.txt"
    sess.append(x)
sess.sort(key=lambda x:x['sid'],reverse=True)  # newest first, as listed in the RIS: the name resolver's spelling merges depend on this order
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
def topic(title,body,prefer=()):
  """keyword subject of an item: the title decides, else the body (3+ hits), else 'Sonstiges'.
  Several subjects with the same top score: one in prefer wins (the committee's), else the first listed."""
  tl=BOIL.sub(' ',title.lower()); bl=BOIL.sub(' ',body.lower())[:2500]
  for text,need in ((tl,1),(bl,3)):
    sc={k:len(re.findall(r,text)) for k,r in TOP.items()}; v=max(sc.values())
    if v>=need:
      top=[k for k in TOP if sc[k]==v]
      return next((k for k in top if k in prefer),top[0])
  return 'Sonstiges'
# --- the committee's subject where the keywords are silent ---------------------------------------
# Topics come from keywords. A Fachausschuss's subject only fills the gaps: in its own sessions an item without
# a keyword match (else 'Sonstiges') takes the committee's subject, and it decides ties between subjects.
# When an item moves on to the Rat (or Hauptausschuss, Finanzausschuss), the minutes name the committees that
# recommended it ("Der Ausschuss für Soziales, …, der Ausschuss für Finanzen … und der Hauptausschuss empfehlen,
# der Rat beschließt"). That is stated in the minutes, so there the first Fachausschuss in the chain gives the
# subject even over a keyword match. Committees covering two subjects pick the one the text matches best.
# Formal items (elections, appointments, minutes) stay 'Rat, Gremien & Personal'. Old names cover the
# committees' earlier Wahlperioden; Finanz-, Haupt-, Rechnungsprüfungs- and Beschwerdeausschuss have no subject.
# The Planungsausschuss also dealt with traffic until the Ausschuss für Umwelt und Mobilität (2020), the
# Sozialausschuss with refugees until the Ausschuss für Chancengerechtigkeit und Integration (2025).
U,V,S_,K='Umwelt, Klima & Energie','Verkehr & Mobilität','Sicherheit & Ordnung','Kultur & Sport'
B,SO,MI='Stadtentwicklung & Bauen','Soziales & Gesundheit','Migration & Integration'
FACH={  # kgrnr -> subjects
  82:[B,V],229:[U,V],88:[U,S_],227:[S_],85:['Schule & Bildung'],78:['Kinder, Jugend & Familie'],
  68:[SO,MI],269:[MI],80:[K],75:[K]}
FACHNAME=[  # (pattern on lower-case text, subjects); a committee's name as written in the minutes
  (r'ausschuss für umwelt und mobilität',[U,V]),
  (r'umwelt- und feuerwehrausschuss',[U,S_]),
  (r'umweltausschuss|ausschuss für umwelt',[U]),
  (r'verkehrsausschuss|ausschuss für verkehr|mobilitätsausschuss',[V]),
  (r'ausschuss für feuerwehr|feuerwehrausschuss|ordnungsausschuss',[S_]),
  (r'planungs- und bauausschuss|ausschuss für planung|bauausschuss|planungsausschuss|ausschuss für stadtentwicklung',[B,V]),
  (r'schul- und bildungsausschuss|ausschuss für schule|schulausschuss|bildungsausschuss',['Schule & Bildung']),
  (r'jugendhilfeausschuss',['Kinder, Jugend & Familie']),
  (r'ausschuss für soziales|sozialausschuss|sozial- und gesundheitsausschuss|gesundheitsausschuss',[SO,MI]),
  (r'ausschuss für chancen\w* und integration|integrationsausschuss|integrationsrat',[MI]),
  (r'kulturausschuss|ausschuss für kultur',[K]),
  (r'sport- und bäderausschuss|sport und bäderausschuss|sportausschuss|bäderausschuss|ausschuss für freizeit,? sport',[K]),
]
FACHRX=re.compile('|'.join(f'({p})' for p,_ in FACHNAME))
# the recommending bodies: the clause right before "empfiehlt/empfehlen", from its sentence start
RECOMMEND=re.compile(r'([^.:;!?]{0,400}?)\s?(?:empfiehlt|empfehlen|empfeh- len)',re.I)
def origin(body):
  """subjects of the first Fachausschuss that recommended this item, or None"""
  for m in RECOMMEND.finditer(body):
    f=FACHRX.search(m.group(1).lower())
    if f: return FACHNAME[f.lastindex-1][1]
  return None
def best(subj,title,body):
  """the one of subj the text mentions most (the first listed on a tie)"""
  t=BOIL.sub(' ',(title+' '+body[:2500]).lower())
  return max(subj,key=lambda k:len(re.findall(TOP[k],t)))
def item_topic(g,title,body):
  if g in FACH:
    tp=topic(title,body,FACH[g])
    return best(FACH[g],title,body) if tp=='Sonstiges' else tp
  subj=origin(body)
  tp=topic(title,body,subj or ())
  if not subj or tp=='Rat, Gremien & Personal' or tp in subj: return tp
  return best(subj,title,body)
from names import Resolver,roster,TITLE,GENDER,is_sb,fold
RAW={x['sid']:open(x['txt']).read() for x in sess if os.path.exists(x['txt'])}
GOF={x['sid']:x['g'] for x in sess}
# Two pools of people. R: Ratsmitglieder (Rat attendance lists, and in committees those listed with a council
# title). RS: sachkundige Bürger, the "Herr/Frau X" in a committee's member block – they sit in committees but
# not in the Rat. Both share what they learn about a person's party and gender (same key = same person).
R=Resolver({sid:roster(r,only=None if GOF[sid]==RAT else 'council') for sid,r in RAW.items()},wp)
SAL={}  # (first names, surname) -> 'm'/'f' from the salutation in a committee list
RS=Resolver({sid:roster(r,only='sb',sal=SAL) for sid,r in RAW.items() if GOF[sid]!=RAT},wp)
RS.gender,RS.party,RS.dated,RS.stats=R.gender,R.party,R.dated,R.stats
SB_GENDER={}
for (f,l),g in SAL.items():
  k=RS.key(RS.canon[(f,l)]) if (f,l) in RS.canon else None
  if k: SB_GENDER.setdefault(k,collections.Counter())[g]+=1
def NAME(k): return R.display.get(k) or RS.display.get(k) or k
# current members of each Gremium with their Fraktion (S/<g>/members.json, from fetch.py). The RIS keeps
# these only for the current Wahlperiode, so they are a fallback for people never written with a party.
CURRENT={}  # (surname, first given name) -> Fraktion
for g in GREMIEN:
  if not os.path.exists(f'{S}/{g}/members.json'): continue
  for n,fr,_ in json.load(open(f'{S}/{g}/members.json')):
    ws=[w for w in n.split() if w!='Dr.']
    ps=['AfD'] if re.search(r'\bafd\b',fr,re.I) else parties(fr)
    if len(ws)>=2 and len(ps)==1: CURRENT[(fold(ws[-1]),ws[0])]=ps[0]
def current_party(k):
  ws=NAME(k).split()
  return CURRENT.get((fold(ws[-1]),ws[0])) if len(ws)>=2 else None
# party right after the name: "(CDU)" or ", CDU," – but not the next person in a list ("…, RH Baues (CDU)")
PTXT=re.compile(r'\s*[\(,]\s*(?!(?:sB|SB|RH|RF|Rh\.|Rf\.|Ratsherr|Ratsfrau|Herr|Frau|Bürgermeister|Oberbürgermeister|Stadt|Beigeordnete)\b)([^(),;:]{2,45})[),]')
# heading of a Fraktion's group in a list of committee seats ("Mitglieder (FDP):", "Mitglied Die Grünen")
SEATHEAD=re.compile(r'(?:Mitglied\w*|Stellvertret\w*|Stellv\.|Fraktion|\d+\.)\s*\(?\s*([A-ZÄÖÜ][\w/ .\-]{1,40}?)\s*\)?\s*:?\s+(?=(?:RH|RF|sB|SB|Ratsherr|Ratsfrau|Herr|Frau|[A-ZÄÖÜ]))')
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
  c=SB_GENDER.get(k)  # sachkundige Bürger are rarely addressed with a gendered title: use "Herr"/"Frau"
  if c and c['f']!=c['m']: return 'f' if c['f']>c['m'] else 'm'
  return None
def refs(seg,iso,learn=False):
  """[(pos, member display name or None, stated party or None)] for each title+name reference in seg."""
  out=[]
  rat=GOF[iso]==RAT
  for mt in TITLE.finditer(seg):
    sb=is_sb(mt.group(1))
    # sachkundige Bürger don't sit in the Rat: mentions there are appointments ("sB X (CDU)"), which are
    # only read to learn the person's Fraktion – never counted as speech
    if sb and rat and not learn: continue
    text=seg[mt.end():mt.end()+120]
    toks,dr,rest=R.parse(text)
    if not toks or toks[0] in ('Herr','Frau','Oberbürgermeister'): continue
    stated=None; pm=PTXT.match(rest); consumed=text[:len(text)-len(rest)]
    cand=[pm.group(1)] if pm else []
    if ',' in consumed: cand.append(consumed.split(',',1)[1])
    for c in cand:
      ps=parties(c)
      if len(ps)==1: stated=ps[0]; break
    if sb and rat and stated is None:
      # committee seats in the Rat minutes, grouped under the Fraktion: "Mitglieder (FDP): RH Baus, sB Hölters"
      hs=list(SEATHEAD.finditer(seg[max(0,mt.start()-160):mt.end()]))  # up to the title: the heading's lookahead needs it
      ps=parties(hs[-1].group(1)) if hs else []
      if len(ps)==1: stated=ps[0]
    # an sB may also have been (or become) a Ratsmitglied: try the council pool after the sB pool
    for P in ((RS,) if sb and rat else (RS,R) if sb else (R,)):
      k,_=P.resolve(iso,mt.group(1),text,stated,learn)
      if k is None and P.status=='unknown' and stated and len([t for t in toks if t!=','])==1:
        # not found where expected: the one person with that surname, else a misspelling of someone
        # seated in that session ("Paul" for Pauls). Never invent a surname-only person.
        k=P.unique_surname(toks[0]) or P.near_surname(iso,toks[0],stated)
      if k: break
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
NOPARTY=collections.Counter()  # speakers dropped because their Fraktion is unknown
DIS=[('Geschäftsordnungsantrag',r'geschäftsordnungsantrag|zur geschäftsordnung'),('Persönliche Erklärung',r'persönliche erklärung'),('Zwischenruf',r'zwischenruf'),('Ordnungsruf',r'ordnungsruf'),('Getrennte/geheime Abstimmung beantragt',r'beantragt (?:eine )?(?:getrennte|geheime|namentliche) abstimmung|(?:getrennte|geheime|namentliche) abstimmung beantragt')]
for x in sess:
  iso=x['sid']
  dur=None
  if x['start'] and x['end']:
    a=[int(v) for v in x['start'].split(':')]; b=[int(v) for v in x['end'].split(':')]; dur=(b[0]*60+b[1])-(a[0]*60+a[1]); dur=dur if dur>0 else None
  f=x['txt']
  srec=dict(id=iso,d=x['iso'],g=x['g'],wp=wp(iso),dur=dur,prot=os.path.exists(f),pdf=minutes_id(x['docs']))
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
      tp=item_topic(x['g'],title,prev)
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
    tp=item_topic(x['g'],title,seg)
    seen=set()
    for pos,k,stated,_ in speaking(seg,refs(seg,iso)):
      if k is None: continue
      if stated and not party_ok(stated,srec['wp']): stated=None
      # the timeline already contains every stated label; using it (rather than this mention's own
      # label) drops the occasional neighbour's label and handles switches within a Wahlperiode
      p=party_at(k,iso) or stated or (current_party(k) if srec['wp']==WP_ORDER[-1] else None)
      if not p: NOPARTY[NAME(k)]+=1; continue
      if stated: members[(NAME(k),srec['wp'])][p]+=1
      if k not in seen: seen.add(k); KEYS[NAME(k)]=k; recs['speech'].append([iso,NAME(k),p,tp,page(segoff[i]+pos)])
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
          who=[NAME(k),p]; KEYS[NAME(k)]=k
        else:
          ps=parties(ctx[150:300])
          if len(ps)==1: who=[None,ps[0]]
        recs['disrupt'].append([iso,typ,who[0] if who else None,who[1] if who else None,tp,page(segoff[i]+md.start())])
# normalize motions dedupe by (iso, date, parties)
u={};[u.setdefault((m[0],m[4],tuple(m[1])),m) for m in recs['motions']]; recs['motions']=list(u.values())
recs['topics']=TOPK+['Sonstiges']
recs['gremien']={str(g):n for g,n in GREMIEN.items()}
recs['gender']={n:gender_of(k) for n,k in KEYS.items()}
# Ratsmitglied if ever listed or addressed as one, else sachkundige/r Bürger/in
recs['role']={n:'rat' if k in R.all else 'sb' for n,k in KEYS.items()}
nm=collections.defaultdict(dict)
for (n,w),c in members.items():
  nm[n][w]=c.most_common(1)[0][0]; nm[n].setdefault('_all',collections.Counter()).update(c)
json.dump(nm,open(f'{S}/namemap.json','w'),ensure_ascii=False)
# dedupe disruptions per session/type/name
u={};[u.setdefault((r[0],r[1],r[2] or id(r)),r) for r in recs['disrupt']]; recs['disrupt']=list(u.values())
json.dump(recs,open(f'{S}/records.json','w'),ensure_ascii=False)
C=collections.Counter
GN={r['id']:r['g'] for r in recs['sessions']}
print('sessions per Gremium',C((r['g'],r['prot']) for r in recs['sessions']).most_common())
print('speech per Gremium',C(GN[r[0]] for r in recs['speech']).most_common())
print('speech',len(recs['speech']),'members',len(set(r[1] for r in recs['speech'])))
print(C(r[3] for r in recs['speech']).most_common())
print('votes',len(recs['votes']),C(r[2] for r in recs['votes']).most_common(6))
print('motions',len(recs['motions']))
print('disrupt',len(recs['disrupt']),C((r[1],r[3]) for r in recs['disrupt']).most_common(30))
print(C((r[1],r[2]) for r in recs['speech']).most_common(25))
print("namen",dict(R.stats))
print('gender',C(recs['gender'].values()))
print('role',C(recs['role'].values()))
print('no Fraktion',len(NOPARTY),'persons,',sum(NOPARTY.values()),'speeches:',NOPARTY.most_common(12))
