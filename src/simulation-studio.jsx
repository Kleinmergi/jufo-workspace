import React,{useEffect,useRef,useState} from 'react'
import { basicSetup, EditorView } from 'codemirror'
import { javascript } from '@codemirror/lang-javascript'
import Chart from 'chart.js/auto'
import Papa from 'papaparse'
import { ArrowLeft, ArrowRight, BookOpen, Download, FlaskConical, Play, RotateCcw, Square } from 'lucide-react'
import { api, download, Field, Heading, Modal, number, useAsync } from './shared'
import { simulationExamples } from './simulation-examples'
import { simulationSource } from './simulation-runtime'
import './simulation-studio.css'

const emptyCsv={name:'',headers:[],rows:[]}
const maxCode=50000
const colors=['#27b780','#f1a846','#7591f0','#d96f96','#1d9fc6','#a584de','#8aaa54','#bd753d']
const csvType='text/csv;charset=utf-8'
const csvText=(columns,rows)=>'\uFEFF'+Papa.unparse({fields:columns,data:rows},{delimiter:';',escapeFormulae:/^[=+@\-\t\r]/})
const libraryLinks=[
  ['ODEX','https://github.com/littleredcomputer/odex-js','Differentialgleichungen numerisch lösen'],
  ['Simple Statistics','https://simple-statistics.github.io/docs/','Statistik, Quantile und Regression'],
  ['seedrandom','https://github.com/davidbau/seedrandom','Reproduzierbare Zufallszahlen mit einem Seed']
]

function receiveResult(value){
  if(typeof value?.error==='string')throw new Error(value.error.slice(0,500))
  const isText=value=>typeof value==='string'&&value.length<=500
  const isPair=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)
  const isCell=value=>isText(value)||Number.isFinite(value)
  const {charts,tables,logs}=value||{}
  if(!Array.isArray(charts)||charts.length>4||!Array.isArray(tables)||tables.length>4||!Array.isArray(logs)||logs.length>30||
    !logs.every(value=>typeof value==='string'&&value.length<=10020)||!charts.every(chart=>chart&&[chart.title,chart.x,chart.y].every(isText)&&
    ['bar','line'].includes(chart.mode)&&Array.isArray(chart.series)&&chart.series.length<=8&&chart.series.every(series=>series&&isText(series.label)&&
      Array.isArray(series.points)&&series.points.length<=5000&&series.points.every(isPair)))||
    !tables.every(table=>table&&isText(table.title)&&Array.isArray(table.columns)&&table.columns.length<=20&&table.columns.every(isText)&&
      Array.isArray(table.rows)&&table.rows.length<=5000&&table.rows.every(row=>Array.isArray(row)&&row.length===table.columns.length&&row.every(isCell)))){
    throw new Error('Das Ergebnis entspricht keinem gültigen Diagramm, keiner Tabelle und keinem Protokoll.')
  }
  return {charts,tables,logs}
}

function useSimulation(){
  const frame=useRef(null), pending=useRef(null), sequence=useRef(0)
  const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[frameKey,setFrameKey]=useState(0)
  const [error,setError]=useState(''),[run,setRun]=useState(null)

  function resetFrame(){
    clearTimeout(pending.current?.timer)
    pending.current=null
    setReady(false)
    setBusy(false)
    setFrameKey(key=>key+1)
  }

  useEffect(()=>{
    function receive(event){
      if(event.origin!=='null'||event.source!==frame.current?.contentWindow)return
      if(event.data?.type==='simulation-ready'){
        setReady(true)
        return
      }
      const job=pending.current
      if(!job||event.data?.type!=='simulation-result'||event.data.id!==job.id)return
      clearTimeout(job.timer)
      pending.current=null
      setBusy(false)
      try{
        if(event.data.error)throw new Error(String(event.data.error).slice(0,500))
        setRun({context:job.context,...receiveResult(event.data.result)})
      }catch(error){setError(error.message)}
    }
    window.addEventListener('message',receive)
    return ()=>{window.removeEventListener('message',receive);clearTimeout(pending.current?.timer)}
  },[])

  function start(code,csv,example){
    if(!ready||pending.current)return
    if(!code.trim()){setError('Schreibe zuerst Modellcode.');return}
    if(code.length>maxCode){setError('Der Modellcode darf höchstens 50.000 Zeichen enthalten.');return}
    const id=++sequence.current
    const context={example,code,csv,created:new Date().toISOString()}
    const timer=setTimeout(()=>{
      resetFrame()
      setError('Der Rechenlauf hat nicht geantwortet. Starte ihn mit weniger Daten oder Schritten erneut.')
    },7000)
    pending.current={id,timer,context}
    setError('')
    setBusy(true)
    setRun(null)
    frame.current.contentWindow.postMessage({type:'simulate',id,source:simulationSource(code,csv)},'*')
  }
  function stop(){
    resetFrame()
    setError('Rechenlauf gestoppt.')
  }
  function clear(){
    if(pending.current)resetFrame()
    setRun(null)
    setError('')
  }

  return {frame,frameKey,ready,busy,error,run,start,stop,clear}
}

