import Papa from 'papaparse'

export const measurementFiles='.csv,.tsv,.txt,.json,.fit,.fits,.fts'
const fitsName=/\.(?:fits?|fts)$/i
const column=(name,index)=>{
  const unit=/^(.*?)\s*\[([^\]]*)\]$/.exec(name)
  return {name:(unit?unit[1]:name)||'Spalte '+(index+1),unit:unit?.[2]||''}
}

async function fitsRow(file){
  if(file.size>64*1024*1024)throw new Error('FITS-Dateien dürfen höchstens 64 MiB groß sein.')
  const bytes=await file.arrayBuffer()
  const header=new Map(), decoder=new TextDecoder('ascii')
  let offset=0, end=false
  for(;offset+80<=Math.min(bytes.byteLength,288000);offset+=80){
    const card=decoder.decode(new Uint8Array(bytes,offset,80))
    const key=card.slice(0,8).trim()
    if(key==='END'){end=true;break}
    if(card[8]==='=')header.set(key,Number(card.slice(10).split('/')[0].trim().replace('D','E')))
  }
  const type=header.get('BITPIX'), width=header.get('NAXIS1'),height=header.get('NAXIS2')
  const readers={8:'getUint8',16:'getInt16',32:'getInt32','-32':'getFloat32','-64':'getFloat64'}
  const start=Math.ceil((offset+80)/2880)*2880, step=Math.abs(type)/8, count=width*height
  if(!end||!header.has('SIMPLE')||header.get('NAXIS')!==2||!readers[type]||!Number.isSafeInteger(count)||width<1||height<1||start+count*step>bytes.byteLength)
    throw new Error('Erwartet wird ein unkomprimiertes zweidimensionales FITS-Bild im primären HDU.')
  const view=new DataView(bytes), scale=header.get('BSCALE')??1, zero=header.get('BZERO')??0
  const pixels=new Float64Array(count)
  let valid=0, mean=0, variance=0
  for(let i=0;i<count;i++){
    const raw=view[readers[type]](start+i*step)
    const value=raw*scale+zero
    if(!Number.isFinite(value)||type>0&&raw===header.get('BLANK'))continue
    pixels[valid++]=value
    const delta=value-mean
    mean+=delta/valid
    variance+=delta*(value-mean)
  }
  if(!valid)throw new Error('Das FITS-Bild enthält keine gültigen Pixel.')
  const sorted=pixels.subarray(0,valid).sort()
  const middle=Math.floor(valid/2)
  const median=valid%2?sorted[middle]:sorted[middle-1]/2+sorted[middle]/2
  return [file.name,width,height,valid,sorted[0],median,mean,valid>1?Math.sqrt(variance/(valid-1)):'',sorted[valid-1]].map(String)
}

export async function readMeasurements(files){
  const first=files[0]
  if(!first)throw new Error('Wähle eine Messdatei aus.')
  const title=first.name.replace(/\.[^.]+$/,'')
  if(files.every(file=>fitsName.test(file.name))){
    if(files.length>100)throw new Error('Wähle höchstens 100 FITS-Dateien gleichzeitig.')
    const rows=[]
    for(const file of files)rows.push(await fitsRow(file))
    return {title,columns:['Datei','Breite [px]','Höhe [px]','Gültige Pixel','Minimum','Median','Mittelwert','Standardabweichung','Maximum'].map(column).map((field,index)=>index?field:{...field,kind:'text'}),rows}
  }
  if(files.length!==1||first.size>2_000_000)throw new Error('Wähle eine einzelne Tabellendatei mit höchstens 2 MB.')
  const text=(await first.text()).replace(/^\uFEFF/,'')
  let fields,rows
  if(/\.json$/i.test(first.name)){
    const entries=JSON.parse(text)
    if(!Array.isArray(entries)||!entries.length||entries.length>5000||entries.some(row=>!row||Array.isArray(row)||typeof row!=='object'))
      throw new Error('JSON muss eine Liste von Messobjekten enthalten.')
    fields=[...new Set(entries.flatMap(Object.keys))]
    rows=entries.map(row=>fields.map(key=>{
      const value=Object.hasOwn(row,key)?row[key]:null
      if(value!==null&&!['boolean','string','number'].includes(typeof value))throw new Error('JSON-Messwerte müssen einzelne Werte sein.')
      return value===null?'':String(value)
    }))
  }else{
    const result=Papa.parse(text,{delimiter:/\.tsv$/i.test(first.name)?'\t':'',skipEmptyLines:'greedy'})
    if(result.errors.some(error=>error.type==='Quotes'))throw new Error('Prüfe die Anführungszeichen in der Tabellendatei.')
    ;[fields,...rows]=result.data
  }
  if(!fields?.length||fields.length>48||rows.length>5000||rows.some(row=>row.length!==fields.length))
    throw new Error('Erwartet wird eine Tabelle mit Kopfzeile und höchstens 48 Spalten und 5000 Zeilen.')
  return {title,columns:measurementColumns(fields,rows),rows}
}

export function measurementColumns(fields,rows){
  return fields.map(column).map((field,i)=>rows.some(row=>row[i].trim()&&!/^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[-+]?\d+)?$/i.test(row[i].trim()))?{...field,kind:'text'}:field)
}
