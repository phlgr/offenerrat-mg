"""Resolves speaker references ("RH Schmitz, Willi (CDU)", "RF U. Schmitz", ...) to individual
council members, using the attendance list at the top of each Niederschrift.

Members are identified by "<first given name> <surname>", so namesakes such as
Michael / Simon / Willi Schmitz stay separate."""
import re,collections,difflib

TITLE=re.compile(r'\b(RH|RF|Rh\.|Rf\.|Ratsherr|Ratsfrau|Bürgermeister(?:in)?|Bgm\.?|[Ss]achkundige[rn]? Bürger(?:in)?|sachk\. Bürger(?:in)?|s\.\s?B\.|sB|SB)(?=\s)')
GENDER={'RH':'m','Rh.':'m','Ratsherr':'m','Bürgermeister':'m','Bgm':'m','Bgm.':'m','RF':'f','Rf.':'f','Ratsfrau':'f','Bürgermeisterin':'f',
  'sachkundiger Bürger':'m','Sachkundiger Bürger':'m','sachkundige Bürgerin':'f','Sachkundige Bürgerin':'f','sachk. Bürgerin':'f'}
def is_sb(title):
  """title of a sachkundige Bürgerin / sachkundiger Bürger (committee member who is not in the Rat)"""
  return title.lower().startswith(('sachk','sb','s.'))

_END=re.compile(r'^\s*(Verwaltung|Von der Verwaltung|Schriftf|Tagesordnung|Protokollf|Gäste|Presse|Sachkundige|Diskussionsteilnehmer)',re.M)
_END_SB=re.compile(r'^\s*(Verwaltung|Von der Verwaltung|Schriftf|Tagesordnung|Protokollf|Gäste|Presse|Diskussionsteilnehmer)',re.M)
_LABEL=re.compile(r'^(?:(?:Vorsitz\w*|Mitglied\w*|Ratsherr|Ratsfrau|Ratsmitglied|(?:Ober)?[Bb]ürgermeister(?:in)?|Bürgerm\.|stellv\.|MdL|MdB|MdEP)\s+)+')
_TAIL=re.compile(r'\s+(?:MdL|MdB|MdEP|(?:ab|bis)\b.*|[-–]\s*Stellv.*)$')  # \"– Stellvertretung für …\" in committee lists
_W=r"[A-ZÄÖÜ][\wäöüßéè'\-]+"
_NAME=re.compile(rf"^(Dr\.\s+)?((?:{_W}\s+){{1,3}})((?:(?:von|van|de|der|den|zu|ter)\s+)*{_W})$")

_COUNCIL=re.compile(r'^(?:(?:Herr|Frau|Vorsitz\w*|stellv\.)\s+)*(?:Ratsherr|Ratsfrau|Ratsmitglied|(?:Ober)?[Bb]ürgermeister(?:in)?|Bürgerm\.|RH|RF)\s')

def roster(raw,only=None,sal=None):
  """[(first_names, surname, has_dr)] from the attendance block of a raw (layout) text.
  only='council': people listed with a council title (Ratsherr, Ratsfrau, Bürgermeister…);
  only='sb': the others, i.e. "Herr/Frau X" – in a committee's member block the sachkundige Bürger.
  sal: optional dict, filled with (first_names, surname) -> 'm'/'f' from a "Herr"/"Frau" salutation."""
  i=min([j for j in (raw.find('Anwesend'),raw.find('Vorsitz')) if j>=0],default=-1)
  if i<0: return []
  # in a committee's list the sachkundige Bürger may follow under their own heading: read on for them
  t=raw[i:i+9000]; m=(_END_SB if only=='sb' else _END).search(t); t=t[:m.start()] if m else t
  out=[]
  for line in t.split('\n'):
    for chunk in re.split(r'\s{3,}',line.strip()):
      # "Frau Lisa Schmerl" (Ersatz-/Nachrücker in some lists): drop the salutation, keep the person
      council=bool(_COUNCIL.match(chunk.strip()))
      if (only=='council' and not council) or (only=='sb' and council): continue
      c=_TAIL.sub('',_LABEL.sub('',re.sub(r'^(?:Herr|Frau)\s+(?=[A-ZÄÖÜ])','',chunk.strip())))
      mm=_NAME.match(c)
      if not mm: continue
      first=tuple(w for w in mm.group(2).split() if w!='Dr'); last=mm.group(3)
      if not first: continue
      if first[0] in ('Herr','Frau','Anwesende','Ende','Beginn','Mitglied','Vorsitzender','Sachkundige','Sachkundiger','Beratende','Beratendes') or last.startswith('Bürger'): continue
      if any(w.isupper() and len(w)>1 for w in first+(last,)): continue  # party headers like "DIE LINKE"
      p=(first,last,bool(mm.group(1)))
      if p not in out: out.append(p)
      ms=re.match(r'(Herr|Frau)\s',chunk.strip())
      if sal is not None and ms: sal[(first,last)]={'Herr':'m','Frau':'f'}[ms.group(1)]
  return out

