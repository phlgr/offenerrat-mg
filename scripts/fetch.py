"""Downloads session lists and public minutes from the Ratsinformationssystem.

  python3 scripts/fetch.py work            # every Gremium in gremien.py
  python3 scripts/fetch.py work 83 76      # only these Gremium numbers (__kgrnr)

Per Gremium <g> in work/<g>/: list.html and sessions.json (all sessions), members.json (current members),
fetched.json (document id of each downloaded PDF), pdfs/<file>.pdf and txt/<file>.txt.

Meant to be re-run at any time, e.g. on a schedule:
- only minutes that are new, or were republished under a new document id, are downloaded;
- file names (<ISO date>_<session id>) never change, whatever else appears in the list later;
- files are written atomically, so an interrupted run leaves nothing half-written behind;
- a Gremium whose pages can't be loaded keeps its previous data, the others go ahead.
The last line of output is a summary; the exit code is 1 only if no Gremium could be loaded at all."""
import sys,os,re,json,time,html,shutil,subprocess,urllib.request
from gremien import GREMIEN,BASE
from parse import parse_list,minutes_id

DELAY=1.0  # seconds between requests, to go easy on the city's server

def get(url,tries=3):
  for i in range(tries):
    try:
      req=urllib.request.Request(url,headers={'User-Agent':'ratsmonitor-mg pipeline'})
      with urllib.request.urlopen(req,timeout=60) as r: return r.read()
    except Exception:
      if i==tries-1: raise
      time.sleep(5*(i+1))

def write(path,data):
  """atomic write: a reader (or a crash) never sees a half-written file"""
  tmp=path+'.part'
  with open(tmp,'wb' if isinstance(data,bytes) else 'w') as f: f.write(data)
  os.replace(tmp,path)

def iso(x):
  d,m,y=x['date'].split('.'); return f'{y}-{m}-{d}'

def stem(x):
  """file name of a session's minutes: ISO date and session id, stable no matter what is added later"""
  return f"{iso(x)}_{x['ksinr']}"

def members(page):
  """[[name, Fraktion, Art der Mitarbeit]] from a Gremium's member list (kp0040.asp). The RIS keeps these
  only for the current Wahlperiode; staff (Verwaltung, Schriftführung) have no Fraktion and are left out."""
  cell=lambda c:html.unescape(re.sub(r'<[^>]+>','',c)).strip()
  out=[]
  for name,row in re.findall(r'class="pename">(.*?)</td>(.*?)</tr>',page,re.S):
    party=re.search(r'class="smc-t-cn991 pepartei">(.*?)</td>',row,re.S)
    role=re.search(r'class="smc-t-cn991 amname">(.*?)</td>',row,re.S)
    if party and role: out.append([cell(name),cell(party.group(1)),cell(role.group(1))])
  return out

def migrate(d,sess):
  """files from older versions of this script were named <ISO date>.* (or <ISO date>_<id> on days with
  two sessions): rename them to the stable scheme instead of downloading them again"""
  days={}
  for x in sess: days.setdefault(iso(x),[]).append(x)
  for x in sess:
    new=stem(x)
    if os.path.exists(f'{d}/txt/{new}.txt'): continue
    old=iso(x) if len(days[iso(x)])==1 else None
    if old and os.path.exists(f'{d}/txt/{old}.txt'):
      for sub,ext in (('txt','txt'),('pdfs','pdf')):
        if os.path.exists(f'{d}/{sub}/{old}.{ext}'): os.replace(f'{d}/{sub}/{old}.{ext}',f'{d}/{sub}/{new}.{ext}')

def fetch(root,g):
  """returns [(date, 'new'|'updated')] of the minutes downloaded in this run"""
  d=f'{root}/{g}'; os.makedirs(f'{d}/pdfs',exist_ok=True); os.makedirs(f'{d}/txt',exist_ok=True)
  page=get(f'{BASE}/si0041.asp?__kgrnr={g}&__cwpall=1')
  sess=parse_list(page.decode('utf-8',errors='replace'))
  old=json.load(open(f'{d}/sessions.json')) if os.path.exists(f'{d}/sessions.json') else []
  if len(sess)<len(old)*0.9:  # a session list doesn't shrink: an error page or a changed layout
    raise RuntimeError(f'session list has {len(sess)} sessions, previously {len(old)}; keeping the old one')
  for x in sess: x['file']=stem(x)
  write(f'{d}/list.html',page)
  write(f'{d}/sessions.json',json.dumps(sess,ensure_ascii=False,indent=1))
  migrate(d,sess)
  time.sleep(DELAY)
  try:
    mem=members(get(f'{BASE}/kp0040.asp?__kgrnr={g}').decode('utf-8',errors='replace'))
    if mem: write(f'{d}/members.json',json.dumps(mem,ensure_ascii=False,indent=1))
  except Exception as e: print(f'  {g}: member list not loaded ({e}), keeping the previous one',flush=True)
  fetched=json.load(open(f'{d}/fetched.json')) if os.path.exists(f'{d}/fetched.json') else {}
  done=[]
  for x in sess:
    doc=minutes_id(x['docs'])
    pdf,txt=f"{d}/pdfs/{x['file']}.pdf",f"{d}/txt/{x['file']}.txt"
    if not doc: continue
    have=os.path.exists(txt)
    if have and fetched.get(x['file']) in (None,doc):
      fetched[x['file']]=doc  # files from before fetched.json existed: assume they are current
      continue
    time.sleep(DELAY)
    try: data=get(f'{BASE}/getfile.asp?id={doc}&type=do')
    except Exception as e: print(f'  {g} {x["date"]}: {e}',flush=True); continue
    if not data.startswith(b'%PDF'): print(f'  {g} {x["date"]}: not a PDF yet',flush=True); continue
    write(pdf,data)
    subprocess.run(['pdftotext','-layout',pdf,txt+'.part'],check=True); os.replace(txt+'.part',txt)
    fetched[x['file']]=doc; done.append((x['date'],'updated' if have else 'new'))
    write(f'{d}/fetched.json',json.dumps(fetched,indent=1))  # after every file: an interrupted run resumes
  write(f'{d}/fetched.json',json.dumps(fetched,indent=1))
  n=len([x for x in sess if os.path.exists(f"{d}/txt/{x['file']}.txt")])
  print(f'{g} {GREMIEN.get(g,"?")}: {len(sess)} sessions, {n} with minutes, {len(done)} downloaded now',flush=True)
  for date,what in done: print(f'  {what}: {GREMIEN.get(g,g)} {date}',flush=True)
  return done

if __name__=='__main__':
  if not shutil.which('pdftotext'): sys.exit('pdftotext not found: install poppler (brew install poppler / apt install poppler-utils)')
  root=sys.argv[1]; gs=[int(a) for a in sys.argv[2:]] or list(GREMIEN)
  done,failed=[],[]
  for g in gs:
    try: done+=fetch(root,g)
    except Exception as e: failed.append(g); print(f'{g} {GREMIEN.get(g,"?")}: FAILED ({e}), keeping its previous data',flush=True)
  print(f'fetch: {len(done)} minutes downloaded, {len(failed)} of {len(gs)} Gremien failed'+(f' ({", ".join(map(str,failed))})' if failed else ''))
  sys.exit(1 if failed and len(failed)==len(gs) else 0)
