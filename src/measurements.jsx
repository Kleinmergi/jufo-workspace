import React,{useEffect,useRef,useState} from 'react'
import Chart from 'chart.js/auto'
import Papa from 'papaparse'
import { ChartNoAxesCombined, Download, Plus, Trash2, Upload } from 'lucide-react'
import { Empty, Field, Heading, IconButton, Modal, NewButton, Panel, download, number, useAsync } from './shared'

import { numeric } from '../server/measurement-schema.mjs'
import { DeleteMeasurement, MeasurementField, SchemaEditor, prepareColumns } from './measurement-fields'
import { calculus, summarize, histogram } from './measurement-analysis.mjs'
import { measurementColumns, measurementFiles, readMeasurements } from './measurement-import.mjs'
import MeasurementParser from './measurement-parser'
import MeasurementProtocol, { defaultProtocol } from './measurement-protocol'
import { RecordHistory } from './record-history'

const label=col=>col?col.name+(col.unit?' ['+col.unit+']':''):''
function fit(points,degree){
  if(points.length<=degree)return null
  const low=Math.min(...points.map(p=>p.x)), high=Math.max(...points.map(p=>p.x))
  if(high===low)return null
  const center=(low+high)/2, scale=(high-low)/2
  const samples=points.map(p=>({x:(p.x-center)/scale,y:p.y}))
  const size=degree+1
  const matrix=Array.from({length:size},(_,i)=>Array.from({length:size+1},(_,j)=>samples.reduce((sum,p)=>sum+(j===size?p.y:Math.pow(p.x,j))*Math.pow(p.x,i),0)))
  for(let i=0;i<size;i++){
    if(Math.abs(matrix[i][i])<1e-10)return null
    const divisor=matrix[i][i]
    matrix[i]=matrix[i].map(v=>v/divisor)
    for(let j=0;j<size;j++) if(j!==i){const factor=matrix[j][i];matrix[j]=matrix[j].map((v,k)=>v-factor*matrix[i][k])}
  }
  const coeff=matrix.map(r=>r[size])
  const predict=x=>coeff.reduce((sum,c,i)=>sum+c*Math.pow((x-center)/scale,i),0)
  const mean=points.reduce((sum,p)=>sum+p.y,0)/points.length
  const total=points.reduce((sum,p)=>sum+(p.y-mean)**2,0)
  const residual=points.reduce((sum,p)=>sum+(p.y-predict(p.x))**2,0)
  return {fit:Array.from({length:degree===1?2:45},(_,i)=>{const x=low+(high-low)*i/(degree===1?1:44);return {x,y:predict(x)}}),r2:total?1-residual/total:null,coeff,center,scale,predict}
}
const transforms={
  exponential:{name:'Exponentiell · log(Y)',x:x=>x,y:Math.log,inverse:Math.exp},
  logarithmic:{name:'Logarithmisch · log(X)',x:Math.log,y:y=>y,inverse:y=>y},
  power:{name:'Potenz · log(X), log(Y)',x:Math.log,y:Math.log,inverse:Math.exp}
}
function fitModel(points,model){
  const transform=transforms[model]
  if(!transform)return fit(points,Number(model))
  const transformed=points.map(({x,y})=>({x:transform.x(x),y:transform.y(y)}))
  if(transformed.some(({x,y})=>!Number.isFinite(x)||!Number.isFinite(y)))return null
  const linear=fit(transformed,1)
  if(!linear)return null
  const predict=x=>transform.inverse(linear.predict(transform.x(x)))
  const low=Math.min(...points.map(p=>p.x)),high=Math.max(...points.map(p=>p.x))
  const fitPoints=Array.from({length:61},(_,i)=>{const x=low+(high-low)*i/60;return {x,y:predict(x)}})
  if(fitPoints.some(p=>!Number.isFinite(p.y)))return null
  const mean=points.reduce((sum,p)=>sum+p.y,0)/points.length
  const total=points.reduce((sum,p)=>sum+(p.y-mean)**2,0)
  const square=points.reduce((sum,p)=>sum+(p.y-predict(p.x))**2,0)
  return {...linear,fit:fitPoints,predict,r2:total?1-square/total:null,transformed:transform.name}
}
const bars={
  id:'jufoErrorBars',
  afterDatasetsDraw(chart){
    const {ctx,scales}=chart
    const dataset=chart.data.datasets[0]
    if(!dataset?.data?.length)return
    ctx.save();ctx.strokeStyle=getComputedStyle(chart.canvas).getPropertyValue('--link').trim()||'#bbf7d0';ctx.lineWidth=1.2
    const area=chart.chartArea
    ctx.beginPath();ctx.rect(area.left,area.top,area.right-area.left,area.bottom-area.top);ctx.clip()
    dataset.data.forEach((p,i)=>{
      if(p.error==null)return
      const x=chart.getDatasetMeta(0).data[i]?.x
      const top=scales.y.getPixelForValue(p.y+p.error),bottom=scales.y.getPixelForValue(p.y-p.error)
      if(!Number.isFinite(x))return
      ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.moveTo(x-4,top);ctx.lineTo(x+4,top);ctx.moveTo(x-4,bottom);ctx.lineTo(x+4,bottom);ctx.stroke()
    })
    ctx.restore()
  }
}
const boxes={
  id:'jufoBoxes',
  afterDatasetsDraw(chart,unused,{groups}){
    if(!groups?.length)return
    const {ctx,scales}=chart
    ctx.save()
    ctx.strokeStyle='#0caa76'
    ctx.fillStyle='#12b98145'
    ctx.lineWidth=2
    groups.forEach(({summary},index)=>{
      const x=scales.x.getPixelForValue(index+1)
      const y=value=>scales.y.getPixelForValue(value)
      const left=x-18,right=x+18
      ctx.fillRect(left,y(summary.q3),right-left,y(summary.q1)-y(summary.q3))
      ctx.strokeRect(left,y(summary.q3),right-left,y(summary.q1)-y(summary.q3))
      ctx.beginPath()
      for(const [x1,y1,x2,y2] of [[left,y(summary.median),right,y(summary.median)],[x,y(summary.low),x,y(summary.q1)],[x,y(summary.q3),x,y(summary.high)],[x-9,y(summary.low),x+9,y(summary.low)],[x-9,y(summary.high),x+9,y(summary.high)]]){
        ctx.moveTo(x1,y1);ctx.lineTo(x2,y2)
      }
      ctx.stroke()
      summary.outliers.forEach(value=>{ctx.beginPath();ctx.arc(x,y(value),4,0,2*Math.PI);ctx.stroke()})
    })
    ctx.restore()
  }
}