# nickname / contracted forms seen in the minutes -> given names in the attendance lists
NICK={'Ulla':('Ursula',),'Friedhelm':('Friedrich','Wilhelm'),'Hennig':('Henning',)}
def fold(s):
  """spelling-insensitive surname: Mevißen = Mevissen, Bäumer = Baeumer"""
  s=s.lower()
  for a,b in (('ß','ss'),('ä','ae'),('ö','oe'),('ü','ue')): s=s.replace(a,b)
  return s
def same_surname(a,b):
  """equal, or a double name containing the other (Laws -> Kunkel-Laws after marriage)"""
  a,b=fold(a),fold(b)
  return a==b or a in b.split('-') or b in a.split('-')
def given_set(first):
  out=set()
  for f in first:
    for part in f.split('-'):
      out.update(NICK.get(part,(part,)))
  return frozenset(out)

_TOK=re.compile(r"\s*(Dr\.|[A-ZÄÖÜ]\.(?:-[A-ZÄÖÜ]\.)?|(?:(?:von|van|de|der|den|zu|ter)\s+)*"+_W+r"|,)")
_PARTYWORD=re.compile(r'^(?:AfD|Grüne|Grünen|Bündnis|Linke|Piraten|Volt|Fraktion|Ratsfraktion)$')
_STOP={'sB','SB','RH','RF','Rh','Rf','Ratsherr','Ratsfrau','Herr','Frau','Bürgermeister','Bürgermeisterin','Oberbürgermeister','Stellvertreter'}

