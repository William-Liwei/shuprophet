"""Local, dependency-free baseline for ShuProphet Data Studio."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit,unquote
from datetime import datetime,timezone
from collections import Counter
from decimal import Decimal,localcontext
from html import escape
from pathlib import Path
import argparse,os,json,math,random,statistics as st,hashlib,io,csv,zipfile,uuid,threading,re,hmac,secrets
from email.parser import BytesParser
from email.policy import default
from basic_quality import temporal_evidence,exact_duplicate_rate
D=Path(__file__).resolve().parents[1]/'frontend/dist'
ALLOW_UPLOAD=False
LABEL='鼠先知引擎-基础版'
DISCOVERY_RULES={'max_columns':2,'train_fraction':.8,'min_train_windows':3,'min_holdout_windows':1,'max_windows_per_split':180}
METHOD='basic-resample-noise-v1'
UPLOAD_RULES={'max_file_bytes':2*1024*1024,'max_rows':20000,'max_numeric_columns':16,'max_datasets':24}
TODAY=datetime.now(timezone.utc).isoformat()
api='/api/studio'
jobs={}
JOB_LIMIT=60
LIFECYCLE_KEY=secrets.token_bytes(32)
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
TIME_HEADERS={'time','timestamp','datetime','date','时间','日期'}
ISO_TIME=re.compile(r'[0-9]{4}-[0-9]{2}-[0-9]{2}(?:[T ][0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:[.,][0-9]{1,6})?)?(?:Z|[+-][0-9]{2}:[0-9]{2})?)?')
NUMERIC_TIME=re.compile(r'[+-]?[0-9]{1,24}(?:\.[0-9]{1,12})?')
ROW_ORDER_WARNING='训练和留出按 CSV 原始行序切分；未验证时间先后。'
def inspect_time_order(values):
 if values and all(NUMERIC_TIME.fullmatch(v) for v in values):
  unit='time_column_units'
  keys=[Decimal(v) for v in values]
 elif values and all(ISO_TIME.fullmatch(v) for v in values):
  unit='seconds'
  try: keys=[datetime.fromisoformat(v.replace('Z','+00:00')) for v in values]
  except ValueError: return 'unverified',None
  # Naive dates are comparable as written. Do not guess a timezone for them.
  if len({key.tzinfo is not None for key in keys})>1:return 'unverified',None
 else:return 'unverified',None
 if any(b<=a for a,b in zip(keys,keys[1:])):
  raise ValueError('时间列必须从早到晚严格递增。请按时间升序排列并处理重复时间，再导入 CSV；不会自动重排。')
 with localcontext() as ctx:
  ctx.prec=48
  differences=(b-a for a,b in zip(keys,keys[1:]))
  if unit=='seconds':
   differences=(Decimal(delta.days*86400000000+delta.seconds*1000000+delta.microseconds)/1000000 for delta in differences)
  steps=Counter(differences)
  if not steps:return 'ascending',None
  expected,count=steps.most_common(1)[0]; total=len(keys)-1
  return 'ascending',{'status':'regular' if count==total else 'irregular','unit':unit,'intervals':total,
                      'typical':format(expected.normalize(),'f') if count>total/2 else None,
                      'outside_typical':total-count if count>total/2 else None}
def check_time_order(values):
 return inspect_time_order(values)[0]
def split_evidence(meta, cut, total):
 order=meta.get('time_order','generated' if meta['source']=='demo' else 'unverified')
 return {'order':order,'train_rows':cut,'holdout_rows':total-cut}
def parse_upload(content_type, payload):
 if not content_type.startswith('multipart/form-data;'):raise ValueError('请选择一个 CSV 文件。')
 message=BytesParser(policy=default).parsebytes(b'Content-Type: '+content_type.encode('ascii')+b'\r\n\r\n'+payload)
 part=next((p for p in message.iter_parts() if p.get_param('name',header='content-disposition')=='file'),None)
 if part is None or not (part.get_filename() or '').lower().endswith('.csv'):raise ValueError('请选择 UTF-8 编码的 CSV 文件。')
 raw_csv=part.get_payload(decode=True)
 name=Path(part.get_filename().replace(chr(92),'/')).name[:120]
 return parse_csv_bytes(raw_csv,name)
def parse_csv_bytes(raw_csv,name):
 if not raw_csv or len(raw_csv)>UPLOAD_RULES['max_file_bytes']:raise ValueError('单个 CSV 文件限 2 MB。')
 stream=io.StringIO(raw_csv.decode('utf-8-sig'),newline='')
 reader=csv.reader(stream,strict=True)
 def record():
  first_line=reader.line_num+1
  try:return first_line,next(reader,None)
  except csv.Error:
   raise ValueError(f'CSV 第 {first_line} 行的引号或字段格式无效。请检查成对双引号与英文逗号。') from None
 _,names=record()
 if not names or len(names)>17:raise ValueError('CSV 表头最多 16 个数值列与 1 个时间列。')
 for i,column_name in enumerate(names):
  if not column_name.strip() or len(column_name)>80:raise ValueError(f'表头第 {i+1} 列需要 1–80 个字符的变量名。')
 folded={}
 for i,column in enumerate(names):
  key=column.strip().casefold()
  if key in folded:raise ValueError(f'表头第 {folded[key]+1} 和第 {i+1} 列重复（忽略首尾空格和大小写）。请改成不同的列名。')
  folded[key]=i
 time_indices=[i for i,n in enumerate(names) if n.strip().lower() in TIME_HEADERS]
 if len(time_indices)>1:raise ValueError('基础版最多接受 1 个时间列；请保留用于排序的时间列。')
 indices=[i for i in range(len(names)) if i not in time_indices]
 if not 1<=len(indices)<=UPLOAD_RULES['max_numeric_columns']:raise ValueError('需要 1–16 个数值列。')
 rows=[]; timestamps=[]
 while True:
  line,row=record()
  if row is None:break
  if not row:continue
  if len(row)!=len(names):raise ValueError(f'CSV 第 {line} 行有 {len(row)} 列；表头有 {len(names)} 列。请补齐或删除多余的字段。')
  if len(rows)>=UPLOAD_RULES['max_rows']:raise ValueError(f'CSV 第 {line} 行超过 20,000 条数据上限。请减少行数。')
  vals=[]
  for i in indices:
   try:v=float(row[i])
   except ValueError:
    raise ValueError(f'基础版要求数值列完整；CSV 第 {line} 行、第 {i+1} 列为空或不是数值。') from None
   if not math.isfinite(v) or abs(v)>1e15:
    raise ValueError(f'数值超出基础版支持范围：CSV 第 {line} 行、第 {i+1} 列须为绝对值不超过 1e15 的有限数。')
   vals.append(v)
  rows.append(vals)
  if time_indices:timestamps.append(row[time_indices[0]].strip())
 if len(rows)<24:raise ValueError(f'至少导入 24 行数值记录（当前 {len(rows)} 行）。')
 key='csv-'+uuid.uuid4().hex[:12]
 cols=[names[i] for i in indices]
 order,cadence=inspect_time_order(timestamps) if time_indices else ('absent',None)
 meta=profile(key,name,cols,rows,'upload')
 meta.update(time_order=order,source_csv_sha256=stamp(raw_csv),cadence=cadence)
 if cadence:
  unit='秒' if cadence['unit']=='seconds' else '时间列单位'
  if cadence['status']=='regular':
   meta['frequency']=cadence['typical']+' '+unit
  else:
   meta['frequency']='间隔不均匀'
   typical,c= cadence['typical'],cadence['outside_typical']
   detail=(f'与常见间隔 {typical} {unit} 不同的间隔有 {c} 处。' if typical else '没有占多数的采样间隔。')
   meta['warnings'].append('采样间隔不均匀。'+detail+'基础版按原始步数构建窗口，不会自动补点或重采样。')
 if order!='ascending':meta['warnings'].append(ROW_ORDER_WARNING)
 return meta,rows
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
 return dict(cfg,columns=names,window=w,stride=s),dict(columns=names,clusters=clusters,points=points,train_windows=len(train),holdout_windows=len(hold),split=split_evidence(meta,cut,len(raw))),(groups,hold,cuts)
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
 ev={'coverage':{'train_counts':t,'holdout_counts':a,'synthetic_counts':b,'training_modes':sum(x>0 for x in t),'generated_modes':sum(x>0 and y>0 for x,y in zip(t,b)),'ratio':sum(x>0 and y>0 for x,y in zip(t,b))/sum(x>0 for x in t)},'warnings':['基础版：以训练窗口重采样并加噪声。下游预测效用与隐私未评估。完全重复率按导出精度（小数四位）比较，不能证明隐私。']}
 meta,raw=inputs[sc['dataset_id']]
 split=split_evidence(meta,int(len(raw)*DISCOVERY_RULES['train_fraction']),len(raw))
 for warning in meta['warnings']:
  ev['warnings'].append(warning)
 hist=[]; distances=[]
 upstream={'id':cfg['discovery_id'],'config':{key:sc[key] for key in ('dataset_id','columns','window','stride')},
           'train_windows':sum(t),'holdout_windows':len(hold)}
 for j in range(len(sig)):
  distance=None
  x=[p[j] for r in hold for p in r]; y=[p[j] for r in sample for p in r]; lo=min(x+y); hi=max(x+y)
  span=max(1e-8,hi-lo)/12
  def bins(data):
   out=[0]*12
   for v in data: out[min(11,int((v-lo)/span))]+=1
   return [round(k/len(data),5) for k in out]
  sx=sorted(x); sy=sorted(y); scale=st.pstdev(x)
  if scale>1e-9:
   steps=128
   distance=mean(abs(sx[int((k+.5)*len(sx)/steps)]-sy[int((k+.5)*len(sy)/steps)]) for k in range(steps))/scale
   distances.append(distance)
  hist.append({'centers':[lo+(k+.5)*span for k in range(12)],'real':bins(x),'synthetic':bins(y),
               'wasserstein':round(distance,6) if distance is not None else None})
 ev['histograms']=hist
 ev.update(temporal_evidence(hold,sample,len(sig),sc['window']))
 ev['privacy']={'exact_duplicate_rate':exact_duplicate_rate((w for group in groups for w in group),sample)}
 if distances:ev['wasserstein_mean']=round(mean(distances),6)
 return dict(discovery_id=cfg['discovery_id'],dataset_id=sc['dataset_id'],count=n,seed=seed,target=target,strength=strength),dict(columns=sc['columns'],method=METHOD,frequency=meta.get('frequency'),split=split,discovery=upstream,evaluation=ev,sampling=dict(candidates=n,acceptance_rate=1),preview=dict(real=hold[:2],synthetic=sample[:3])),sample
def html_report(record):
 result=record['result']; cfg=record['config']; upstream=result['discovery']; source=upstream['config']
 split=result['split']; ev=result['evaluation']; coverage=ev['coverage']
 order={'ascending':'已验证时间升序','generated':'内置示例顺序','absent':'按行序，未提供时间列','unverified':'按行序，未验证时间先后'}[split['order']]
 distance=ev.get('wasserstein_mean')
 pairs=[('实验编号',record['id']),('生成方法',result['method']),('来源结构实验',upstream['id']),
        ('分析变量','、'.join(source['columns'])),('窗口长度 / 步长',f"{source['window']} / {source['stride']}"),
        ('训练 / 留出行数',f"{split['train_rows']} / {split['holdout_rows']}"),('切分依据',order),
        ('训练 / 留出窗口',f"{upstream['train_windows']} / {upstream['holdout_windows']}"),
        ('生成窗口 / 随机种子',f"{cfg['count']} / {cfg['seed']}"),
        ('变化幅度',cfg['strength']),('生成目标','整体分布' if cfg['target'] is None else f"模式 {cfg['target']}"),
        ('训练模式覆盖',f"{coverage['generated_modes']} / {coverage['training_modes']}"),
        ('平均标准化分布距离', '不可计算' if distance is None else distance),
        ('时间依赖差异',ev.get('acf_mae','不可计算')),('频谱差异',ev.get('spectral_js_distance','不可计算')),
        ('与训练窗口完全相同',f"{ev['privacy']['exact_duplicate_rate']:.1%}")]
 table=''.join(f'<tr><th scope="row">{escape(k)}</th><td>{escape(str(v))}</td></tr>' for k,v in pairs)
 notes=''.join(f'<li>{escape(note)}</li>' for note in ev['warnings'])
 return ('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
         '<title>鼠先知 · 实验质量报告</title><style>body{font:16px/1.7 system-ui;color:#152b26;background:#f3f8f4;margin:0}'
         'main{max-width:860px;margin:auto;padding:24px}table{border-collapse:collapse;width:100%;background:white}'
         'th,td{padding:10px 14px;border-bottom:1px solid #cedbd0;text-align:left;overflow-wrap:anywhere}'
         'th{width:45%}h1,h2{line-height:1.25}</style><main><h1>鼠先知 · 实验质量报告</h1><p>'
         +LABEL+'</p><table><caption>数据与实验配置</caption>'+table+'</table><h2>如何解读</h2><ul>'+notes+
         '</ul><p>本数据包不包含原始留出曲线。合成窗口仍可能与训练数据相同，分享前请审阅。详细数据见 report.json；文件指纹与完整配置见 manifest.json。</p></main></html>').encode()
def sample_csv(cols,rows):
 sink=io.StringIO(); out=csv.writer(sink); out.writerow(['sample_id','step',*[chr(39)+c if c.lstrip().startswith(('=','+','-','@')) else c for c in cols]])
 for i,window in enumerate(rows):
  for t,row in enumerate(window):out.writerow([i,t,*row])
 return sink.getvalue().encode()
def export(record,rows):
 # Holdout curve previews stay in the live workspace; never copy original
 # held-out measurement rows to a portable package.
 result=dict(record['result'])
 preview=dict(result.get('preview',{}))
 preview.pop('real',None)
 result['preview']=preview
 safe_record=dict(record,engine=LABEL,result=result)
 data={'synthetic.csv':sample_csv(result['columns'],rows),'report.json':enc(safe_record),'report.html':html_report(record)}
 meta=inputs[record['config']['dataset_id']][0]
 manifest={'engine':LABEL,'experiment':record['id'],'config':record['config'],'source_sha256':meta['source_sha256'],'split':record['result']['split'],'method':record['result']['method'],'discovery':record['result']['discovery'],'raw_holdout_preview_included':False,'sha256':{k:stamp(v) for k,v in data.items()}}
 if 'source_csv_sha256' in meta:manifest['source_csv_sha256']=meta['source_csv_sha256']
 data['manifest.json']=enc(manifest)
 buf=io.BytesIO()
 with zipfile.ZipFile(buf,'w',compression=zipfile.ZIP_DEFLATED) as z:
  for k,v in data.items():z.writestr(k,v)
 return buf.getvalue()
def used_dataset_ids():
 return {record['config'].get('dataset_id') for record,_ in jobs.copy().values()}
def retain_upload(meta,rows):
 previous=[item for item in active.values() if item.get('source')=='upload']
 existing=next((item for item in previous if item.get('source_csv_sha256')==meta['source_csv_sha256']),None)
 if existing:return dict(existing,duplicate=True)
 if len(previous)>=UPLOAD_RULES['max_datasets']:return None
 active[meta['id']]=meta;inputs[meta['id']]=(meta,rows)
 return dict(meta,duplicate=False)
def discard_unused_upload(key):
 meta=active.get(key) if isinstance(key,str) else None
 if not meta or meta.get('source')!='upload':return 'missing'
 if key in used_dataset_ids():return 'in_use'
 active.pop(key);inputs.pop(key,None)
 return 'removed'
def job_quota():
 return {'used':len(jobs),'limit':JOB_LIMIT,'scope':'basic-process','individual_removal':ALLOW_UPLOAD}
def removal_preview(id):
 if not isinstance(id,str) or not re.fullmatch(r'demo-[0-9a-f]{12}',id):return 400,{'error':'请使用有效的单个实验编号。'}
 snapshot=jobs.get(id)
 if snapshot is None:return 404,{'error':'没有找到此实验；可能已经被移除。'}
 record=snapshot[0]
 if record.get('status')!='completed':return 409,{'error':'仅可移除已经完成的实验记录。'}
 dataset=active.get(record['config'].get('dataset_id'))
 if not dataset:return 409,{'error':'未找到实验的数据集，不能安全移除。'}
 dependents=[other['id'] for other,_ in jobs.values() if other['kind']=='generate' and other['config'].get('discovery_id')==id]
 token=hmac.new(LIFECYCLE_KEY,enc([id,record['created']]),'sha256').hexdigest() if not dependents else None
 return 200,{'id':id,'kind':record['kind'],'created':record['created'],'dataset_id':dataset['id'],'dataset_name':dataset['name'],
            'dependents':dependents,'token':token}
def remove_job(id, token):
 status,preview=removal_preview(id)
 if status!=200:return status,preview
 if preview['dependents']:return 409,{'error':'已有生成实验引用此结构实验。请先保护或移除引用它的生成记录。','dependents':preview['dependents']}
 if not isinstance(token,str) or not re.fullmatch(r'[0-9a-f]{64}',token) or not hmac.compare_digest(token,preview['token']):
  return 409,{'error':'确认信息不匹配。请重新预览这条记录，再确认移除。'}
 del jobs[id]
 return 200,{'removed':id,'quota':job_quota()}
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
  if p=='/capabilities':return self.response(200,{'engine':'basic','engine_label':LABEL,'discovery':DISCOVERY_RULES,'dataset_upload':dict(UPLOAD_RULES,available=ALLOW_UPLOAD),'assistant':{'configured':False,'mode':'llm'}})
  if p=='/datasets':
   with mutate:
    used=used_dataset_ids()
    profiles=[dict(meta,removable=ALLOW_UPLOAD and meta['source']=='upload' and key not in used)
              for key,meta in active.items()]
   return self.response(200,{'datasets':profiles,'demos':[{k:m[k] for k in ['id','name','rows','channels']} for m,_ in demos.values()]})
  if p=='/jobs':
   with mutate:snapshot={'jobs':[j[0] for j in reversed(list(jobs.values()))],'quota':job_quota()}
   return self.response(200,snapshot)
  pieces=p.split('/')
  if len(pieces) in(3,4) and pieces[1]=='jobs':
   with mutate:
    snapshot=jobs.get(pieces[2])
    if snapshot:
     record,extra=snapshot
     if len(pieces)==4 and pieces[3]=='export' and record['kind']=='generate':package=export(record,extra)
     else:package=None
   if snapshot:
    if len(pieces)==3:return self.response(200,record)
    if package is not None:return self.response(200,package,'application/zip')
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
    if not 0<length<=UPLOAD_RULES['max_file_bytes']+16*1024:return self.response(413,{'error':'单个上传限 2 MB。'})
    meta,rows=parse_upload(self.headers.get('Content-Type',''),self.rfile.read(length))
    retained=retain_upload(meta,rows)
    if retained is None:return self.response(413,{'error':'已达到 24 个上传文件上限。可先移除未用于实验的文件，再导入。'})
    return self.response(200,retained)
   except (ValueError,UnicodeError,csv.Error) as e:return self.response(400,{'error':str(e)[:140]})
  if p==api+'/assistant':return self.response(503,{'error':'基础版暂未启用 AI 助手。','code':'llm_not_configured'})
  try:
   length=int(self.headers.get('Content-Length',0))
   if not 0<length<=4096:raise ValueError('无效请求。')
   cfg=json.loads(self.rfile.read(length))
   if p in (api+'/jobs/removal-preview',api+'/jobs/remove'):
    if not ALLOW_UPLOAD:return self.response(403,{'error':'实验管理仅在本机工作台可用。'})
    if self.headers.get_content_type()!='application/json':return self.response(415,{'error':'请使用本机工作台确认移除。'})
    if not isinstance(cfg,dict):raise ValueError('请一次只使用一个实验编号。')
    if p.endswith('/removal-preview'):return self.response(*removal_preview(cfg.get('job_id')))
    if cfg.get('confirm') is not True:return self.response(400,{'error':'请明确确认移除这条实验记录。'})
    return self.response(*remove_job(cfg.get('job_id'),cfg.get('token')))
   if p==api+'/datasets/remove':
    if not ALLOW_UPLOAD:return self.response(403,{'error':'仅本机工作台可管理已上传文件。'})
    key=cfg.get('dataset_id')
    outcome=discard_unused_upload(key)
    if outcome=='in_use':return self.response(409,{'error':'此文件已经用于实验。为保留原始来源和报告，不能移除。'})
    if outcome=='missing':return self.response(404,{'error':'这不是可移除的已上传文件。'})
    return self.response(200,{'removed':key})
   if p==api+'/datasets/demo' and cfg.get('demo') in demos:
    id=cfg['demo']; inputs[id]=demos[id]; active[id]=demos[id][0];return self.response(200,active[id])
   if p not in [api+'/discover',api+'/generate']:return self.response(404,{'error':'此操作不支持。'})
   if len(jobs)>=JOB_LIMIT:
    message='当前基础版会话已用满 60 个实验名额。' + ('可在实验记录中预览并移除不再使用的本机实验。' if ALLOW_UPLOAD else '此试玩不提供记录移除。')
    return self.response(429,{'error':message,'quota':job_quota()})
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
