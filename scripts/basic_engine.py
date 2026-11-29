"""Local, dependency-free baseline for ShuProphet Data Studio."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit,unquote
from datetime import datetime,timezone
from collections import Counter
from decimal import Decimal,localcontext
from pathlib import Path
import argparse,os,json,math,random,statistics as st,hashlib,io,csv,zipfile,uuid,threading,re,hmac,secrets
from email.parser import BytesParser
from email.policy import default
from basic_quality import temporal_evidence,exact_duplicate_rate
from basic_selection import CAP, MAX_STRIDE, coverage as window_selection
from basic_report_layout import offline_report
from basic_forecast import forecast_probe
from basic_pairwise import paired_correlation
from basic_window_phases import window_phases
from basic_tail_runs import tail_runs
from basic_near_copy import audit_near_copy
from basic_increments import window_increments
from basic_joint_states import joint_states
from basic_joint_dynamics import joint_dynamics
from basic_train_regime import train_regime
from basic_template_provenance import template_supply,template_draws,draw_templates
from basic_block_stress import block_stress
from basic_empirical_w1 import report as empirical_w1_report, summarize_variable as w1_variable
from basic_generation_receipts import GenerationReceipts
from basic_csv_schema import CsvSchemaConflict
from basic_csv_copy import build_csv_copy,dataset_request
from basic_lag_alignment import lag_alignment, MAX_RADIUS as LAG_RADIUS
D=Path(__file__).resolve().parents[1]/'frontend/dist'
ALLOW_UPLOAD=False
LABEL='鼠先知引擎-基础版'
DISCOVERY_RULES={'max_columns':2,'train_fraction':.8,'min_train_windows':3,'min_holdout_windows':1,'max_windows_per_split':CAP,'max_stride':MAX_STRIDE}
METHOD='basic-resample-noise-v1'
UPLOAD_RULES={'max_file_bytes':2*1024*1024,'max_rows':20000,'max_numeric_columns':16,'max_datasets':24}
TODAY=datetime.now(timezone.utc).isoformat()
api='/api/studio'
jobs={}
generation_receipts=GenerationReceipts()
JOB_LIMIT=60
LIFECYCLE_KEY=secrets.token_bytes(32)
lag_worker=threading.Lock()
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
def inspect_time_order(values, source_lines=None, *, interval_audit=None):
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
  differences=list(differences)
  steps=Counter(differences)
  if not steps:return 'ascending',None
  expected,count=steps.most_common(1)[0]; total=len(keys)-1
  typical=expected if count*2>total else None
  if interval_audit is not None and typical is not None:
   interval_audit.append(0)
   for step in differences:interval_audit.append(interval_audit[-1]+(step!=typical))
  fmt=lambda value:format(value.normalize(),'f')
  metadata={'status':'regular' if count==total else 'irregular','unit':unit,'intervals':total,
            'typical':fmt(typical) if typical is not None else None,
            'outside_typical':total-count if typical is not None else None}
  if source_lines is not None:
   # Only bounded durations and source file line numbers survive the parser, not source timestamps.
   limit=16
   frequencies=sorted(steps.items(),key=lambda item:(-item[1],item[0]))[:6]
   detail=dict(version=1, frequency=[dict(interval=fmt(step),count=n) for step,n in frequencies],
               other_intervals=total-sum(n for _,n in frequencies),max_locations_per_direction=limit,
               longer_count=None,shorter_count=None,locations=[])
   if typical is not None:
    for key,positive in [('longer',True),('shorter',False)]:
     deviations=[(i,step) for i,step in enumerate(differences) if (step>typical if positive else step<typical)]
     detail[key+'_count']=len(deviations)
     for index,step in sorted(deviations,key=lambda row:(-abs(row[1]-typical),row[0]))[:limit]:
      detail['locations'].append(dict(direction=key,from_csv_line=source_lines[index],
                                      to_csv_line=source_lines[index+1],interval=fmt(step),deviation=fmt(step-typical)))
   metadata['inspection']=detail
  return 'ascending',metadata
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
 hints=[p for p in message.iter_parts() if p.get_param('name',header='content-disposition')=='time_column']
 if not hints:return parse_csv_bytes(raw_csv,name)
 hint=hints[0].get_payload(decode=True)
 if len(hints)!=1 or not isinstance(hint,bytes) or not re.fullmatch(rb'(?:[1-9]|1[0-7])',hint):
  raise ValueError('请选择一个明确的原表头列号。')
 return parse_csv_bytes(raw_csv,name,time_column=int(hint))
class BasicCsvProfile(dict):
 # Non-JSON state for exact local diagnostics. Raw timestamps are not retained.
 pass
def parse_csv_bytes(raw_csv,name,*,time_column=None):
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
 if time_column is not None:
  if type(time_column) is not int or not 1<=time_column<=len(names):raise ValueError('所选时间列不在这个文件的表头。')
  time_indices=[time_column-1]
 else:time_indices=[i for i,n in enumerate(names) if n.strip().lower() in TIME_HEADERS]
 if len(time_indices)>1:raise ValueError('基础版最多接受 1 个时间列；请保留用于排序的时间列。')
 indices=[i for i in range(len(names)) if i not in time_indices]
 if not 1<=len(indices)<=UPLOAD_RULES['max_numeric_columns']:raise ValueError('需要 1–16 个数值列。')
 rows=[]; timestamps=[]; time_lines=[]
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
  time_lines.append(line)
  if time_indices:timestamps.append(row[time_indices[0]].strip())
 if len(rows)<24:raise ValueError(f'至少导入 24 行数值记录（当前 {len(rows)} 行）。')
 key='csv-'+uuid.uuid4().hex[:12]
 cols=[names[i] for i in indices]
 lag_gaps=[]
 order,cadence=inspect_time_order(timestamps,time_lines,interval_audit=lag_gaps) if time_indices else ('absent',None)
 if time_column is not None and order!='ascending':
  raise ValueError('所选时间列不能验证为统一格式的明确时间。请检查格式或选择其他列；不会推测时间。')
 meta=BasicCsvProfile(profile(key,name,cols,rows,'upload'))
 meta.lag_gap_prefix=lag_gaps
 meta.lag_source_lines=time_lines
 meta.update(time_order=order,source_csv_sha256=stamp(raw_csv),cadence=cadence)
 meta['original_columns']=[{'index':i+1,'name':name,'role':'time' if i in time_indices else 'numeric'} for i,name in enumerate(names)]
 if time_column is not None:
  meta['source_schema']={'version':1,'time_column':time_column,'header':names[time_column-1]}
  # A raw-file digest alone is no longer enough to bind a manually interpreted asset.
  meta['source_binding_sha256']=stamp(enc(['native-time-column-v1',meta['source_csv_sha256'],meta['source_schema']]))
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
 if type(w)!=int or type(s)!=int or not 8<=w<=256 or not 1<=s<=MAX_STRIDE or not isinstance(names,list) or not 1<=len(names)<=DISCOVERY_RULES['max_columns'] or any(n not in meta['columns'] for n in names) or len(set(names))!=len(names):raise ValueError('窗口、步长或变量不在基础版范围内。')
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
 # Training windows are constructed in original data-row order. Write explicit
 # provenance rather than asking clients to infer it from the plotted positions.
 points=[dict(x=r[0][0],y=round(st.pstdev(p[0] for p in r),3),cluster=k,
              window_index=i+1,first_data_row=i*s+1,last_data_row=i*s+w)
         for i,(r,k) in enumerate(zip(train,cutgroups))]
 split=split_evidence(meta,cut,len(raw))
 regime=train_regime(train,cut,names,w,s,split['order'],meta['source_sha256'])
 supply=template_supply(cutgroups,w,s,meta['source_sha256'])
 return dict(cfg,columns=names,window=w,stride=s),dict(columns=names,clusters=clusters,points=points,train_windows=len(train),holdout_windows=len(hold),selection=window_selection(cut,len(raw)-cut,w,s),split=split,projection_kind='basic-first-signal-v1',training_regime=regime,template_supply=supply),(groups,hold,cuts)
def generation(cfg):
 source=jobs.get(cfg.get('discovery_id'))
 if not source or source[0]['kind']!='discover':raise ValueError('未找到来源结构实验。')
 d,extra=source; groups,hold,cuts=extra; sc=d['config']; n=cfg.get('count'); seed=cfg.get('seed'); target=cfg.get('target'); strength=cfg.get('strength',.08)
 if type(n)!=int or not 8<=n<=512 or type(seed)!=int or not 0<=seed<2**31 or (target is not None and (type(target)!=int or not 0<=target<3 or not groups[target])) or type(strength) not in (float,int) or not .01<=strength<=.3: raise ValueError('生成数量、种子、目标或变化幅度不合法。')
 if n*sc['window']*len(sc['columns'])>150000:raise ValueError('请缩小窗口数、窗口长度或变量数。')
 source_rows=[r for g in groups for r in g] if target is None else groups[target]
 rng=random.Random(seed); sig=[st.pstdev(p[i] for row in source_rows for p in row) for i in range(len(sc['columns']))]
 sample,drawn_offsets=draw_templates(source_rows,rng,n,strength,sig)
 def counts(rows):
  labels=assign({'series':rows,'cuts':cuts})
  return [labels.count(i) for i in range(3)]
 a=counts(hold);b=counts(sample);t=[len(g) for g in groups]
 ev={'coverage':{'train_counts':t,'holdout_counts':a,'synthetic_counts':b,'training_modes':sum(x>0 for x in t),'generated_modes':sum(x>0 and y>0 for x,y in zip(t,b)),'ratio':sum(x>0 and y>0 for x,y in zip(t,b))/sum(x>0 for x in t)},'warnings':['基础版：以训练窗口重采样并加噪声。下游预测效用与隐私未评估。完全重复率按导出精度（小数四位）比较，不能证明隐私。']}
 meta,raw=inputs[sc['dataset_id']]
 split=split_evidence(meta,int(len(raw)*DISCOVERY_RULES['train_fraction']),len(raw))
 for warning in meta['warnings']:
  ev['warnings'].append(warning)
 hist=[]; distances=[]; empirical=[]
 upstream={'id':cfg['discovery_id'],'config':{key:sc[key] for key in ('dataset_id','columns','window','stride')},
           'train_windows':sum(t),'holdout_windows':len(hold),
           'selection':window_selection(split['train_rows'],split['holdout_rows'],sc['window'],sc['stride'])}
 if 'source_schema' in meta:upstream['source_schema']=meta['source_schema']
 for j in range(len(sig)):
  distance=None
  x=[p[j] for r in hold for p in r]; y=[p[j] for r in sample for p in r]; lo=min(x+y); hi=max(x+y)
  span=max(1e-8,hi-lo)/12
  def bins(data):
   out=[0]*12
   for v in data: out[min(11,int((v-lo)/span))]+=1
   return [round(k/len(data),5) for k in out]
  sx=sorted(x); sy=sorted(y); scale=st.pstdev(x)
  empirical.append(w1_variable(sc['columns'][j],sx,sy,scale))
  if scale>1e-9:
   steps=128
   distance=mean(abs(sx[int((k+.5)*len(sx)/steps)]-sy[int((k+.5)*len(sy)/steps)]) for k in range(steps))/scale
   distances.append(distance)
  hist.append({'centers':[lo+(k+.5)*span for k in range(12)],'real':bins(x),'synthetic':bins(y),
               'wasserstein':round(distance,6) if distance is not None else None})
 exact_w1=empirical_w1_report(empirical,len(hold)*sc['window'],len(sample)*sc['window'],
                              upstream['selection']['holdout']['distinct_rows'],meta['source_sha256'])
 ev['histograms']=hist
 ev.update(temporal_evidence(hold,sample,len(sig),sc['window']))
 ev['privacy']={'exact_duplicate_rate':exact_duplicate_rate((w for group in groups for w in group),sample)}
 if distances:ev['wasserstein_mean']=round(mean(distances),6)
 # Discovery clusters reorganize training windows. Recover the exact original prefix
 # order from the same raw rows, recipe and cap for de-duplicated transition IDs.
 train_source=raw[:split['train_rows']]
 columns_at=[meta['columns'].index(name) for name in sc['columns']]
 starts=range(0,len(train_source)-sc['window']+1,sc['stride'])[:CAP]
 train_windows=[[[point[col] for col in columns_at] for point in train_source[i:i+sc['window']]] for i in starts]
 probe=forecast_probe(train_windows,hold,sample,sc['columns'],sc['stride'])
 tails=tail_runs(train_windows,hold,sample,sc['columns'],sc['window'],sc['stride'],meta['source_sha256'])
 near=audit_near_copy(train_windows,hold,sample,sc['columns'],sc['window'],sc['stride'],meta['source_sha256'])
 increments=window_increments(hold,sample,sc['columns'],sc['window'],sc['stride'],meta['source_sha256'])
 joint=joint_states(train_windows,hold,sample,sc['columns'],sc['window'],sc['stride'],meta['source_sha256'])
 dynamics=joint_dynamics(joint,train_windows,hold,sample)
 regime=train_regime(train_windows,split['train_rows'],sc['columns'],sc['window'],sc['stride'],split['order'],meta['source_sha256'])
 provenance=template_draws(assign({'series':train_windows,'cuts':cuts}),sc['window'],sc['stride'],meta['source_sha256'],target,drawn_offsets)
 stress=block_stress(hold,sample,sc['columns'],sc['window'],sc['stride'],split,meta['source_sha256'])
 return dict(discovery_id=cfg['discovery_id'],dataset_id=sc['dataset_id'],count=n,seed=seed,target=target,strength=strength),dict(columns=sc['columns'],method=METHOD,frequency=meta.get('frequency'),split=split,discovery=upstream,evaluation=ev,forecast_probe=probe,paired_correlation=paired_correlation(hold,sample,sc['columns']),window_phases=window_phases(hold,sample,sc['columns'],sc['window'],sc['stride'],meta['source_sha256']),tail_runs=tails,near_copy=near,window_increments=increments,joint_states=joint,joint_dynamics=dynamics,training_regime=regime,template_draws=provenance,block_stress=stress,empirical_w1=exact_w1,sampling=dict(candidates=n,acceptance_rate=1),preview=dict(real=hold[:2],synthetic=sample[:3])),sample
def html_report(record,source_sha256=None):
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
 schema=upstream.get('source_schema')
 if schema:pairs.append(('手动指定原始时间列',f"第 {schema['time_column']} 列 · {schema['header']}；保留原始顺序并验证时间升序"))
 selection=upstream.get('selection')
 if selection:
  pairs.append(('窗口选择规则',f"按每段行序取前 {selection['max_windows_per_split']} 个可用窗口；行号从 1 开始，范围可能有间隔。"))
  for label,key in [('训练段','train'),('留出段','holdout')]:
   side=selection[key]
   pairs.append((label+'实际范围',f"{side['analyzed_windows']} / {side['available_windows']} 个窗口；第 {side['first_row']}–{side['last_row']} 行，覆盖 {side['distinct_rows']} 个不同数据行"))
 pair=result.get('paired_correlation')
 if pair:
  if pair['status']=='single-channel':
   pairs.append(('同一步双变量相关','只选择一个变量，无法计算两变量相关。'))
  else:
   pairs.append(('同一步双变量相关',' × '.join(pair['columns'])+'；每窗 Pearson，仅描述线性同动，不代表因果或预测效用。'))
   for label,key in [('留出','holdout'),('合成','synthetic')]:
    side=pair[key]
    mid=side['median'] if side['median'] is not None else '不可计算'
    interval=(f"{side['q1']} 至 {side['q3']}" if side['q1'] is not None else '有效窗口不足')
    pairs.append((label+'相关分布',f"有效 {side['valid']} / {side['total']} 窗；中位数 {mid}；四分位范围 {interval}；(-1 至 1 分为五档) {side['bins']}"))
 phases=result.get('window_phases')
 if phases:
  phase_labels={'early':'前段','middle':'中段','late':'后段'}
  pairs.append(('按窗口阶段检验变化','以每窗首点为原点，比较各阶段窗内平均变化的分布。留出和合成窗不按序配对，窗口有重叠；这不是连续时间或通过判定。'))
  for phase in phases['phases']:
   label=phase_labels[phase['id']]
   pairs.append((label+' · 相对步 / 留出不同数据行',f"{phase['first_step']}–{phase['last_step']} / {phase['holdout_distinct_rows']}"))
   for name,both in zip(phases['columns'],phase['variables']):
    for title,key in [('留出','holdout'),('合成','synthetic')]:
     v=both[key]
     med=v['median']; spread='少于 4 窗' if v['q1'] is None else f"{v['q1']:.8g} 至 {v['q3']:.8g}"
     value='无可用窗口' if med is None else f"中位 {med:.8g}；四分位 {spread}；下降 / 平 / 上升 {v['negative']} / {v['flat']} / {v['positive']}"
     pairs.append((label+' · '+name+' · '+title,f"{v['windows']} 窗 / {v['point_visits']} 行次；{value}"))
 tails=result.get('tail_runs')
 if tails:
  directions={'high90':'高于 P90','high95':'高于 P95','low10':'低于 P10','low05':'低于 P05'}
  pairs.append(('窗口尾部持续性',f"仅用 {tails['calibration_rows']} 个不同训练行计算阈值；据内部相邻步计数，不拼接窗口。留出覆盖 {tails['holdout_distinct_rows']} 个不同数据行。边界段长度尚未知。"))
  for variable in tails['variables']:
   for rule in variable['rules']:
    prefix=variable['variable']+' · '+directions[rule['id']]
    pairs.append((prefix+' · 阈值',f"{rule['threshold']:.8g}（原单位，严格不等）"))
    for label,key in [('留出','holdout'),('合成','synthetic')]:
     item=rule[key]
     pairs.append((prefix+' · '+label,f"极端行次 {item['tail_visits']} / {item['point_visits']}；命中 {item['hit_windows']} / {item['windows']} 窗；窗内观察到 {item['starts_observed']} 次开始；触边 {item['boundary_segments']} 段；完整 {item['complete']} 段（1/2–3/4–7/8+ 步 {item['bins']}）"))
 near=result.get('near_copy')
 if near:
  pairs.append(('与训练数据的近似复制',f"使用 {near['calibration_rows']} 个不同训练行的标准差。同一步比较；每侧最多 {near['probe_limit']} 窗，参照全部 {near['train_windows']} 个已分析训练窗口。不判断匿名、成员推断或发布安全。"))
  if near['unscaled_columns']:
   pairs.append(('不计入距离的无尺度变量','、'.join(near['unscaled_columns'])+'；完整变量仍用于四位小数判重。'))
  if near['status']=='measured':
   for label,key in [('留出','holdout'),('合成','synthetic')]:
    v=near[key]; m=('≥' if v['median_censored'] else '')+f"{v['median_rms']:.8g}"
    pairs.append((label+' · 标准化 RMS',f"中位 {m}；抽样 {v['probed']} / {v['available']} 窗，到达上界 {v['capped']} 窗。"))
    for i,threshold in enumerate(near['thresholds']):
     pairs.append((label+f' · 距离不超过 {threshold:.2f}',f"{v['within'][i]} / {v['probed']} 窗；其中不是按四位小数完全重合的有 {v['within_not_exact'][i]} 窗。"))
  else:
   pairs.append(('近邻距离不可计算','所有选定变量均无训练尺度，未以零距离代替。'))
 increments=result.get('window_increments')
 if increments:
  pairs.append(('跨步波动检查','以同窗的后点减前点，另可减去窗内最小二乘线性斜率乘跨度；所报为不同步数下的汇总，不拼接窗口或换算秒数。'))
  for v in increments['variables']:
   for k in v['horizons']:
    prefix=v['variable']+' · '+str(k['steps'])+' 步'
    pairs.append((prefix+' · 留出不同数据点对',k['holdout_distinct_pairs']))
    for side,label in [('holdout','留出'),('synthetic','合成')]:
     for mode,kind in [('raw','原始'),('detrended','去线性趋势')]:
      q=k[side][mode]
      pairs.append((prefix+' · '+label+' · '+kind,f"{q['pairs']} 对次；带符号变化 P10 / P50 / P90：{q['signed_p10']:.8g} / {q['signed_p50']:.8g} / {q['signed_p90']:.8g}；绝对幅度 P50 / P90：{q['absolute_p50']:.8g} / {q['absolute_p90']:.8g}"))
 joint=result.get('joint_states')
 if joint:
  pairs.append(('两变量同一步的联合状态','用去重训练行分别设三分位切点，两边切点相同；并列切点合并。同一步统计分类共现，不涉及因果。'))
  if joint['status']=='measured':
   pairs.append(('联合 / 两个单变量总变差',f"{joint['tv']['joint']:.8g} / "+' / '.join(f'{x:.8g}' for x in joint['tv']['marginal'])))
   pairs.append(('切点 A / B',str(joint['cuts'])))
   pairs.append(('训练／留出／合成计数基数',' / '.join(str(joint['totals'][s]) for s in ('train','holdout','synthetic'))))
   pairs.append(('留出不同数据行',joint['holdout_distinct_rows']))
   for label,key in [('训练','train'),('留出','holdout'),('合成','synthetic')]:
    pairs.append((label+' · A 各档 × B 各档',str(joint['matrices'][key])))
  elif joint['status']=='flat-training':
   pairs.append(('不计算联合占比','下列变量训练值恒定：'+'、'.join(joint['flat'])))
  else:
   pairs.append(('不计算联合占比','只选择一个变量，无法观察两者同一步的状态。'))
 dynamics=result.get('joint_dynamics')
 if dynamics and dynamics['status']=='measured':
  compare=dynamics['comparison']; width=len(joint['cuts'][1])+1
  label=lambda k:f"A{k//width+1}×B{k%width+1}"
  def tv(v):return '未达到两侧支持门槛' if v is None else f'{v:.8g}'
  pairs.append(('两变量的状态转移',f"复用同一训练定档，只在各窗内部比较相邻点。两边各至少 {dynamics['min_origin']} 次起点才对比条件分布；去重留出点对 {dynamics['distinct_holdout_pairs']}，不换算秒数。"))
  pairs.append(('可比较留出对次 / 总对次 · 条件总变差',f"{compare['comparable_holdout_visits']} / {dynamics['totals']['holdout']} · {tv(compare['weighted_tv'])}"))
  pairs.append(('下一步状态顺序','、'.join(label(i) for i in range(len(compare['origins'])))))
  for i,origin in enumerate(compare['origins']):
   pairs.append((label(i)+' · 由相同起点出发',f"留出 {origin['holdout']} 次；合成 {origin['synthetic']} 次；条件总变差 {tv(origin['tv'])}"))
   for title,key in [('训练','train'),('留出','holdout'),('合成','synthetic')]:
    pairs.append((label(i)+' · '+title+'下一状态计数',str(dynamics['matrices'][key][i])))
 regime=result.get('training_regime')
 if regime:
  pairs.append(('训练前后段核对','固定原始训练段的中点、只比较已分析的不同训练行；不以留出数据决定训练口径。'))
  for label,key in [('前半段','early'),('后半段','late')]:
   side=regime[key]
   bounds=f"第 {side['first']}–{side['last']} 行（可有空档）" if side['distinct_rows'] else '未覆盖'
   pairs.append((label+' · 训练样本覆盖',f"{side['distinct_rows']} / {side['end']-side['start']+1} 行；{bounds}"))
  if regime['status']=='insufficient':
   pairs.append(('无法比较','至少每半段需要 8 个不同训练数据行；不把未覆盖认为稳定。'))
  else:
   for v in regime['variables']:
    n=regime['late']['distinct_rows']; delta=v['median_shift_iqr']
    pairs.append((v['variable']+' · 训练中位数（前／后）',f"{v['early_median']:.8g} / {v['late_median']:.8g}"))
    pairs.append((v['variable']+' · 后半段在前半段 P10–P90 之外',f"低于 {v['late_below']} / {n}；高于 {v['late_above']} / {n}；中位偏移 "+('不可标准化' if delta is None else f'{delta:.8g} 个前段 IQR')))
 template=result.get('template_draws')
 if template:
  candidate=template['candidate']
  pairs.append(('真实抽中的训练模板','按实际有放回的抽样记录。这里的模式指扰动前模板，不是扰动后合成窗口的分类；不列出具体模板编号。'))
  pairs.append(('候选模板／覆盖的不同训练行',f"{candidate['windows']} / {candidate['distinct_rows']}"))
  pairs.append(('实际抽取 / 不同模板 / 重复抽取 / 单个最多',f"{template['selected_draws']} / {template['distinct_templates']} / {template['reuse_draws']} / {template['max_template_draws']}"))
  pairs.append(('实际来源的不同行 / 总行次',f"{template['drawn_distinct_rows']} / {template['drawn_point_visits']}"))
  pairs.append(('抽取模板的低／中／高模式频次',str(template['mode_draws'])))
 stress=result.get('block_stress')
 if stress:
  pairs.append(('留出时间块稳健性',f"固定切四段；只用各段内部不重叠窗口。排除跨段 {stress['excluded']['boundary']} 窗、重叠 {stress['excluded']['overlap']} 窗。不是置信区间。"))
  for i,b in enumerate(stress['blocks']):
   pairs.append((f"留出第 {i+1} 段 · 行界 / 留存窗",f"第 {b['start']}–{b['end']} 行 / {b['used']} 窗"))
  for channel in stress['variables']:
   for key,name in [('level','窗均值'),('step','平均相邻步幅')]:
    m=channel[key]; label=channel['variable']+' · '+name; bounds=m['range']
    show=lambda v:'未评估' if v is None else f'{v:.8g}'
    pairs.append((label+' · 合成基准 / 汇总差 / 逐段移除范围',show(m['synthetic'])+' / '+show(m['gap'])+' / '+(' 至 '.join(map(show,bounds)) if bounds else '留出支持不足')))
    pairs.append((label+' · 逐段移除后的差',' / '.join(map(show,m['dropped']))))
 exact=result.get('empirical_w1')
 if exact:
  n=len(exact['variables']); available=exact['normalized_contributors']; combined=exact['normalized_mean']
  mean_text='未计算' if combined is None else f'{combined:.8g}'
  pairs.append(('完整经验分布距离 W1','积分比较完整的经验累积分布，单位与变量一致；原固定 128 分位近似保留，供对照和旧档复跑。'))
  pairs.append(('精确标准化均值 / 纳入变量',f"{mean_text} / {available} / {n}；以各变量留出标准差为尺度，不合并不同原单位。"))
  pairs.append(('留出行次 / 不同数据行 / 合成行次',f"{exact['holdout_visits']} / {exact['distinct_holdout_rows']} / {exact['synthetic_visits']}"))
  for v in exact['variables']:
   name=v['variable']
   norm=(f"{v['normalized']:.8g}" if v['normalized'] is not None else
         '留出标准差为零' if v['normalization']=='constant-holdout' else '原单位距离低于可表示范围' if v['native_below_float'] else '标准化比例超出表示范围')
   native='低于可表示范围' if v['native_below_float'] else f"{v['native']:.8g}"
   pairs.append((name+' · 原单位 W1 / 精确标准化',native+' / '+norm))
   pairs.append((name+' · 低于／高于另一边实际范围',f"留出 {v['holdout_below']} / {v['holdout_above']}；合成 {v['synthetic_below']} / {v['synthetic_above']}。只统计比较中的越界，不意味着异常。"))
 probe=result.get('forecast_probe')
 if probe:
  pairs.append(('一步预测试验','固定逐变量线性预测；仅用各窗口内的相邻观测，对同一批去重留出记录评分。单位为各变量原单位。非生产验证。'))
  for v in probe['variables']:
   name=v['variable']; metrics=v['metrics']
   pairs.append((name+' · 可评分留出转移',v['holdout_pairs']))
   for key,label in [('persistence','沿用上个值'),('real','仅真实训练'),('synthetic','仅合成训练'),('balanced','真实/合成各占一半权重')]:
    m=metrics.get(key)
    pairs.append((name+' · '+label+' MAE / RMSE',f"{m['mae']:.8g} / {m['rmse']:.8g}" if m else '未评估'))
 return offline_report(rows=pairs,notes=ev['warnings'],engine_label=LABEL,source_sha256=source_sha256)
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
 meta=inputs[record['config']['dataset_id']][0]
 data={'synthetic.csv':sample_csv(result['columns'],rows),'report.json':enc(safe_record),'report.html':html_report(record,meta['source_sha256'])}
 manifest={'engine':LABEL,'experiment':record['id'],'config':record['config'],'source_sha256':meta['source_sha256'],'split':record['result']['split'],'method':record['result']['method'],'discovery':record['result']['discovery'],'raw_holdout_preview_included':False,'sha256':{k:stamp(v) for k,v in data.items()}}
 if 'source_csv_sha256' in meta:manifest['source_csv_sha256']=meta['source_csv_sha256']
 if 'source_schema' in meta:manifest['source_schema']=meta['source_schema']
 data['manifest.json']=enc(manifest)
 buf=io.BytesIO()
 with zipfile.ZipFile(buf,'w',compression=zipfile.ZIP_DEFLATED) as z:
  for k,v in data.items():z.writestr(k,v)
 return buf.getvalue()
def used_dataset_ids():
 return {record['config'].get('dataset_id') for record,_ in jobs.copy().values()}
def intake_preview(meta, *, original_columns=False):
 # The parser already validated the full bounded CSV. Report only source identity
 # and structural metadata: do not reserve an ID, store rows or expose values.
 def summary(item):
  keys=('name','rows','columns','time_order','source_sha256','source_csv_sha256','source_schema')
  if original_columns:keys+=('original_columns',)
  return {key:item[key] for key in keys if key in item}
 prior=[item for item in active.values() if item.get('source')=='upload']
 used=used_dataset_ids()
 matches=[]
 for item in prior:
  same_bytes=item.get('source_csv_sha256')==meta['source_csv_sha256']
  same_matrix=item.get('source_sha256')==meta['source_sha256']
  same_name=item.get('name')==meta['name']
  if same_bytes or same_matrix or same_name:
   matches.append(dict(summary(item),id=item['id'],has_experiments=item['id'] in used,
     match='bytes' if same_bytes else 'matrix' if same_matrix else 'name',
     schema_conflict=same_bytes and item.get('source_schema')!=meta.get('source_schema')))
 order={'bytes':0,'matrix':1,'name':2}
 matches.sort(key=lambda item:order[item['match']])
 return {'candidate':summary(meta),'matches':matches,'quota':dict(used=len(prior),limit=UPLOAD_RULES['max_datasets'])}
def retain_upload(meta,rows):
 previous=[item for item in active.values() if item.get('source')=='upload']
 existing=next((item for item in previous if item.get('source_csv_sha256')==meta['source_csv_sha256']),None)
 if existing:
  if existing.get('source_schema')!=meta.get('source_schema'):
   raise CsvSchemaConflict('相同原始字节已有不同的时间列解释。不会复用或覆盖原记录。')
  return dict(existing,duplicate=True)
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
def create_job(kind,cfg):
 if len(jobs)>=JOB_LIMIT:
  message='当前基础版会话已用满 60 个实验名额。' + ('可在实验记录中预览并移除不再使用的本机实验。' if ALLOW_UPLOAD else '此试玩不提供记录移除。')
  return 429,{'error':message,'quota':job_quota()}
 try:config,result,extra=(discovery if kind=='discover' else generation)(cfg)
 except (ValueError,TypeError,AttributeError) as e:return 400,{'error':str(e)[:140]}
 id='demo-'+uuid.uuid4().hex[:12]; record=dict(id=id,kind=kind,engine=LABEL,status='completed',created=datetime.now(timezone.utc).isoformat(),config=config,result=result)
 jobs[id]=(record,extra)
 return 202,record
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
  if p=='/capabilities':return self.response(200,{'engine':'basic','engine_label':LABEL,'discovery':DISCOVERY_RULES,'dataset_lag_alignment':{'max_radius':LAG_RADIUS},'generation_receipts': {'version':1,'process':generation_receipts.process} if ALLOW_UPLOAD else None,'dataset_upload':dict(UPLOAD_RULES,available=ALLOW_UPLOAD,intake_preview=ALLOW_UPLOAD,copy_preview=ALLOW_UPLOAD,time_column_ui=ALLOW_UPLOAD,schema_drift_ui=ALLOW_UPLOAD),'assistant':{'configured':False,'mode':'llm'}})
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
  if urlsplit(self.path).path==api+'/datasets/lag-alignment':return self.alignment()
  with mutate:self.post()
 def alignment(self):
  if self.headers.get_content_type()!='application/json':return self.response(415,{'error':'请通过工作台查看偏移。'})
  try:
   length=int(self.headers.get('Content-Length',0))
   if not 0<length<=4096:raise ValueError('无效请求。')
   cfg=json.loads(self.rfile.read(length))
   if not isinstance(cfg,dict) or not isinstance(cfg.get('dataset_id'),str):raise ValueError('请选择一个数据集。')
   with mutate:snapshot=inputs.get(cfg['dataset_id']) if cfg['dataset_id'] in active else None
   if not snapshot or (not ALLOW_UPLOAD and snapshot[0]['source']!='demo'):
    return self.response(404,{'error':'未找到该数据集，请刷新资产后再试。'})
   if not lag_worker.acquire(blocking=False):return self.response(429,{'error':'另一项偏移检查正在运行，请稍后重试。'})
   try:report=lag_alignment(*snapshot,cfg)
   finally:lag_worker.release()
   with mutate:still_present=inputs.get(cfg['dataset_id']) is snapshot
   return self.response(200,report) if still_present else self.response(409,{'error':'数据集已移除，未提供过期报告。'})
  except (ValueError,UnicodeError) as err:return self.response(400,{'error':str(err)[:140]})
 def post(self):
  p=urlsplit(self.path).path
  if p in (api+'/datasets/upload',api+'/datasets/intake-preview'):
   if not ALLOW_UPLOAD:return self.response(403,{'error':'云端试玩只接受内置示例。'})
   try:
    length=int(self.headers.get('Content-Length',0))
    if not 0<length<=UPLOAD_RULES['max_file_bytes']+16*1024:return self.response(413,{'error':'单个上传限 2 MB。'})
    meta,rows=parse_upload(self.headers.get('Content-Type',''),self.rfile.read(length))
    if p.endswith('/intake-preview'):return self.response(200,intake_preview(meta,original_columns=urlsplit(self.path).query=='schema=original'))
    retained=retain_upload(meta,rows)
    if retained is None:return self.response(413,{'error':'已达到 24 个上传文件上限。可先移除未用于实验的文件，再导入。'})
    return self.response(200,retained)
   except CsvSchemaConflict as e:return self.response(409,{'error':str(e),'code':'csv_schema_conflict'})
   except (ValueError,UnicodeError,csv.Error) as e:return self.response(400,{'error':str(e)[:140]})
  if p==api+'/assistant':return self.response(503,{'error':'基础版暂未启用 AI 助手。','code':'llm_not_configured'})
  try:
   length=int(self.headers.get('Content-Length',0))
   if not 0<length<=4096:raise ValueError('无效请求。')
   cfg=json.loads(self.rfile.read(length))
   if p in (api+'/generation-receipts/check',api+'/generation-receipts/run'):
    if not ALLOW_UPLOAD:return self.response(403,{'error':'仅本机基础版支持生成回执。'})
    if self.headers.get_content_type()!='application/json':return self.response(415,{'error':'请通过本机工作台核对回执。'})
    return self.response(*generation_receipts.handle(cfg,run=p.endswith('/run'),jobs=jobs,generate=lambda recipe:create_job('generate',recipe)))
   if p in (api+'/jobs/removal-preview',api+'/jobs/remove'):
    if not ALLOW_UPLOAD:return self.response(403,{'error':'实验管理仅在本机工作台可用。'})
    if self.headers.get_content_type()!='application/json':return self.response(415,{'error':'请使用本机工作台确认移除。'})
    if not isinstance(cfg,dict):raise ValueError('请一次只使用一个实验编号。')
    if p.endswith('/removal-preview'):return self.response(*removal_preview(cfg.get('job_id')))
    if cfg.get('confirm') is not True:return self.response(400,{'error':'请明确确认移除这条实验记录。'})
    return self.response(*remove_job(cfg.get('job_id'),cfg.get('token')))
   if p==api+'/datasets/csv-copy':
    if not ALLOW_UPLOAD:return self.response(403,{'error':'仅本机基础版可制作已导入数据的 CSV 副本。'})
    if self.headers.get_content_type()!='application/json':return self.response(415,{'error':'请从本机工作台审阅副本。'})
    key,digest,indices,labels,row_index=dataset_request(cfg)
    snapshot=inputs.get(key)
    if key not in active or not snapshot or snapshot[0]['source']!='upload':
     return self.response(404,{'error':'找不到这份本机导入，请重新选择。'})
    meta,rows=snapshot
    if not hmac.compare_digest(digest,meta['source_csv_sha256']):
     return self.response(409,{'error':'导入指纹已变更，请重新打开数据集。'})
    return self.response(200,build_csv_copy(meta,rows,indices,labels,row_index))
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
   return self.response(*create_job(p.split('/')[-1],cfg))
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
 if not 0<=args.port<=65535:parser.error('端口必须是 0–65535 的整数。')
 try: server=ThreadingHTTPServer((args.host,args.port),H)
 except OSError:
  parser.error(f'无法监听端口 {args.port}；请选择其他端口，本机基础版可用 --port 0。')
 with server:
  print(f'{LABEL}: http://127.0.0.1:{server.server_port}',flush=True)
  server.serve_forever()

if __name__=='__main__': main()