function Plot({data,compare,options,chartRef}){
  const canvas=useRef()
  const columns=data.columns
  const yColumn=columns[options.y]
  const xLabel=options.xLabel||(options.x==='index'?'Messungsnummer':label(columns[options.x]))
  const pointsFor=(table,x,y,error)=>table?.rows?.flatMap((row,index)=>{
    const a=x==='index'?index+1:numeric(row[x]), b=numeric(row[y])
    const deviation=error===''?numeric(table.columns[y]?.uncertainty):numeric(row[error])
    return a===null||b===null?[]:[{x:a,y:b,error:deviation===null?null:Math.abs(deviation)}]
  })||[]
  const rawPoints=pointsFor(data,options.x,options.y,options.error)
  const lower=numeric(options.lower),upper=numeric(options.upper)
  const inRange=point=>(lower===null||point.x>=lower)&&(upper===null||point.x<=upper)
  const points=rawPoints.filter(inRange)
  const computed=['Ableitung','Integral','Fläche'].includes(options.type)
  const calculation=computed?calculus(rawPoints,lower,upper):null
  const unit=yColumn?.unit||''
  const xUnit=columns[options.x]?.unit||''
  const derivedUnit=options.type==='Ableitung'?[unit||'1',xUnit].filter(Boolean).join('/'):[unit,xUnit].filter(Boolean).join(' · ')
  const derivedLabel=options.type+(derivedUnit?' ['+derivedUnit+']':'')
  const comparison=pointsFor(compare,options.cx,options.cy,'').filter(inRange)
  const distribution=options.type==='Boxplot'||options.type==='Histogramm'
  const residual=options.type==='Residuen'
  const model=options.regression==='0'?(residual?'1':null):options.regression
  const regression=!distribution&&!computed&&model?fitModel(points,model):null
  const rmse=regression?Math.sqrt(points.reduce((sum,p)=>sum+(p.y-regression.predict(p.x))**2,0)/points.length):null
  const derived=options.type==='Ableitung'?calculation?.derivative:
    options.type==='Integral'?calculation?.integral:calculation?.curve
  const samples=data.rows.map(row=>numeric(row[options.y])).filter(value=>value!==null)
  const summary=summarize(distribution?samples:points.map(point=>point.y))
  const grouped=new Map()
  if(options.type==='Boxplot'&&options.group!==''){
    for(const row of data.rows){
      const value=numeric(row[options.y]), group=row[options.group]||'Ohne Angabe'
      if(value!==null){
        if(!grouped.has(group))grouped.set(group,[])
        grouped.get(group).push(value)
      }
    }
  }
  const groups=grouped.size?[...grouped].slice(0,20).map(([name,values])=>({name,summary:summarize(values)})):summary?[{name:data.title,summary}]:[]
  const chartTitle=distribution?options.type+': '+label(yColumn):'Diagramm: '+label(yColumn)+' gegen '+xLabel
  useEffect(()=>{
    if(!canvas.current)return
    const isBox=options.type==='Boxplot', isHistogram=options.type==='Histogramm'
    const type=options.type==='Balken'||isHistogram?'bar':options.type==='Linie'||computed?'line':'scatter'
    const palette=getComputedStyle(canvas.current)
    const ink=palette.getPropertyValue('--text').trim()
    const muted=palette.getPropertyValue('--muted').trim()
    const frame=palette.getPropertyValue('--frame').trim()
    const mainData=computed?(derived||[]):isBox?groups.flatMap(({summary},i)=>[{x:i+1,y:summary.min},{x:i+1,y:summary.max}]):isHistogram?histogram(samples,summary):residual&&regression?points.map(point=>({x:point.x,y:point.y-regression.predict(point.x)})):residual?[]:points
    const series=[{label:data.title,data:mainData,backgroundColor:'#22c55e99',borderColor:'#22c55e',showLine:type==='line',fill:options.type==='Fläche'?'origin':false,pointRadius:isBox?0:4},
      ...(!distribution&&!residual&&!computed&&compare?[{label:compare.title,data:comparison,backgroundColor:'#38bdf899',borderColor:'#38bdf8',showLine:type==='line'}]:[]),
      ...(!residual&&regression?[{type:'line',label:'Regression',data:regression.fit,borderColor:'#f59e0b',borderDash:[5,4],pointRadius:0,showLine:true}]:[])]
    const chart=new Chart(canvas.current,{type,data:{datasets:series},plugins:[bars,boxes],options:{animation:false,responsive:true,maintainAspectRatio:false,parsing:true,color:ink,
      plugins:{jufoBoxes:{groups:isBox?groups:[]},legend:{display:!isBox&&!isHistogram},tooltip:{enabled:!isBox,callbacks:isHistogram?{title:items=>{
        const item=items[0]?.raw
        if(!item)return ''
        return item.from===undefined?number.format(item.x):number.format(item.from)+' – '+number.format(item.to)
      }}:undefined}},
      scales:{
        x:{type:'linear',title:{display:!isBox,text:isHistogram?label(yColumn):xLabel,color:muted},ticks:{color:muted,...(isBox?{stepSize:1,callback:i=>groups[i-1]?.name||''}:{})},grid:{color:frame},...(isBox?{min:0,max:groups.length+1}:{})},
        y:{title:{display:true,text:isHistogram?'Häufigkeit':residual?'Residuen':computed?derivedLabel:options.yLabel||label(yColumn),color:muted},ticks:{color:muted,...(isHistogram?{precision:0}:{})},grid:{color:frame},...(!distribution&&!residual&&!computed&&points.some(p=>p.error!=null)?{suggestedMin:Math.min(...points.map(p=>p.y-(p.error||0))),suggestedMax:Math.max(...points.map(p=>p.y+(p.error||0)))}:{})}
      }
    }})
    chartRef.current=chart
    return ()=>{chartRef.current=null;chart.destroy()}
  })
  const format=value=>value===null?'–':number.format(value)
  const reference=numeric(options.reference)
  const difference=summary&&reference!==null?Math.abs(summary.mean-reference):null
  return <>
    <div className="plot"><canvas ref={canvas} role="img" aria-label={chartTitle}/></div>
    {calculation?.error&&<p className="muted">{calculation.error}</p>}
    {computed&&<p className="muted small">{options.type==='Ableitung'?'Sekantensteigungen zwischen benachbarten Punkten, aufgetragen in der Mitte des jeweiligen X-Abschnitts.':'Trapezregel über die linear verbundenen Messpunkte ohne Extrapolation.'}</p>}
    {calculation&&!calculation.error&&<div className="measure-stats">
      <span>X-Bereich <b>{number.format(calculation.min)} bis {number.format(calculation.max)}</b></span>
      <span>Vorzeichenbehaftetes Integral <b>{number.format(calculation.signed)}</b> {[unit,xUnit].filter(Boolean).join(' · ')}</span>
      <span>Fläche zwischen Kurve und Nulllinie <b>{number.format(calculation.area)}</b></span>
    </div>}
    {!distribution&&<details><summary>Analysedaten</summary>
      <button type="button" className="btn" onClick={()=>{
        const values=computed?(derived||[]):points
        const rows=values.map(p=>regression?[p.x,p.y,regression.predict(p.x),p.y-regression.predict(p.x)]:[p.x,p.y])
        const fields=[xLabel,computed?derivedLabel:label(yColumn),...(regression?['Fit','Residuum']:[])]
        download('JuFo-Analyse.csv',Papa.unparse({fields,data:rows},{delimiter:';',escapeFormulae:true}),'text/csv;charset=utf-8')
      }}><Download size={15}/> Analyse als CSV</button>
    </details>}
    {!summary&&<p className="muted">Für diese Ansicht fehlen gültige Zahlenwerte.</p>}
    {model&&!regression&&!distribution&&!computed&&<p className="muted">Der Fit braucht genügend unterschiedliche X-Werte und gültige Werte für das Modell. Logarithmen benötigen positive Eingaben.</p>}
    {summary&&<div className="measure-stats">
      <span>{summary.count} {summary.count===1?'Wert':'Werte'}</span><span>Mittelwert <b>{format(summary.mean)}</b></span>
      <span>Median <b>{format(summary.median)}</b></span>
      <span>Stichproben-Standardabweichung <b>{format(summary.sd)}</b></span>
      <span>Standardfehler des Mittelwerts <b>{format(summary.sem)}</b></span>
      <span>Min–Max <b>{format(summary.min)} bis {format(summary.max)}</b></span>
      {difference!==null&&<span>Absolute Abweichung zum Referenzwert <b>{format(difference)} {yColumn?.unit}</b></span>}
      {difference!==null&&reference!==0&&<span>Relative Abweichung <b>{format(difference/Math.abs(reference)*100)} %</b></span>}
      {regression&&<><span>R² <b>{format(regression.r2)}</b></span><span>RMSE <b>{format(rmse)}</b> {unit}</span></>}
    </div>}
    {options.type==='Boxplot'&&summary&&<div className="measure-stats">{groups.map(({name,summary:stats})=><span key={name}>{name} · Q1 <b>{format(stats.q1)}</b> · Median <b>{format(stats.median)}</b> · Q3 <b>{format(stats.q3)}</b> · {stats.outliers.length} mögliche Ausreißer</span>)}{grouped.size>20&&<span>Die ersten 20 Gruppen werden dargestellt.</span>}</div>}
    {!distribution&&!residual&&yColumn?.uncertainty&&options.error===''&&!computed&&<p className="muted small">Fehlerbalken zeigen die hinterlegte Standardunsicherheit ± {yColumn.uncertainty} {yColumn.unit}.</p>}
    {regression?.transformed&&<p className="muted small">{regression.transformed}. Der Fit erfolgt im transformierten Raum, R² und RMSE beziehen sich auf die Originalwerte.</p>}
    {regression&&!regression.transformed&&<p className="muted small">Fit mit z = (x − {format(regression.center)}) / {format(regression.scale)}: ŷ = {regression.coeff.map((c,i)=>format(c)+(i?' · z'+(i===2?'²':i===3?'³':''):'')).join(' + ')}</p>}
  </>
}
export function DatasetEditor({model,view,save,remove,close,refresh,user}){
  const record=model.record
  const [d,set]=useState(()=>structuredClone(record?.data||{title:'',columns:[{name:'x',unit:''},{name:'y',unit:''}],rows:[['','']],links:[],...model.defaults}))
  const [mode,setMode]=useState(model.defaults?.mode||'Tabelle'),[confirm,setConfirm]=useState(false)
  const [o,setOptions]=useState(()=>{
    const numericColumns=d.columns.flatMap((column,index)=>!column.kind||column.kind==='number'?[String(index)]:[])
    return {type:'Punkte',x:numericColumns.length>1?numericColumns[0]:'index',y:numericColumns[1]||numericColumns[0]||'0',error:'',regression:'0',reference:'',compare:'',group:'',cx:'0',cy:'1',xLabel:'',yLabel:'',lower:'',upper:''}
  })
  const action=useAsync(),input=useRef(),chart=useRef()
  const archived=view.project.data.archived
  const compare=view.records.find(r=>r.id===o.compare)?.data
  const opts=(cols)=>cols?.map((c,i)=>[String(i),label(c)])||[]
  const change=(k,v)=>set(old=>({...old,[k]:v}))
  const chartField=(k,l,options)=><Field key={k} label={l} value={o[k]} onChange={v=>setOptions(old=>({...old,[k]:v}))} options={options}/>
  function addColumn(){set(old=>({...old,columns:[...old.columns,{name:'Spalte '+(old.columns.length+1),unit:''}],rows:old.rows.map(r=>[...r,''])}))}
  const mapAxes=(blocks,map)=>blocks?.map(block=>block.type==='diagram'?{...block,x:map(block.x,'index'),y:map(block.y,'')}:block)
  function dropColumn(i){
    const shift=(axis,fallback)=>axis===''||axis==='index'?axis:Number(axis)===i?fallback:String(Number(axis)>i?Number(axis)-1:Number(axis))
    set(old=>({...old,columns:old.columns.filter((_,j)=>i!==j),rows:old.rows.map(r=>r.filter((_,j)=>i!==j)),protocol:mapAxes(old.protocol,shift)}))
  }
  function moveColumn(from,to){
    const swap=items=>items.map((item,index)=>index===from?items[to]:index===to?items[from]:item)
    const index=value=>Number(value)===from&&value!==''?String(to):Number(value)===to&&value!==''?String(from):value
    set(old=>({...old,columns:swap(old.columns),rows:old.rows.map(swap),protocol:mapAxes(old.protocol,index)}))
    setOptions(old=>({...old,x:index(old.x),y:index(old.y),error:index(old.error),group:index(old.group)}))
  }
  function removeField(index){
    if(d.rows.some(row=>row[index])&&!window.confirm('Dieses Feld enthält Messwerte. Feld und zugehörige Werte aus dem Entwurf entfernen?'))return
    dropColumn(index)
  }
  function exportCSV(){download('JuFo-Messdaten.csv',Papa.unparse({fields:d.columns.map(label),data:d.rows},{delimiter:';',escapeFormulae:true}),'text/csv;charset=utf-8')}
  function importFiles(files){
    if(!files.length)return
    action.run(async()=>{
      const imported=await readMeasurements(files)
      if(d.rows.some(r=>r.some(Boolean))&&!window.confirm('Vorhandene Messwerte durch den Import ersetzen?'))return
      set({...d,...imported,title:d.title||imported.title,protocol:mapAxes(d.protocol,(_,fallback)=>fallback)})
      const indices=imported.columns.flatMap((column,index)=>column.kind==='text'?[]:[String(index)])
      setOptions(old=>({...old,x:indices.length>1?indices[0]:'index',y:indices[1]||indices[0]||'0'}))
    })
    input.current.value=''
  }
  function saveImage(){if(!chart.current)return;const href=chart.current.toBase64Image();const a=document.createElement('a');a.href=href;a.download='JuFo-Diagramm.png';a.click()}
  const table=<>
        <div className="data-scroll"><table className="data-grid"><thead><tr><th scope="col">#</th>{d.columns.map((c,i)=><th key={i} scope="col"><div className="row"><input aria-label={'Name Spalte '+(i+1)} placeholder="Spaltenname" value={c.name} onChange={e=>change('columns',d.columns.map((x,j)=>j===i?{...x,name:e.target.value}:x))} disabled={archived} required/><input aria-label={'Einheit Spalte '+(i+1)} placeholder="Einheit" value={c.unit} onChange={e=>change('columns',d.columns.map((x,j)=>j===i?{...x,unit:e.target.value}:x))} disabled={archived}/>{!archived&&d.columns.length>1&&<IconButton icon={Trash2} label={'Spalte '+(i+1)+' löschen'} onClick={()=>dropColumn(i)}/>}</div></th>)}{!archived&&<th/>}</tr></thead><tbody>{d.rows.map((row,i)=><tr key={i}><th scope="row">{i+1}</th>{d.columns.map((c,j)=><td key={j}><MeasurementField column={prepareColumns([c])[0]} label={c.name+', Zeile '+(i+1)} value={row[j]??''} disabled={archived} onChange={value=>set(old=>({...old,rows:old.rows.map((r,k)=>i===k?r.map((cell,l)=>j===l?value:cell):r)}))}/></td>)}{!archived&&<td><IconButton icon={Trash2} label={'Zeile '+(i+1)+' löschen'} onClick={()=>change('rows',d.rows.filter((_,j)=>j!==i))}/></td>}</tr>)}</tbody></table></div>
        {!archived&&<div className="actions"><button type="button" className="btn" disabled={d.rows.length>=5000} onClick={()=>change('rows',[...d.rows,d.columns.map(()=>'')])}><Plus size={16}/> Zeile</button>{d.rows.length>0&&d.columns.some(column=>column.repeat)&&<button type="button" className="btn" disabled={d.rows.length>=5000} onClick={()=>change('rows',[...d.rows,d.columns.map((column,i)=>column.repeat?d.rows.at(-1)[i]||'':'')])}>Messung wiederholen</button>}<button type="button" className="btn" disabled={d.columns.length>=48} onClick={addColumn}><Plus size={16}/> Spalte</button></div>}
  </>
  return <Modal module="dataset" title={record?'Messreihe bearbeiten':'Messreihe anlegen'} close={close} wide>
    <form className="form" onSubmit={e=>{e.preventDefault();action.run(async()=>{await save('dataset',{...d,columns:prepareColumns(d.columns),...((mode==='Protokoll'||model.defaults?.mode==='Protokoll')?{protocol:d.protocol??defaultProtocol}:{})},record);close()})}}>
      <Field label="Titel" value={d.title} onChange={v=>change('title',v)} required disabled={archived}/>
      <div className="toolbar"><div className="tabs">{['Tabelle','Messaufbau','Protokoll','Diagramm'].map(t=><button type="button" key={t} onClick={()=>setMode(t)} className={mode===t?'selected':''}>{t}</button>)}</div><div className="actions">{mode==='Tabelle'?<><button className="btn" type="button" onClick={exportCSV}><Download size={16}/> CSV</button>{!archived&&<><button className="btn" type="button" onClick={()=>input.current.click()}><Upload size={16}/> Dateien importieren</button><input ref={input} type="file" accept={measurementFiles} multiple hidden onChange={e=>importFiles([...e.target.files])}/></>}</>:mode==='Diagramm'&&<button className="btn" type="button" onClick={saveImage}><Download size={16}/> PNG</button>}</div></div>
      {mode==='Tabelle'?table:mode==='Protokoll'?<MeasurementProtocol data={d} change={change} disabled={archived}
        editSchema={()=>setMode('Messaufbau')} renderTable={()=>table}
        exportTemplate={()=>download('Messprotokoll-Vorlage.csv',Papa.unparse({fields:d.columns.map(label),data:[]},{delimiter:';',escapeFormulae:true}),'text/csv;charset=utf-8')}/>
      :mode==='Messaufbau'?<>
        <SchemaEditor columns={d.columns} change={columns=>change('columns',columns)} disabled={archived} move={moveColumn} remove={removeField}/>
        {!archived&&<button type="button" className="btn" disabled={d.columns.length>=48} onClick={addColumn}><Plus size={16}/> Feld hinzufügen</button>}
      </>:<>
        <div className="form-grid">
          {chartField('type','Diagrammtyp',['Punkte','Linie','Balken','Boxplot','Histogramm','Residuen','Fläche','Integral','Ableitung'])}
          {chartField('y','Y-Spalte',opts(d.columns))}
          {o.type==='Boxplot'&&chartField('group','Gruppieren nach',[['','Keine'],...opts(d.columns)])}
          {o.type!=='Boxplot'&&o.type!=='Histogramm'&&<>
            {chartField('x','X-Spalte',[['index','Messungsnummer'],...opts(d.columns)])}
            {chartField('lower','X von (optional)')}{chartField('upper','X bis (optional)')}
            {!['Fläche','Integral','Ableitung'].includes(o.type)&&chartField('regression','Regression',[['0',o.type==='Residuen'?'Linear (Standard)':'Keine'],['1','Linear'],['2','Quadratisch'],['3','Kubisch'],['exponential','Exponentiell'],['logarithmic','Logarithmisch'],['power','Potenz']])}
            {chartField('xLabel','X-Achsentitel')}{chartField('yLabel','Y-Achsentitel')}
            {!['Residuen','Fläche','Integral','Ableitung'].includes(o.type)&&<>
              {chartField('error','Y-Fehlerbalken',[['','Hinterlegte Spaltenunsicherheit'],...opts(d.columns)])}
              {chartField('compare','Vergleichsreihe',[['','Keine'],...view.records.filter(r=>r.type==='dataset'&&r.id!==record?.id).map(r=>[r.id,r.data.title])])}
              {compare&&chartField('cx','Vergleich X',opts(compare.columns))}{compare&&chartField('cy','Vergleich Y',opts(compare.columns))}
            </>}
          </>}
        </div>
        <details>
          <summary>Abweichung vom Referenzwert</summary>
          <Field label="Referenzwert der Y-Spalte" value={o.reference} onChange={reference=>setOptions(old=>({...old,reference}))} inputMode="decimal"/>
        </details>
        <Plot data={d} compare={compare} options={o} chartRef={chart}/>
      </>}
      <Field label="Experiment verknüpfen" value={d.links?.find(id=>view.records.some(record=>record.id===id&&record.type==='experiment'))||''} onChange={v=>change('links',[...(d.links||[]).filter(id=>!view.records.some(record=>record.id===id&&record.type==='experiment')),...(v?[v]:[])])} options={[[ '', '—'],...view.records.filter(r=>r.type==='experiment').map(r=>[r.id,r.data.title])]} disabled={archived}/>
      {action.error&&<div className="error" role="alert">{action.error}</div>}
      {!archived&&<div className="form-footer">{record&&<button type="button" className="btn danger" onClick={()=>setConfirm(!confirm)}><Trash2 size={16}/> Löschen</button>}<button className="btn primary" disabled={action.busy}>{action.busy?'Speichert …':'Speichern'}</button></div>}
      {confirm&&<div className="message">Messreihe dauerhaft löschen? <button className="btn danger" type="button" disabled={action.busy} onClick={()=>action.run(async()=>{await remove(record);close()})}>Löschen bestätigen</button></div>}
    </form>
    {record&&<RecordHistory project={view.project} record={record} onRestore={user.role!=='student'?async()=>{await refresh();close()}:null}/>}
  </Modal>
}
export function Measurements({view,edit,upload,remove,notify}){
  const rows=view.records.filter(r=>r.type==='dataset')
  const files=view.records.filter(r=>r.type==='file'&&r.data.measurement)
  const [parser,setParser]=useState(null), [conversion,setConversion]=useState('')
  const url=file=>'/api/projects/'+view.project.id+'/files/'+file.id
  function openData(file,data){
    edit('dataset',null,{...data,links:[file.id]})
  }
  async function convert(file){
    setConversion('')
    try{
      const response=await fetch(url(file))
      if(!response.ok)throw new Error('Die Datei konnte nicht geladen werden.')
      const data=await readMeasurements([new File([await response.blob()],file.data.title)])
      openData(file,data)
    }catch(cause){setConversion(file.data.title+' wurde gespeichert. '+cause.message+' Mit einem eigenen Parser kannst du das Format aufbereiten.')}
  }
  const input=useRef(), action=useAsync()
  const archived=view.project.data.archived
  return <><Heading title="Messdaten" subtitle="Messreihen erfassen, auswerten und vergleichen." />
    <Panel title="Dateiimport und Messprotokoll" icon={Upload}><div className="actions">
    <button className="btn" type="button" disabled={archived} onClick={()=>edit('dataset',null,{mode:'Protokoll'})}>Messprotokoll</button>
    <button className="btn" type="button" disabled={archived||action.busy} onClick={()=>input.current.click()}><Upload size={16}/> Dateien importieren</button>
    <input ref={input} type="file" aria-label="Messdateien auswählen" multiple hidden onChange={event=>{
      const files=[...event.target.files]
      event.target.value=''
      if(files.length)action.run(async()=>{for(const file of files)await upload(file,'',{measurement:true})})
    }}/>
    <NewButton disabled={archived} onClick={()=>edit('dataset')}>Messreihe</NewButton>
    </div></Panel>
    {action.error&&<p className="error" role="alert">{action.error}</p>}
    {!!files.length&&<Panel title="Importierte Rohdateien" icon={Upload}>
      {conversion&&<p role="status">{conversion}</p>}
      {files.map(file=><div className="file-row" key={file.id}>
        <strong>{file.data.title}</strong>
        <div className="actions">
          <a className="btn" href={url(file)}>Herunterladen</a>
          {!archived&&<><button type="button" className="btn" onClick={()=>convert(file)}>Als Messreihe lesen</button>
          <button type="button" className="btn" onClick={()=>setParser(file)}>Eigener Parser</button>
          <DeleteMeasurement record={file} remove={remove} notify={notify}/></>}
        </div>
      </div>)}
    </Panel>}
    {parser&&<MeasurementParser file={parser} url={url(parser)} close={()=>setParser(null)} apply={result=>{
      openData(parser,{title:parser.data.title,columns:measurementColumns(result.columns,result.rows),rows:result.rows})
      setParser(null)
    }}/>}
    {rows.length?<div className="collection-grid">{rows.map(r=><Panel key={r.id} title={r.data.title} icon={ChartNoAxesCombined}><p className="muted">{r.data.rows.length} Zeilen · {r.data.columns.map(label).join(' · ')}</p><div className="actions"><button className="btn" onClick={()=>edit('dataset',r)}>Messreihe öffnen</button><button className="btn" onClick={()=>edit('dataset',r,{mode:'Diagramm'})}>Auswerten</button>{r.data.protocol&&<button className="btn" onClick={()=>edit('dataset',r,{mode:'Protokoll'})}>Protokoll öffnen</button>}{!archived&&<DeleteMeasurement record={r} remove={remove} notify={notify}/>}</div></Panel>)}</div>:<Empty icon={ChartNoAxesCombined}>Lege eine Messreihe an oder lade eine Rohdatei hoch.</Empty>}
  </>
}
