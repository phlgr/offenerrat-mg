"""Converts records.json (from build.py) into the compact dataset the app loads."""
import json,sys
src,dst=sys.argv[1],sys.argv[2]
r=json.load(open(src))
PARTIES=['SPD','CDU','Grüne','Linke','FDP','AfD','FWG','Piraten','Volt','Andere']
OUT=['Einstimmig','Mehrheitlich','Abgelehnt','Kenntnisnahme','Vertagt','Sonstiges']
DIS=['Geschäftsordnungsantrag','Getrennte/geheime Abstimmung beantragt','Persönliche Erklärung','Zwischenruf','Ordnungsruf']
T=r['topics']
S=[s for s in r['sessions']]; si={s['d']:i for i,s in enumerate(S)}
mem={};M=[]
def mi(n,p):
  k=(n,p)
  if k not in mem: mem[k]=len(M); M.append([n,PARTIES.index(p)])
  return mem[k]
out=dict(parties=PARTIES,outcomes=OUT,disruptTypes=DIS,topics=T,
 sessions=[[s['d'],s['wp'],s['dur'],s.get('words'),1 if s['prot'] else 0,s.get('pdf')] for s in S],
 speech=[[si[d],mi(n,p),T.index(t),pg] for d,n,p,t,pg in r['speech'] if p in PARTIES],
 motions=[[si[d],[PARTIES.index(p) for p in ps if p in PARTIES],T.index(t),OUT.index(c)] for d,ps,t,c,_ in r['motions']],
 votes=[[si[d],OUT.index(c),T.index(t)] for d,c,t in r['votes']],
 disrupt=[[si[d],DIS.index(ty),mi(n,p) if n and p in PARTIES else -1,PARTIES.index(p) if p in PARTIES else -1,T.index(t),pg] for d,ty,n,p,t,pg in r['disrupt']],
)
G=r.get('gender',{})
out['members']=[[n,p,{'m':0,'f':1}.get(G.get(n),-1)] for n,p in M]
json.dump(out,open(dst,'w'),ensure_ascii=False,separators=(',',':'))
print({k:len(v) for k,v in out.items() if isinstance(v,list)})
