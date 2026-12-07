import sys,re,html,json
t=open(sys.argv[1],encoding='utf-8',errors='replace').read()
out=[]
for r in re.split(r'<tr',t):
  m=re.search(r'(\d\d\.\d\d\.\d{4})',r)
  if not m or 'ksinr' not in r: continue
  txt=re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',r))).strip()
  tm=re.search(r'(\d\d:\d\d)-(\d\d:\d\d)',txt)
  docs=[]
  for a in re.finditer(r'<a[^>]*getfile\.asp\?id=(\d+)[^>]*>(.*?)</a>',r,re.S):
    docs.append((a.group(1),re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',a.group(2)))).strip()))
  out.append(dict(date=m.group(1),start=tm and tm.group(1),end=tm and tm.group(2),text=txt[:250],docs=docs,ksinr=re.search(r'__ksinr=(\d+)',r).group(1)))
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
print(len(out)); print(json.dumps(out[:2],ensure_ascii=False,indent=1)); print(out[-1]['date'])