export function CodeEditor({value,onChange,label='JavaScript-Modellcode'}){
  const host=useRef(null)
  const change=useRef(onChange)
  change.current=onChange
  useEffect(()=>{
    const editor=new EditorView({
      parent:host.current,doc:value,
      extensions:[
        basicSetup,javascript(),EditorView.lineWrapping,
        EditorView.contentAttributes.of({'aria-label':label,spellcheck:'false'}),
        EditorView.updateListener.of(update=>{if(update.docChanged)change.current(update.state.doc.toString())}),
        EditorView.theme({'&':{fontSize:'13px'},'.cm-scroller':{minHeight:'230px',maxHeight:'52vh'}})
      ]
    })
    return ()=>editor.destroy()
  },[])
  return <div ref={host} className="sim-studio-editor"/>
}

function Diagram({data,reference}){
  const canvas=useRef(null)
  useEffect(()=>{
    if(!canvas.current)return
    const textColor=getComputedStyle(canvas.current).color
    const series=[...data.series,...(reference?.series||[]).map(item=>({...item,comparison:true}))]
    const chart=new Chart(canvas.current,{
      type:data.mode,
      data:{datasets:series.map((item,i)=>{
        const paletteIndex=(item.comparison?i-data.series.length:i)%colors.length
        const base=colors[paletteIndex]
        return {
          label:item.comparison?'Vergleich · '+item.label:item.label,data:item.points.map(([x,y])=>({x,y})),
          backgroundColor:item.comparison?base+'55':base,borderColor:base,borderWidth:2,
          borderDash:item.comparison?[5,4]:undefined,pointStyle:item.comparison?'triangle':'circle',
          pointRadius:item.scatter?3:0,showLine:!item.scatter
        }
      })},
      options:{
        responsive:true,maintainAspectRatio:false,animation:false,color:textColor,
        scales:{
          x:{type:'linear',title:{display:true,text:data.x,color:textColor},ticks:{color:textColor}},
          y:{title:{display:true,text:data.y,color:textColor},ticks:{color:textColor}}
        }
      }
    })
    return ()=>chart.destroy()
  },[data,reference])
  function exportChart(){
    download('diagrammdaten.csv',csvText(['Reihe',data.x,data.y],data.series.flatMap(series=>series.points.map(([x,y])=>[series.label,x,y]))),csvType)
  }
  return <section className="panel sim-studio-panel">
    <div className="row spread actions"><h3>{data.title}</h3><button type="button" className="btn" onClick={exportChart}><Download size={15}/> Diagrammdaten als CSV</button></div>
    <div className="sim-studio-chart"><canvas ref={canvas} role="img" aria-label={data.title+' · '+data.x+' · '+data.y}/></div>
  </section>
}

function ResultTable({data}){
  return <section className="panel sim-studio-panel">
    <div className="row spread actions"><h3>{data.title}</h3><button type="button" className="btn" onClick={()=>download('messwerte.csv',csvText(data.columns,data.rows),csvType)}><Download size={15}/> Tabelle als CSV</button></div>
    <div className="sim-studio-table"><table>
      <thead><tr>{data.columns.map((name,i)=><th key={i} scope="col">{name}</th>)}</tr></thead>
      <tbody>{data.rows.slice(0,20).map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j} title={String(cell)}>{typeof cell==='number'?number.format(cell):cell}</td>)}</tr>)}</tbody>
    </table></div>
    {data.rows.length>20&&<p className="muted small">Vorschau der ersten 20 von {data.rows.length} Zeilen. Der Export enthält alle Zeilen.</p>}
  </section>
}

