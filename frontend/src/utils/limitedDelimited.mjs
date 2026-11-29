// A strict bounded tokenizer shared by browser-local table copy tools.
export function readDelimitedRecords(text,delimiter=','){
  if (![',',';','\t'].includes(delimiter))throw Error('不支持此分隔符。')
  const rows=[]
  let fields=[],field='',mode='start',line=1,first=1,active=false
  function flushField(){
    if(fields.length>=17)throw Error('CSV 第 '+first+' 行超过 17 列的上限。')
    fields.push(field);field='';mode='start'
  }
  function flushRow(){
    if(active || fields.length){
      if(rows.length>=20001)throw Error('此工具最多读取 20,000 条记录。')
      flushField();rows.push({cells:fields,line:first});fields=[];active=false
    }
    first=line
  }
  for(let i=0;i<text.length;i++){
    const ch=text[i]
    const end=ch==='\n'||ch==='\r'
    if(mode==='quoted'){
      if(ch==='"'){
        if(text[i+1]==='"'){field+='"';i++}
        else mode='closed'
      }else if(end){
        field+=ch
        if(ch==='\r'&&text[i+1]==='\n'){field+='\n';i++}
        line++
      }else field+=ch
    }else if (end){
      if(ch==='\r'&&text[i+1]==='\n')i++
      line++;flushRow()
    }else if(ch===delimiter){
      active=true;flushField()
    }else if(ch==='"'&&mode==='start'){
      active=true;mode='quoted'
    }else{
      if(mode==='closed'||ch==='"')throw Error('CSV 第 '+first+' 行引号格式不在修复范围。')
      active=true;field+=ch;mode='plain'
    }
  }
  if(mode==='quoted')throw Error('CSV 第 '+first+' 行引号未结束。')
  if(active || fields.length)flushRow()
  if(rows[0]?.line!==1)throw Error('第一行应为表头。')
  return rows
}
export const encodeCsvRecord=fields=>fields.map(cell=>/[\r\n",]/u.test(cell)?'"'+cell.replace(/"/gu,'""')+'"':cell).join(',')
