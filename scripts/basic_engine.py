"""Local, dependency-free baseline for ShuProphet Data Studio."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit,unquote
from datetime import datetime,timezone
from pathlib import Path
import argparse,os,json,math,random,statistics as st,hashlib,io,csv,zipfile,uuid,threading
from email.parser import BytesParser
from email.policy import default
D=Path(__file__).resolve().parents[1]/'frontend/dist'
ALLOW_UPLOAD=False
LABEL='鼠先知引擎-基础版'
DISCOVERY_RULES={'max_columns':2,'train_fraction':.8,'min_train_windows':3,'min_holdout_windows':1,'max_windows_per_split':180}
TODAY=datetime.now(timezone.utc).isoformat()
api='/api/studio'
jobs={}
mutate=threading.Lock()
active={}
inputs={}
def mean(xs): return st.fmean(xs)
def enc(o):return json.dumps(o,ensure_ascii=False).encode()
def stamp(s):return hashlib.sha256(s).hexdigest()
def fake(key):
 rng=random.Random(31 if key=='energy' else 47)
 names=['负载 kW','气温 °C'] if key=='energy' else ['振动 mm/s','温度 °C']
 rows=[]
 for i in range(48*36):
  t=i%48; phase=i//48%6
  a=math.sin(t*math.tau/48)
  b=math.sin(t*math.tau/20)
  rows.append([round((50+15*(phase%3)+14*a if key=='energy' else 2+.5*(phase%3)+.6*b)+rng.gauss(0,.3),3),round(18+phase+4*a+1.4*b+rng.gauss(0,.3),3)])
 name='能源负载示例（合成）' if key=='energy' else '设备传感器示例（合成）'
 return profile(key,name,names,rows),rows
def profile(key,name,names,rows,source='demo'):
 return {'id':key,'name':name,'rows':len(rows),'channels':len(names),'columns':names,'source':source,'created':TODAY,'source_sha256':stamp(enc(rows)),
 'frequency': '15 min' if source=='demo' else None,'missing_ratio':0,'preview':[{'index':i,'values':r} for i,r in enumerate(rows[:192])],
 'statistics':[dict(name=n,mean=mean(c),std=st.pstdev(c),min=min(c),max=max(c),missing=0) for n,c in zip(names,zip(*rows))],
 'warnings':[]}
demos={k:fake(k) for k in ['energy','equipment']}
def parse_upload(content_type, payload):
 if not content_type.startswith('multipart/form-data;'):raise ValueError('请选择一个 CSV 文件。')
 message=BytesParser(policy=default).parsebytes(b'Content-Type: '+content_type.encode('ascii')+b'\r\n\r\n'+payload)
 part=next((p for p in message.iter_parts() if p.get_param('name',header='content-disposition')=='file'),None)
 if part is None or not (part.get_filename() or '').lower().endswith('.csv'):raise ValueError('请选择 UTF-8 编码的 CSV 文件。')
 stream=io.StringIO(part.get_payload(decode=True).decode('utf-8-sig'),newline='')
 reader=csv.reader(stream,strict=True); names=next(reader,[])
 if not 1<=len(names)<=17 or len(set(names))!=len(names) or any(not n.strip() or len(n)>80 for n in names):raise ValueError('CSV 标题必须唯一，最多 16 个数值列与 1 个时间列。')
 indices=[i for i,n in enumerate(names) if n.strip().lower() not in ('time','timestamp','datetime','date','时间','日期')]
 if not 1<=len(indices)<=16:raise ValueError('需要 1–16 个数值列。')
 rows=[]
 for row in reader:
  if not row:continue
  if len(row)!=len(names) or len(rows)>=20000:raise ValueError('每行列数需一致，基础版最多 20,000 行。')
  try: vals=[float(row[i]) for i in indices]
  except ValueError:raise ValueError('基础版要求数值列完整；请先清理空值或非数值项。') from None
  if any(not math.isfinite(v) or abs(v)>1e15 for v in vals):raise ValueError('数值超出基础版支持范围。')
  rows.append(vals)
 if len(rows)<24:raise ValueError('至少导入 24 行数值记录。')
 key='csv-'+uuid.uuid4().hex[:12]; name=Path(part.get_filename().replace(chr(92),'/')).name[:120]
 cols=[names[i] for i in indices]
 return profile(key,name,cols,rows,'upload'),rows
def assign(data): return [sum(w[0][0] > x for x in data['cuts']) for w in data['series']]
def discovery(cfg):
 key=cfg.get('dataset_id')
 if key not in active: raise ValueError('请先加载内置示例。')
 meta,raw=inputs[key]; names=cfg.get('columns') or meta['columns']; w=cfg.get('window',48); s=cfg.get('stride',48)
 if type(w)!=int or type(s)!=int or not 8<=w<=256 or not 1<=s<=256 or not isinstance(names,list) or not 1<=len(names)<=DISCOVERY_RULES['max_columns'] or any(n not in meta['columns'] for n in names) or len(set(names))!=len(names):raise ValueError('窗口、步长或变量不在基础版范围内。')
 ix=[meta['columns'].index(n) for n in names]; cut=int(len(raw)*DISCOVERY_RULES['train_fraction'])
 def windows(r):
  return [[[p[j] for j in ix] for p in r[i:i+w]] for i in range(0,len(r)-w+1,s)[:DISCOVERY_RULES['max_windows_per_split']]]
 train=windows(raw[:cut]);hold=windows(raw[cut:])
 if len(train)<DISCOVERY_RULES['min_train_windows'] or len(hold)<DISCOVERY_RULES['min_holdout_windows']:raise ValueError('可用窗口不足，请减小窗口或步长。')
 values=sorted(x[0][0] for x in train); cuts=[values[len(values)//3],values[len(values)*2//3]]
 cutgroups=assign({'cuts':cuts,'series':train})
 groups=[[r for r,g in zip(train,cutgroups) if g==k] for k in range(3)]
 clusters=[dict(id=k,name=['低起点','中起点','高起点'][k],count=len(group),share=len(group)/len(train),underrepresented=len(group)<.15*len(train),
  mean_curve=[[round(mean(r[t][j] for r in group),3) for j in range(len(ix))] for t in range(w)] if group else [],representative=group[0] if group else []) for k,group in enumerate(groups)]
 points=[dict(x=r[0][0],y=round(st.pstdev(p[0] for p in r),3),cluster=k) for r,k in zip(train,cutgroups)]
 return dict(cfg,columns=names,window=w,stride=s),dict(columns=names,clusters=clusters,points=points,train_windows=len(train),holdout_windows=len(hold)),(groups,hold,cuts)
def generation(cfg):
 source=jobs.get(cfg.get('discovery_id'))
 if not source or source[0]['kind']!='discover':raise ValueError('未找到来源结构实验。')
 d,extra=source; groups,hold,cuts=extra; sc=d['config']; n=cfg.get('count'); seed=cfg.get('seed'); target=cfg.get('target'); strength=cfg.get('strength',.08)
 if type(n)!=int or not 8<=n<=512 or type(seed)!=int or not 0<=seed<2**31 or (target is not None and (type(target)!=int or not 0<=target<3 or not groups[target])) or type(strength) not in (float,int) or not .01<=strength<=.3: raise ValueError('生成数量、种子、目标或变化幅度不合法。')
 if n*sc['window']*len(sc['columns'])>150000:raise ValueError('请缩小窗口数、窗口长度或变量数。')
 source_rows=[r for g in groups for r in g] if target is None else groups[target]
 rng=random.Random(seed); sig=[st.pstdev(p[i] for row in source_rows for p in row) for i in range(len(sc['columns']))]
 sample=[[ [round(v+rng.gauss(0,strength*sig[j]),4) for j,v in enumerate(p)] for p in rng.choice(source_rows)] for _ in range(n)]
 def counts(rows):
  labels=assign({'series':rows,'cuts':cuts})
  return [labels.count(i) for i in range(3)]
 a=counts(hold);b=counts(sample);t=[len(g) for g in groups]
 ev={'coverage':{'train_counts':t,'holdout_counts':a,'synthetic_counts':b,'training_modes':sum(x>0 for x in t),'generated_modes':sum(x>0 and y>0 for x,y in zip(t,b)),'ratio':sum(x>0 and y>0 for x,y in zip(t,b))/sum(x>0 for x in t)},'warnings':['基础版：以训练窗口重采样并加噪声。下游预测效用与隐私未评估。']}
 hist=[]; distances=[]
 for j in range(len(sig)):
  x=[p[j] for r in hold for p in r]; y=[p[j] for r in sample for p in r]; lo=min(x+y); hi=max(x+y)
  span=max(1e-8,hi-lo)/12
  def bins(data):
   out=[0]*12
   for v in data: out[min(11,int((v-lo)/span))]+=1
   return [round(k/len(data),5) for k in out]
  sx=sorted(x); sy=sorted(y); scale=st.pstdev(x)
  if scale>1e-9:
   steps=128
   distances.append(mean(abs(sx[int((k+.5)*len(sx)/steps)]-sy[int((k+.5)*len(sy)/steps)]) for k in range(steps))/scale)
  hist.append({'centers':[lo+(k+.5)*span for k in range(12)],'real':bins(x),'synthetic':bins(y)})
 ev['histograms']=hist
 if distances:ev['wasserstein_mean']=round(mean(distances),6)
 return dict(cfg,dataset_id=sc['dataset_id']),dict(columns=sc['columns'],evaluation=ev,sampling=dict(candidates=n,acceptance_rate=1),preview=dict(real=hold[:2],synthetic=sample[:3])),sample
def export(record,rows):
 sink=io.StringIO(); out=csv.writer(sink); cols=record['result']['columns']; out.writerow(['sample_id','step',*[chr(39)+c if c.lstrip().startswith(('=','+','-','@')) else c for c in cols]])
 for i,window in enumerate(rows):
  for t,row in enumerate(window):out.writerow([i,t,*row])
 data={'synthetic.csv':sink.getvalue().encode(),'report.json':enc(dict(record,engine=LABEL)),'report.html':'<!doctype html><meta charset=utf-8><h1>鼠先知引擎-基础版</h1><p>完整报告见 report.json。</p>'.encode()}
 data['manifest.json']=enc({'engine':LABEL,'experiment':record['id'],'config':record['config'],'source_sha256':inputs[record['config']['dataset_id']][0]['source_sha256'],'sha256':{k:stamp(v) for k,v in data.items()}})
 buf=io.BytesIO()
 with zipfile.ZipFile(buf,'w',compression=zipfile.ZIP_DEFLATED) as z:
  for k,v in data.items():z.writestr(k,v)
 return buf.getvalue()
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**k): super().__init__(*a,directory=str(D),**k)
 def response(self,status,body,kind='application/json; charset=utf-8'):
  if not isinstance(body,bytes):body=enc(body)
  self.send_response(status);self.send_header('Content-Type',kind);self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
 def do_GET(self):
  p=unquote(urlsplit(self.path).path)
  if not p.startswith(api+'/'):
   if not p.startswith('/assets/') and not (D/p.lstrip('/')).is_file():self.path='/index.html'
   return super().do_GET()
  p=p[len(api):]
  if p=='/capabilities':return self.response(200,{'engine':'basic','engine_label':LABEL,'discovery':DISCOVERY_RULES,'assistant':{'configured':False,'mode':'llm'}})
  if p=='/datasets':return self.response(200,{'datasets':list(active.copy().values()),'demos':[{k:m[k] for k in ['id','name','rows','channels']} for m,_ in demos.values()]})
  if p=='/jobs':return self.response(200,{'jobs':[j[0] for j in reversed(list(jobs.copy().values()))]})
  pieces=p.split('/')
  if len(pieces) in(3,4) and pieces[1]=='jobs' and pieces[2] in jobs:
   record,extra=jobs[pieces[2]]
   if len(pieces)==3:return self.response(200,record)
   if pieces[3]=='export' and record['kind']=='generate':return self.response(200,export(record,extra),'application/zip')
  self.response(404,{'error':'未找到这个实验。'})
 def do_POST(self):
  if ALLOW_UPLOAD:
   host=self.headers.get('Host','')
   if host not in (f'127.0.0.1:{self.server.server_port}',f'localhost:{self.server.server_port}') or self.headers.get('Sec-Fetch-Site')=='cross-site' or self.headers.get('Origin') not in (None,'http://'+host):
    return self.response(403,{'error':'基础版仅接受当前本地工作台的请求。'})
  with mutate:self.post()
 def post(self):
  p=urlsplit(self.path).path
  if p==api+'/datasets/upload':
   if not ALLOW_UPLOAD:return self.response(403,{'error':'云端试玩只接受内置示例。'})
   try:
    length=int(self.headers.get('Content-Length',0))
    if not 0<length<=2*1024*1024 or len(active)>=24:return self.response(413,{'error':'单个上传限 2 MB，工作区最多保留 24 个数据集。'})
    meta,rows=parse_upload(self.headers.get('Content-Type',''),self.rfile.read(length))
    active[meta['id']]=meta;inputs[meta['id']]=(meta,rows)
    return self.response(200,meta)
   except (ValueError,UnicodeError,csv.Error) as e:return self.response(400,{'error':str(e)[:140]})
  if p==api+'/assistant':return self.response(503,{'error':'基础版暂未启用 AI 助手。','code':'llm_not_configured'})
  try:
   length=int(self.headers.get('Content-Length',0))
   if not 0<length<=4096:raise ValueError('无效请求。')
   cfg=json.loads(self.rfile.read(length))
   if p==api+'/datasets/demo' and cfg.get('demo') in demos:
    id=cfg['demo']; inputs[id]=demos[id]; active[id]=demos[id][0];return self.response(200,active[id])
   if p not in [api+'/discover',api+'/generate']:return self.response(404,{'error':'此操作不支持。'})
   if len(jobs)>=60: return self.response(429,{'error':'当前会话实验已满。'})
   kind=p.split('/')[-1]; config,result,extra=(discovery if kind=='discover' else generation)(cfg)
   id='demo-'+uuid.uuid4().hex[:12]; record=dict(id=id,kind=kind,engine=LABEL,status='completed',created=datetime.now(timezone.utc).isoformat(),config=config,result=result)
   jobs[id]=(record,extra);self.response(202,record)
  except (ValueError,TypeError,AttributeError) as e:self.response(400,{'error':str(e)[:140]})
def main():
 global ALLOW_UPLOAD,D
 parser=argparse.ArgumentParser(description=LABEL)
 parser.add_argument('--port',type=int,default=int(os.environ.get('PORT','8080')))
 parser.add_argument('--host',default='127.0.0.1')
 parser.add_argument('--dist',type=Path,default=D)
 parser.add_argument('--demo-only',action='store_true')
 args=parser.parse_args()
 D=args.dist.resolve()
 ALLOW_UPLOAD=not args.demo_only and args.host=='127.0.0.1'
 if not (D/'index.html').is_file():parser.error('找不到前端构建。')
 print(f'{LABEL}: http://127.0.0.1:{args.port}',flush=True)
 ThreadingHTTPServer((args.host,args.port),H).serve_forever()

if __name__=='__main__': main()