function readCode(key,example){
  try{return localStorage.getItem(key+example.id)??example.code}catch{return example.code}
}

function SaveRun({projects,filename,report,close}){
  const [project,setProject]=useState('')
  const action=useAsync()
  return <Modal title="Laufprotokoll im Projekt ablegen" close={()=>close()}>
    <form className="form" onSubmit={event=>{
      event.preventDefault()
      action.run(async()=>{
        const body=new FormData()
        body.append('file',new Blob([report],{type:'application/json'}),filename)
        await api('/projects/'+project+'/files',{method:'POST',body})
        close(project)
      })
    }}>
      <Field label="Forschungsprojekt" aria-label="Forschungsprojekt" value={project} options={ [['','Projekt wählen …'],...projects.map(item=>[item.id,item.data.shortTitle||item.data.title])] } onChange={setProject} required/>
      {action.error&&<p role="alert" className="error">{action.error}</p>}
      <div className="form-footer"><button className="btn primary" disabled={!project||action.busy}>In Projektdateien speichern</button></div>
    </form>
  </Modal>
}

export default function SimulationStudio({userId,projects=[]}){
  const storage='jufo-simulation:'+userId+':'
  const [index,setIndex]=useState(0)
  const example=simulationExamples[index]
  const [code,setCode]=useState(()=>readCode(storage,example)),[editorKey,setEditorKey]=useState(0)
  const [csv,setCsv]=useState(emptyCsv),[csvError,setCsvError]=useState('')
  const [reference,setReference]=useState(null), [saveOpen,setSaveOpen]=useState(false), [savedProject,setSavedProject]=useState('')
  const writableProjects=projects.filter(item=>!item.data.archived)
  const touch=useRef(null), csvLoad=useRef(0), codeLoad=useRef(0)
  const simulation=useSimulation()
  const run=simulation.run

  function update(value){
    setCode(value)
    try{
      if(value.length<=maxCode)localStorage.setItem(storage+example.id,value)
    }catch{/* Editing remains available with a full or restricted browser cache. */}
  }
  function putCode(value){
    update(value)
    setEditorKey(key=>key+1)
    simulation.clear()
  }
  function choose(next){
    const normalized=(next+simulationExamples.length)%simulationExamples.length
    if(normalized===index)return
    codeLoad.current++
    setIndex(normalized)
    setReference(null)
    setSavedProject('')
    setCode(readCode(storage,simulationExamples[normalized]))
    setEditorKey(key=>key+1)
    simulation.clear()
  }
  async function loadCsv(file){
    const ticket=++csvLoad.current
    setCsvError('')
    if(!file)return
    try{
      if(file.size>300000)throw new Error('Die CSV-Datei darf höchstens 300 kB groß sein.')
      const data=Papa.parse(await file.text(),{skipEmptyLines:'greedy',delimitersToGuess:[';',',','\t']})
      if(ticket!==csvLoad.current)return
      if(data.errors.some(error=>error.type==='Quotes')||data.data.length<2)throw new Error('Die CSV braucht eine Kopfzeile und mindestens eine Datenzeile.')
      const [headers,...rows]=data.data
      if(headers.length>20||rows.length>5000||rows.some(row=>row.length>20))throw new Error('Die CSV unterstützt bis zu 20 Spalten und 5.000 Datenzeilen.')
      setCsv({name:file.name,headers,rows})
      simulation.clear()
    }catch(error){if(ticket===csvLoad.current)setCsvError(error.message)}
  }
  async function loadCode(file){
    const ticket=++codeLoad.current
    setCsvError('')
    if(!file)return
    try{
      if(file.size>maxCode*4)throw new Error('Die JavaScript-Datei ist zu groß.')
      const source=await file.text()
      if(ticket!==codeLoad.current)return
      if(source.length>maxCode)throw new Error('Der Modellcode darf höchstens 50.000 Zeichen enthalten.')
      putCode(source)
    }catch(error){if(ticket===codeLoad.current)setCsvError(error.message)}
  }
  const reportName=run?example.id+'-'+run.context.created.replace(/[:.]/g,'-')+'.json':''
  const isReference=run&&reference?.context.created===run.context.created
  function report(){
    return JSON.stringify({format:'jufo-simulationslauf-v1',...run,comparison:isReference?null:reference},null,2)
  }
  function referenceChart(data,i){
    const comparison=!isReference&&reference?.charts[i]
    return comparison&&comparison.title===data.title&&comparison.x===data.x&&comparison.y===data.y&&comparison.mode===data.mode?comparison:null
  }

  return <div className="sim-studio">
    <Heading icon={FlaskConical} title="Simulationslabor" subtitle="Modellcode verändern, Experimente rechnen und Ergebnisse überprüfen."/>
    <section className="panel sim-studio-example" aria-label="Forschungsbeispiele"
      onTouchStart={event=>{const finger=event.touches[0];touch.current=event.touches.length===1?[finger.clientX,finger.clientY]:null}}
      onTouchCancel={()=>{touch.current=null}}
      onTouchEnd={event=>{
        if(!touch.current)return
        const finger=event.changedTouches[0]
        const dx=finger.clientX-touch.current[0],dy=finger.clientY-touch.current[1]
        touch.current=null
        if(Math.abs(dx)>50&&Math.abs(dx)>1.5*Math.abs(dy))choose(index+(dx<0?1:-1))
      }}>
      <div className="row spread actions">
        <p className="small muted">{example.group} · {index+1}/{simulationExamples.length}</p>
        <div className="actions"><button type="button" className="btn" aria-label="Vorheriges Beispiel" onClick={()=>choose(index-1)}><ArrowLeft size={17}/></button>
          <button type="button" className="btn" aria-label="Nächstes Beispiel" onClick={()=>choose(index+1)}><ArrowRight size={17}/></button></div>
      </div>
      <h2>{example.title}</h2><p>{example.question}</p>
      <dl><div><dt>Verändere</dt><dd>{example.change}</dd></div><div><dt>Überprüfe</dt><dd>{example.check}</dd></div></dl>
      <div className="row spread actions">
        <label className="sim-studio-select">Vorlage <select value={index} onChange={event=>choose(Number(event.target.value))}>
          {simulationExamples.map((item,i)=><option key={item.id} value={i}>{item.title}</option>)}
        </select></label>
        <span className="small muted">{example.library}</span>
      </div>
    </section>

    <section className="panel sim-studio-panel">
      <div className="row spread actions">
        <h2>JavaScript-Modellcode</h2>
        <div className="actions">
          <button type="button" className="btn primary" disabled={!simulation.ready||simulation.busy||!code.trim()} onClick={()=>{setSavedProject('');simulation.start(code,csv,example.id)}}><Play size={16}/> Rechnen</button>
          {simulation.busy&&<button type="button" className="btn" onClick={simulation.stop}><Square size={16}/> Stopp</button>}
          <button type="button" className="btn" onClick={()=>{if(code===example.code||window.confirm('Deinen Entwurf durch den Beispielcode ersetzen?'))putCode(example.code)}}><RotateCcw size={15}/> Vorlage zurücksetzen</button>
        </div>
      </div>
      <CodeEditor key={editorKey} value={code} onChange={update}/>
      <div className="actions">
        <label className="btn upload-label">JS laden<input type="file" accept=".js,.mjs,.txt" onChange={event=>{loadCode(event.target.files[0]);event.target.value=''}}/></label>
        <button type="button" className="btn" onClick={()=>download(example.id+'.js',code,'text/javascript;charset=utf-8')}><Download size={15}/> Code speichern</button>
        <label className="btn upload-label">CSV-Messdaten laden<input type="file" accept=".csv,.tsv,text/csv,text/tab-separated-values" onChange={event=>{loadCsv(event.target.files[0]);event.target.value=''}}/></label>
        {csv.name&&<button type="button" className="btn" onClick={()=>{csvLoad.current++;setCsv(emptyCsv);simulation.clear()}}>CSV entfernen</button>}
      </div>
      {csv.name&&<p className="muted small">{csv.name} · {csv.rows.length} Datenzeilen · {csv.headers.join(' · ')}</p>}
      {csvError&&<p role="alert" className="error">{csvError}</p>}
      <details className="sim-studio-help"><summary><BookOpen size={16}/> Bibliotheken und Befehle</summary>
        <ul>{libraryLinks.map(([name,url,description])=><li key={name}>{description} · <a href={url} target="_blank" rel="noopener noreferrer">{name}</a></li>)}</ul>
        <ul>
          <li><code>ode.Solver(f, n)</code> erwartet eine Ableitungsfunktion und die Zahl der Zustandsvariablen.</li>
          <li><code>stats.mean(werte)</code>, <code>stats.linearRegression(paare)</code> und <code>seedrandom("Versuch A")</code> sind direkt verfügbar.</li>
          <li><code>chart(titel, xAchse, yAchse, reihen)</code> nimmt Reihen mit <code>{'{label, points: [[x, y], ...]}'}</code> an.</li>
          <li><code>table(titel, spalten, zeilen)</code> erzeugt eine exportierbare Tabelle. <code>log(...werte)</code> protokolliert Kontrollwerte.</li>
          <li><code>csv.headers</code> und <code>csv.rows</code> liefern die geladene Datei. <code>number(zelle)</code> versteht Punkt und Komma als Dezimalzeichen.</li>
        </ul>
      </details>
    </section>

    <iframe key={simulation.frameKey} ref={simulation.frame} title="Isolierter Rechenbereich für Modellcode" src="/simulation-runner.html" sandbox="allow-scripts" hidden
      onLoad={()=>simulation.frame.current?.contentWindow.postMessage({type:'simulation-connect'},'*')}/>
    {simulation.error&&<p role="alert" className="error">{simulation.error}</p>}
    {simulation.busy&&<p role="status" className="muted">Das Modell rechnet …</p>}
    {run&&<section className="sim-studio-results" aria-label="Ergebnisse">
      <div className="row spread actions"><h2>Ergebnisse</h2><div className="actions">
        <button type="button" className="btn" disabled={isReference} onClick={()=>setReference(run)}>Als Vergleichslauf merken</button>
        <button type="button" className="btn" onClick={()=>download(reportName,report(),'application/json')}><Download size={15}/> Laufprotokoll herunterladen</button>
        {writableProjects.length>0&&<button type="button" className="btn" onClick={()=>setSaveOpen(true)}>Im Projekt ablegen</button>}
      </div></div>
      {savedProject&&<p role="status">Laufprotokoll gespeichert. <a href={'#'+savedProject+'/files'}>Projektdateien öffnen</a></p>}
      {reference&&<p className="row actions small muted">{isReference
        ?'Vergleichslauf gespeichert. Ändere einen Parameter und rechne erneut.'
        :'Passende Diagramme zeigen den Vergleichslauf gestrichelt.'}
        <button type="button" className="text-button" onClick={()=>setReference(null)}>Vergleich entfernen</button></p>}
      {run.context.code!==code&&<p className="muted small">Der Code wurde seit diesem Lauf verändert. Führe ihn erneut aus, um die Ergebnisse zu aktualisieren.</p>}
      {run.charts.map((data,i)=><Diagram key={i} data={data} reference={referenceChart(data,i)}/>)}
      {run.tables.map((data,i)=><ResultTable key={i} data={data}/>)}
      {!isReference&&reference?.tables.map((data,i)=><ResultTable key={'comparison-'+i} data={{...data,title:'Vergleich · '+data.title}}/>)}
      {run.logs.length>0&&<section className="panel sim-studio-panel"><h3>Protokoll</h3><pre>{run.logs.join('\n')}</pre></section>}
      {!run.charts.length&&!run.tables.length&&!run.logs.length&&<p className="muted">Der Lauf hat keine Ausgabe erzeugt. Nutze chart, table oder log.</p>}
    </section>}
    {saveOpen&&run&&<SaveRun projects={writableProjects} filename={reportName} report={report()} close={id=>{
      setSaveOpen(false)
      if(id)setSavedProject(id)
    }}/>}
  </div>
}