class Resolver:
  def __init__(self,rosters,wp_of):
    """rosters: {iso: roster(raw)}; wp_of: iso -> Wahlperiode"""
    self.wp_of=wp_of
    # 1) every distinct spelling, and which spellings ever sit in the same attendance list
    seen=collections.Counter(); together=collections.defaultdict(set)
    for iso,r in rosters.items():
      ks=[(f,l) for f,l,_ in r]
      for k in ks: seen[k]+=1; together[k].update(ks)
    # 2) merge spellings of the same person: same surname, one given-name set contains the other,
    #    never listed together (so real namesakes like Michael/Willi Schmitz stay apart)
    canon={}
    for k in sorted(seen,key=lambda k:-seen[k]):
      for c in set(canon.values()):
        if same_surname(c[1],k[1]) and k not in together[c] and (given_set(k[0])<=given_set(c[0]) or given_set(c[0])<=given_set(k[0]) or k[0][0]==c[0][0]):
          canon[k]=c; break
      else: canon[k]=k
    self.canon=canon
    self.display={}; self.given=collections.defaultdict(set)
    for k,c in canon.items(): self.given[self.key(c)]|=given_set(k[0])|set(k[0])
    for c in set(canon.values()): self.display[self.key(c)]=f"{' '.join(c[0])} {c[1]}"
    self.sess={}; wpr=collections.defaultdict(dict); self.all={}
    for iso,r in rosters.items():
      d={}
      for f,l,dr in r:
        k=self.key(canon[(f,l)]); d[k]=(self.given[k],l,dr)
      self.sess[iso]=d; wpr[wp_of(iso)].update(d); self.all.update(d)
    self.wp=dict(wpr)
    self.gender=collections.defaultdict(collections.Counter)   # key -> m/f counts
    self.party=collections.defaultdict(collections.Counter)    # (key,wp) -> party counts
    self.dated=collections.defaultdict(lambda: collections.defaultdict(collections.Counter))  # key -> iso -> party counts
    self.stats=collections.Counter()

  @staticmethod
  def key(c): return f"{' '.join(c[0])} {c[1]}"

  def name(self,k):
    return self.display.get(k,k)

  def unique_surname(self,w):
    ks=[k for k,(f,l,d) in self.all.items() if same_surname(l,w)]
    return ks[0] if len(ks)==1 else None

  def near_surname(self,iso,w,party=None):
    """A misspelt surname of someone seated in that session ("Paul" for Pauls): one letter added,
    dropped or changed. Returns the member key if exactly one fits (the stated party breaks ties)."""
    w=fold(w)
    def close(l):
      l=fold(l)
      if abs(len(l)-len(w))>1 or min(len(l),len(w))<4: return False
      return difflib.SequenceMatcher(None,l,w).ratio()>=0.85
    ks=[k for k,(f,l,d) in self.sess.get(iso,{}).items() if close(l)]
    if len(ks)>1 and party:
      ks=[k for k in ks if self.party[(k,self.wp_of(iso))] and self.party[(k,self.wp_of(iso))].most_common(1)[0][0]==party] or ks
    return ks[0] if len(ks)==1 else None

  def _pools(self,iso):
    # people seated in that session, then that Wahlperiode, then the neighbouring ones
    # (attendance lists miss absentees, and mandates change mid-term) – never someone from another era
    w=self.wp_of(iso)
    order=['VI','VII','VIII','IX','X','XI']; i=order.index(w)
    near={}
    for j in (i-1,i+1):
      if 0<=j<len(order): near.update(self.wp.get(order[j],{}))
    return [self.sess.get(iso,{}),self.wp.get(w,{}),near]

  @staticmethod
  def _first_ok(tok,first):
    if tok.endswith('.'):  # initials: "W.", "K.-H."
      ini={p[0] for p in first}
      return all(c in ini for c in tok.replace('-','').split('.') if c)
    return all(p in first or NICK.get(p,(p,))[0] in first for p in tok.split('-'))

  def parse(self,text):
    """Tokens right after a title -> (given-name tokens, candidate tokens, has_dr, rest)."""
    toks=[];pos=0;dr=False
    while len(toks)<5:
      m=_TOK.match(text,pos)
      if not m: break
      tok=m.group(1)
      if tok in _STOP or (tok.isupper() and len(tok)>1): break
      if tok=='Dr.': dr=True
      else: toks.append(tok)
      pos=m.end()
      if tok==',' and len(toks)>1: # "Schmitz, Michael" – allow exactly one given name after the comma
        m2=_TOK.match(text,pos)
        g=m2.group(1) if m2 else None
        # only a given name, not a party ("Schoutz, CDU") – leave that for the party parser
        if g and g not in (',','Dr.') and g not in _STOP and not (g.isupper() and len(g)>1) and not _PARTYWORD.match(g): toks.append(g); pos=m2.end()
        else: toks.pop(); pos=m.start()
        break
    return toks,dr,text[pos:]

  def resolve(self,iso,title,text,party=None,learn=False):
    """Returns (member key or None, rest_of_text). party: party name stated in the text, if any."""
    toks,dr,rest=self.parse(text)
    words=[t for t in toks if t!=',']
    self.status='none'
    if not words: return None,rest
    # A token can be a given name and a surname ("Horst Jakobs" vs. "Ralf Horst"): prefer a surname
    # whose preceding tokens fit as given names – searching all pools for that – before settling
    # for the first bare surname hit (or a close spelling variant).
    cands=None; fallback=None
    for pl in self._pools(iso):
      bylast=collections.defaultdict(list)
      for k,(f,l,d) in pl.items(): bylast[fold(l)].append(k)
      hits=[]
      for i,w in enumerate(words[:4]):
        # double names split by a line break or typo: "Jansen Winkeln", "Jansen – Winkeln"
        if i+1<len(words) and fold(w+'-'+words[i+1]) in bylast:
          hits.append((bylast[fold(w+'-'+words[i+1])],words[:i])); continue
        if fold(w) in bylast:
          g=list(words[:i])
          # "Surname, Given" form
          if ',' in toks and toks.index(',')==i+1 and len(toks)>i+2: g=g+[toks[i+2]]
          hits.append((bylast[fold(w)],g))
      fit=[h for h in hits if h[1] and any(all(self._first_ok(x,pl[k][0]) for x in h[1]) for k in h[0])]
      if fit: cands,given=fit[-1]; pool=pl; break
      if fallback is None:
        if hits: fallback=(hits[0][0],hits[0][1],pl)
        else:  # spelling variants, only among people seated at the time (e.g. "Meisterling-Reicks")
          for i,w in enumerate(words[:3]):
            close=difflib.get_close_matches(fold(w),list(bylast),n=1,cutoff=0.86)
            if close and len(w)>=5: fallback=(bylast[close[0]],words[:i],pl); break
    if cands is None and fallback: cands,given,pool=fallback
    if not cands:
      self.stats['unknown']+=1; self.status='unknown'
      return None,rest
    g=GENDER.get(title)
    filters=[
      lambda k: all(self._first_ok(x,pool[k][0]) for x in given) if given else True,
      lambda k: (not dr) or pool[k][2],
      lambda k: g is None or not self.gender[k] or self.gender[k].most_common(1)[0][0]==g,
      lambda k: party is None or not self.party[(k,self.wp_of(iso))] or self.party[(k,self.wp_of(iso))].most_common(1)[0][0]==party,
    ]
    c=list(cands)
    for f in filters:
      if len(c)<=1: break
      n=[k for k in c if f(k)]
      if n: c=n
    if len(c)!=1:
      self.stats['ambiguous']+=1; self.status='ambiguous'
      return None,rest
    k=c[0]
    # only learn gender/party from references that are unambiguous by name alone
    if learn and len([x for x in cands if filters[0](x)])==1:
      if g: self.gender[k][g]+=1
      if party: self.party[(k,self.wp_of(iso))][party]+=1; self.dated[k][iso][party]+=1
    self.stats['resolved']+=1; self.status='resolved'
    return k,rest
