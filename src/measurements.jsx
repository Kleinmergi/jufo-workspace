import React,{useEffect,useRef,useState} from 'react'
import Chart from 'chart.js/auto'
import Papa from 'papaparse'
import { ChartNoAxesCombined, Download, Plus, Trash2, Upload } from 'lucide-react'
import { Empty, Field, Heading, IconButton, Modal, NewButton, Panel, download, number, useAsync } from './shared'

const numeric=value=>{
  const text=String(value??'').trim().replace(',','.')
  return text&&Number.isFinite(Number(text))?Number(text):null
}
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
  return {fit:Array.from({length:degree===1?2:45},(_,i)=>{const x=low+(high-low)*i/(degree===1?1:44);return {x,y:predict(x)}}),r2:total?1-residual/total:null,coeff,center,scale}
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
function Plot({data,compare,options,chartRef}){
  const canvas=useRef()
  const columns=data.columns
  const pointsFor=(table,x,y,error)=>table?.rows?.flatMap(row=>{
    const a=numeric(row[x]), b=numeric(row[y]), e=numeric(row[error])
    if(a===null||b===null)return []
    return [{x:a,y:b,error:e===null?null:Math.abs(e)}]
  })||[]
  const points=pointsFor(data,options.x,options.y,options.error)
  const comparison=pointsFor(compare,options.cx,options.cy,-1)
  const regression=options.regression!=='0'?fit(points,Number(options.regression)):null
  const avg=points.length?points.reduce((sum,p)=>sum+p.y,0)/points.length:null
  const deviation=points.length>1?Math.sqrt(points.reduce((sum,p)=>sum+(p.y-avg)**2,0)/(points.length-1)):null
  useEffect(()=>{
    if(!canvas.current)return
    const type=options.type==='Balken'?'bar':options.type==='Linie'?'line':'scatter'
    const series=[{label:data.title,data:points,backgroundColor:'#22c55e99',borderColor:'#22c55e',showLine:type==='line',pointRadius:4},...(compare?[{label:compare.title,data:comparison,backgroundColor:'#38bdf899',borderColor:'#38bdf8',showLine:type==='line'}]:[]),...(regression?[{type:'line',label:'Regression',data:regression.fit,borderColor:'#f59e0b',borderDash:[5,4],pointRadius:0,showLine:true}]:[])]
    const palette=getComputedStyle(canvas.current)
    const ink=palette.getPropertyValue('--text').trim()
    const muted=palette.getPropertyValue('--muted').trim()
    const frame=palette.getPropertyValue('--frame').trim()
    const chart=new Chart(canvas.current,{type,data:{datasets:series},plugins:[bars],options:{animation:false,responsive:true,maintainAspectRatio:false,parsing:true,color:ink,scales:{
      x:{type:'linear',title:{display:true,text:options.xLabel||label(columns[options.x]),color:muted},ticks:{color:muted},grid:{color:frame}},
      y:{title:{display:true,text:options.yLabel||label(columns[options.y]),color:muted},ticks:{color:muted},grid:{color:frame},...(points.some(p=>p.error!=null)?{suggestedMin:Math.min(...points.map(p=>p.y-(p.error||0))),suggestedMax:Math.max(...points.map(p=>p.y+(p.error||0)))}:{})}
    }}})
    chartRef.current=chart
    return ()=>{chartRef.current=null;chart.destroy()}
  })
  return <><div className="plot"><canvas ref={canvas} role="img" aria-label={'Diagramm: '+label(columns[options.y])+' gegen '+label(columns[options.x])}/></div><div className="measure-stats"><span>{points.length} Messpunkte</span><span>Mittelwert <b>{avg===null?'–':number.format(avg)}</b></span><span>Stichproben-Standardabweichung <b>{deviation===null?'–':number.format(deviation)}</b></span>{regression&&<span>R² <b>{regression.r2===null?'–':number.format(regression.r2)}</b></span>}</div>{regression&&<p className="muted small">Fit mit z = (x − {number.format(regression.center)}) / {number.format(regression.scale)}: ŷ = {regression.coeff.map((c,i)=>number.format(c)+(i?' · z'+(i===2?'²':''):'')).join(' + ')}</p>}</>
}
export function DatasetEditor({model,view,save,remove,close}){
  const record=model.record
  const [d,set]=useState(()=>structuredClone(record?.data||{title:'',columns:[{name:'x',unit:''},{name:'y',unit:''}],rows:[['','']],links:[]}))
  const [mode,setMode]=useState('Tabelle'),[confirm,setConfirm]=useState(false)
  const [o,setOptions]=useState({type:'Punkte',x:'0',y:'1',error:'',regression:'0',compare:'',cx:'0',cy:'1',xLabel:'',yLabel:''})
  const action=useAsync(),input=useRef(),chart=useRef()
  const archived=view.project.data.archived
  const compare=view.records.find(r=>r.id===o.compare)?.data
  const opts=(cols)=>cols?.map((c,i)=>[String(i),label(c)])||[]
  const change=(k,v)=>set(old=>({...old,[k]:v}))
  const chartField=(k,l,options)=><Field key={k} label={l} value={o[k]} onChange={v=>setOptions(old=>({...old,[k]:v}))} options={options}/>
  function addColumn(){set(old=>({...old,columns:[...old.columns,{name:'Spalte '+(old.columns.length+1),unit:''}],rows:old.rows.map(r=>[...r,''])}))}
  function dropColumn(i){set(old=>({...old,columns:old.columns.filter((_,j)=>i!==j),rows:old.rows.map(r=>r.filter((_,j)=>i!==j))}))}
  function exportCSV(){download('JuFo-Messdaten.csv',Papa.unparse({fields:d.columns.map(label),data:d.rows},{delimiter:';',escapeFormulae:true}),'text/csv;charset=utf-8')}
  function importCSV(file){
    if(!file)return
    action.run(async()=>{
      if(file.size>2_000_000)throw new Error('Die CSV-Datei darf höchstens 2 MB groß sein.')
      const result=Papa.parse((await file.text()).replace(/^\uFEFF/,''),{skipEmptyLines:'greedy'})
      const [fields,...rows]=result.data
      if(!fields?.length||fields.length>48||rows.length>5000||rows.some(r=>r.length!==fields.length))throw new Error('Die CSV-Datei braucht eine Kopfzeile und gleich lange Datenzeilen (maximal 48 Spalten und 5000 Zeilen).')
      if(rows[0]&&d.rows.some(r=>r.some(Boolean))&&!window.confirm('Vorhandene Messwerte durch die CSV-Daten ersetzen?')) return
      set({...d,columns:fields.map((name,i)=>{const m=/^(.*?)\s*\[([^\]]*)\]$/.exec(name);return {name:(m?m[1]:name)||'Spalte '+(i+1),unit:m?m[2]:''}}),rows})
    })
    input.current.value=''
  }
  function saveImage(){if(!chart.current)return;const href=chart.current.toBase64Image();const a=document.createElement('a');a.href=href;a.download='JuFo-Diagramm.png';a.click()}
  return <Modal module="dataset" title={record?'Messreihe bearbeiten':'Messreihe anlegen'} close={close} wide>
    <form className="form" onSubmit={e=>{e.preventDefault();action.run(async()=>{await save('dataset',d,record);close()})}}>
      <Field label="Titel" value={d.title} onChange={v=>change('title',v)} required disabled={archived}/>
      <div className="toolbar"><div className="tabs">{['Tabelle','Diagramm'].map(t=><button type="button" key={t} onClick={()=>setMode(t)} className={mode===t?'selected':''}>{t}</button>)}</div><div className="actions">{mode==='Tabelle'?<><button className="btn" type="button" onClick={exportCSV}><Download size={16}/> CSV</button>{!archived&&<><button className="btn" type="button" onClick={()=>input.current.click()}><Upload size={16}/> CSV laden</button><input ref={input} type="file" accept=".csv,text/csv" hidden onChange={e=>importCSV(e.target.files[0])}/></>}</>:<button className="btn" type="button" onClick={saveImage}><Download size={16}/> PNG</button>}</div></div>
      {mode==='Tabelle'?<>
        <div className="data-scroll"><table className="data-grid"><thead><tr><th scope="col">#</th>{d.columns.map((c,i)=><th key={i} scope="col"><div className="row"><input aria-label={'Name Spalte '+(i+1)} placeholder="Spaltenname" value={c.name} onChange={e=>change('columns',d.columns.map((x,j)=>j===i?{...x,name:e.target.value}:x))} disabled={archived} required/><input aria-label={'Einheit Spalte '+(i+1)} placeholder="Einheit" value={c.unit} onChange={e=>change('columns',d.columns.map((x,j)=>j===i?{...x,unit:e.target.value}:x))} disabled={archived}/>{!archived&&d.columns.length>1&&<IconButton icon={Trash2} label={'Spalte '+(i+1)+' löschen'} onClick={()=>dropColumn(i)}/>}</div></th>)}{!archived&&<th/>}</tr></thead><tbody>{d.rows.map((row,i)=><tr key={i}><th scope="row">{i+1}</th>{d.columns.map((c,j)=><td key={j}><input aria-label={c.name+', Zeile '+(i+1)} inputMode="decimal" value={row[j]??''} disabled={archived} onChange={e=>{const value=e.target.value;set(old=>({...old,rows:old.rows.map((r,k)=>i===k?r.map((x,l)=>j===l?value:x):r)}))}}/></td>)}{!archived&&<td><IconButton icon={Trash2} label={'Zeile '+(i+1)+' löschen'} onClick={()=>change('rows',d.rows.filter((_,j)=>j!==i))}/></td>}</tr>)}</tbody></table></div>
        {!archived&&<div className="actions"><button type="button" className="btn" disabled={d.rows.length>=5000} onClick={()=>change('rows',[...d.rows,d.columns.map(()=>'')])}><Plus size={16}/> Zeile</button><button type="button" className="btn" disabled={d.columns.length>=48} onClick={addColumn}><Plus size={16}/> Spalte</button></div>}
      </>:<>
        <div className="form-grid">{chartField('type','Diagrammtyp',['Punkte','Linie','Balken'])}{chartField('regression','Regression',[['0','Keine'],['1','Linear'],['2','Quadratisch']])}{chartField('x','X-Spalte',opts(d.columns))}{chartField('y','Y-Spalte',opts(d.columns))}{chartField('xLabel','X-Achsentitel')}{chartField('yLabel','Y-Achsentitel')}{chartField('error','Y-Fehlerbalken',[['','Keine'],...opts(d.columns)])}{chartField('compare','Vergleichsreihe',[['','Keine'],...view.records.filter(r=>r.type==='dataset'&&r.id!==record?.id).map(r=>[r.id,r.data.title])])}{compare&&chartField('cx','Vergleich X',opts(compare.columns))}{compare&&chartField('cy','Vergleich Y',opts(compare.columns))}</div>
        <Plot data={d} compare={compare} options={o} chartRef={chart}/>
      </>}
      <Field label="Experiment verknüpfen" value={d.links?.[0]} onChange={v=>change('links',v?[v]:[])} options={[[ '', '—'],...view.records.filter(r=>r.type==='experiment').map(r=>[r.id,r.data.title])]} disabled={archived}/>
      {action.error&&<div className="error" role="alert">{action.error}</div>}
      {!archived&&<div className="form-footer">{record&&<button type="button" className="btn danger" onClick={()=>setConfirm(!confirm)}><Trash2 size={16}/> Löschen</button>}<button className="btn primary" disabled={action.busy}>{action.busy?'Speichert …':'Speichern'}</button></div>}
      {confirm&&<div className="message">Messreihe dauerhaft löschen? <button className="btn danger" type="button" disabled={action.busy} onClick={()=>action.run(async()=>{await remove(record);close()})}>Löschen bestätigen</button></div>}
    </form>
  </Modal>
}
export function Measurements({view,edit}){
  const rows=view.records.filter(r=>r.type==='dataset')
  return <><Heading title="Messdaten" subtitle="Messreihen erfassen, auswerten und vergleichen." actions={<NewButton disabled={view.project.data.archived} onClick={()=>edit('dataset')}>Messreihe</NewButton>}/>
    {rows.length?<div className="collection-grid">{rows.map(r=><Panel key={r.id} title={r.data.title} icon={ChartNoAxesCombined}><p className="muted">{r.data.rows.length} Zeilen · {r.data.columns.map(label).join(' · ')}</p><button className="btn" onClick={()=>edit('dataset',r)}>Messreihe öffnen</button></Panel>)}</div>:<Empty icon={ChartNoAxesCombined}>Lege eine Messreihe an oder importiere eine CSV-Datei.</Empty>}</>
}
