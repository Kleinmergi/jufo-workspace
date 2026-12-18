import React,{useEffect,useMemo,useRef,useState} from 'react'
import { Cable, ChartNoAxesCombined, Download, Play, Plus, Save, Square, Workflow, X } from 'lucide-react'
import { acceptsInput,cleanDashboard,dashboardKinds,emitsOutput } from '../server/sensor-dashboard.mjs'
import { numeric } from '../server/measurement-schema.mjs'
import { Empty, Field, Heading, download, number, useAsync, useUnsavedChanges } from './shared'
import './science-ui.css'

const palette=Object.entries(dashboardKinds)
const outputs=['value','chart','command']
const sizes={width:188,height:70}
const maxSamples=1000
const defaultNodes=[
  {id:'sample',kind:'demo',label:'Testsignal',unit:'V',x:30,y:85},
  {id:'smooth',kind:'average',label:'Gleitender Mittelwert',input:'sample',window:5,x:265,y:85},
  {id:'plot',kind:'chart',label:'Verlauf',input:'smooth',x:505,y:26},
  {id:'latest',kind:'value',label:'Aktueller Wert',input:'smooth',x:505,y:140}
]

function parseLine(text){
  const cells=text.trim().split(text.includes(';')?/\s*;\s*/:/\s+/).slice(0,32).map(numeric)
  return cells.some(value=>value!==null)?cells:null
}

function useSerial(setSamples){
  const connection=useRef(null)
  const mounted=useRef(false)
  const [status,setStatus]=useState(''), [connected,setConnected]=useState(false), [opening,setOpening]=useState(false)
  useEffect(()=>{
    mounted.current=true
    return ()=>{mounted.current=false;const current=connection.current;if(current)current.reader?.cancel().catch(()=>{})}
  },[])
  async function connect(baud){
    if(opening||connection.current)return
    if(!navigator.serial)throw new Error('USB-Serial ist in diesem Browser nicht verfügbar.')
    setOpening(true)
    setStatus('')
    try{
      const port=await navigator.serial.requestPort()
      await port.open({baudRate:baud})
      if(!mounted.current){await port.close();return}
      if(!port.readable){await port.close();throw new Error('Der Port liefert keinen Lesestream.')}
      const reader=port.readable.getReader()
      const current={port,reader,started:performance.now(),pending:[],timer:null,writing:null}
      connection.current=current
      setSamples([])
      setConnected(true)
      setStatus('USB verbunden')
      void receive(current)
    }finally{if(mounted.current)setOpening(false)}
  }
  async function receive(current){
    const decoder=new TextDecoder()
    let buffer=''
    function flush(){
      current.timer=null
      const entries=current.pending.splice(0)
      if(entries.length&&mounted.current)setSamples(old=>[...old,...entries].slice(-maxSamples))
    }
    try{
      while(true){
        const {value,done}=await current.reader.read()
        if(done)break
        buffer+=decoder.decode(value,{stream:true})
        const lines=buffer.split(/\r?\n/)
        buffer=(lines.pop()||'').slice(-4000)
        lines.filter(line=>line.length<=4000).forEach(line=>{
          const cells=parseLine(line)
          if(cells)current.pending.push({t:(performance.now()-current.started)/1000,cells})
        })
        if(current.pending.length>maxSamples)current.pending.splice(0,current.pending.length-maxSamples)
        if(current.timer==null&&current.pending.length)current.timer=setTimeout(flush,80)
      }
    }catch(error){if(mounted.current)setStatus(error.message)}
    finally{
      clearTimeout(current.timer)
      flush()
      current.reader.releaseLock()
      await current.writing?.catch(()=>{})
      await current.port.close().catch(()=>{})
      if(connection.current===current)connection.current=null
      if(mounted.current){setConnected(false);setStatus(previous=>previous==='USB verbunden'?'USB getrennt':previous)}
    }
  }
  async function disconnect(){
    await connection.current?.reader.cancel()
  }
  async function send(command,newline){
    const current=connection.current
    if(!current?.port.writable||current.writing)throw new Error('Der USB-Port ist gerade nicht schreibbereit.')
    const writer=current.port.writable.getWriter()
    current.writing=writer.write(new TextEncoder().encode(command+(newline?'\n':''))).finally(()=>{
      writer.releaseLock()
      current.writing=null
    })
    await current.writing
    if(mounted.current)setStatus('USB verbunden')
  }
  return {connect,disconnect,send,status,connected,opening,supported:!!navigator.serial}
}

function evaluate(nodes,demo,serial,datasets){
  const lookup=new Map(nodes.map(node=>[node.id,node]))
  const cache=new Map()
  function get(id){
    if(cache.has(id))return cache.get(id)
    const node=lookup.get(id)
    if(!node)return {points:[],unit:''}
    let {points,unit}=get(node.input)
    if(node.kind==='demo')points=demo
    if(node.kind==='serial')points=serial.flatMap(({t,cells})=>{
      const value=cells[node.field-1]
      return value!=null?[{t,value}]:[]
    })
    if(node.kind==='dataset'){
      const data=datasets.find(record=>record.id===node.dataset)?.data
      points=data?data.rows.slice(-maxSamples).flatMap((row,index)=>{
        const value=numeric(row[node.column])
        return value===null?[]:[{t:index+Math.max(0,data.rows.length-maxSamples)+1,value}]
      }):[]
      unit=data?.columns[node.column]?.unit||''
    }
    if(node.kind==='scale')points=points.flatMap(({t,value})=>{
      const scaled=value*node.factor+node.offset
      return Number.isFinite(scaled)?[{t,value:scaled}]:[]
    })
    if(node.kind==='average'){
      let sum=0
      points=points.map(({t,value},i)=>{
        if(i>=node.window)sum-=points[i-node.window].value/node.window
        sum+=value/node.window
        return {t,value:sum*(node.window/Math.min(i+1,node.window))}
      }).filter(point=>Number.isFinite(point.value))
    }
    const axis=node.kind==='dataset'?'Messungsnummer':node.kind==='demo'||node.kind==='serial'?'Zeit':get(node.input).axis
    const signal={points,unit:node.unit||unit,axis}
    cache.set(id,signal)
    return signal
  }
  for(const node of nodes)get(node.id)
  return cache
}

function ViewChart({points,label}){
  const canvas=useRef(null)
  useEffect(()=>{
    if(!canvas.current)return
    const context=canvas.current.getContext('2d')
    const {width,height}=canvas.current
    context.fillStyle='#12202a'
    context.fillRect(0,0,width,height)
    context.strokeStyle='#405362'
    context.lineWidth=1
    for(let i=0;i<5;i++){
      const y=20+i*(height-50)/4
      context.beginPath()
      context.moveTo(53,y)
      context.lineTo(width-15,y)
      context.stroke()
    }
    if(!points.length)return
    const values=points.map(point=>point.value)
    const lowest=Math.min(...values), highest=Math.max(...values)
    const a=points[0].t,b=points.at(-1).t
    const scale=Math.max(1,Math.abs(lowest),Math.abs(highest))
    const lower=lowest/scale,upper=highest/scale
    const span=upper-lower
    context.strokeStyle='#75eac7'
    context.fillStyle='#d3e2e8'
    context.font='12px system-ui'
    context.fillText(number.format(highest),3,18,47)
    context.fillText(number.format(lowest),3,height-27,47)
    context.fillText(number.format(a),53,height-9)
    context.textAlign='right'
    context.fillText(number.format(b),width-15,height-9)
    context.textAlign='left'
    context.lineWidth=2
    context.beginPath()
    points.forEach(({t,value},i)=>{
      const x=53+(t-a)/(b-a||1)*(width-68)
      const y=span?height-30-(value/scale-lower)/span*(height-50):height/2
      if(!i)context.moveTo(x,y)
      else context.lineTo(x,y)
    })
    context.stroke()
    if(points.length===1){context.fillStyle='#75eac7';context.beginPath();context.arc(53,height/2,4,0,Math.PI*2);context.fill()}
  },[points])
  return <canvas ref={canvas} width="530" height="230" role="img" aria-label={'Kurve '+label}/>
}

function NodeBoard({nodes,active,select,move,connect,readOnly}){
  const drag=useRef(null)
  const [wire,setWire]=useState('')
  useEffect(()=>{if(wire&&!nodes.some(node=>node.id===wire))setWire('')},[nodes,wire])
  const width=Math.max(780,...nodes.map(node=>node.x+sizes.width+20))
  const height=Math.max(315,...nodes.map(node=>node.y+sizes.height+25))
  function down(event,node){
    if(event.button!==0||event.target.closest('.node-port'))return
    select(node.id)
    if(readOnly)return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current={id:node.id,pointer:event.pointerId,x:node.x,y:node.y,clientX:event.clientX,clientY:event.clientY}
  }
  function pointerMove(event){
    const start=drag.current
    if(start?.pointer!==event.pointerId)return
    move(start.id,Math.max(0,Math.min(1800,Math.round(start.x+event.clientX-start.clientX))),
      Math.max(0,Math.min(1600,Math.round(start.y+event.clientY-start.clientY))))
  }
  function end(event){if(drag.current?.pointer===event.pointerId)drag.current=null}
  return <>
    <p className="muted small">{wire?'Wähle jetzt den linken Eingang des Zielknotens.':'Ziehe Knoten am Kopf. Verbinde einen rechten Ausgang mit einem linken Eingang oder wähle die Quelle in den Einstellungen.'}</p>
    <div className="node-scroll" tabIndex={0} aria-label="Knotenfläche">
      <div className="node-board" style={{width,height}}>
        <svg className="node-wires" width={width} height={height} aria-hidden="true">
          {nodes.filter(node=>node.input).map(node=>{
            const source=nodes.find(item=>item.id===node.input)
            if(!source)return null
            const x=source.x+sizes.width,y=source.y+sizes.height/2,xx=node.x,yy=node.y+sizes.height/2
            const bend=Math.max(30,Math.abs(xx-x)*.47)
            return <path key={node.id} d={`M${x},${y} C${x+bend},${y} ${xx-bend},${yy} ${xx},${yy}`}/>
          })}
        </svg>
        {nodes.map(node=><div key={node.id} className={'graph-node '+(active===node.id?'selected':'')} style={{left:node.x,top:node.y,width:sizes.width,height:sizes.height}} data-kind={node.kind}
          onPointerDown={event=>down(event,node)} onPointerMove={pointerMove} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
          <button type="button" className="node-title" onClick={()=>select(node.id)}><b>{node.label}</b><small>{dashboardKinds[node.kind]}</small></button>
          {acceptsInput(node.kind)&&<button type="button" className="node-port input" disabled={!wire||readOnly} aria-label={'Eingang '+node.label} onClick={()=>{connect(node.id,wire);setWire('')}}/>}
          {emitsOutput(node.kind)&&<button type="button" className="node-port output" disabled={readOnly} aria-label={'Ausgang '+node.label} aria-pressed={wire===node.id} onClick={()=>setWire(wire===node.id?'':node.id)}/>}
        </div>)}
      </div>
    </div>
  </>
}

function detailsFor(node,datasets,change,nodes,connect,readOnly){
  const field=(label,key,options)=><Field label={label} value={node[key]} options={options||undefined} onChange={value=>change(key,value)} disabled={readOnly}/>
  const amount=(label,key,min,max,step=1)=><Field label={label} type="number" min={min} max={max} step={step} value={node[key]} disabled={readOnly} onChange={value=>{
    if(value!=='')change(key,Math.min(max,Math.max(min,Number(value))))
  }}/>
  const series=datasets.find(item=>item.id===node.dataset)
  return <>
    {field('Knotenname','label')}
    {acceptsInput(node.kind)&&<Field label="Eingang verbinden" value={node.input} options={ [['','Kein Eingang'],...nodes.filter(source=>source.id!==node.id&&emitsOutput(source.kind)).map(source=>[source.id,source.label])] } disabled={readOnly} onChange={input=>connect(node.id,input)}/>}
    {node.kind==='dataset'&&<><Field label="Projekt-Messreihe" value={node.dataset} disabled={readOnly} options={ [['','Messreihe wählen …'],...datasets.map(item=>[item.id,item.data.title])] } onChange={id=>change({dataset:id,column:0})}/>
      {series&&<Field label="Messspalte" value={String(node.column)} disabled={readOnly} options={series.data.columns.map((column,i)=>[String(i),column.name])} onChange={index=>change('column',Number(index))}/>}</>}
    {node.kind==='serial'&&amount('USB-Messspalte (1 = erste)','field',1,32)}
    {node.kind==='scale'&&<>{amount('Faktor','factor',-1e9,1e9,'any')}{amount('Offset','offset',-1e9,1e9,'any')}</>}
    {node.kind==='average'&&amount('Anzahl Werte im Mittel','window',1,100)}
    {node.kind==='command'?<>{field('Befehlstext','command')}<Field label="Zeilenumbruch anhängen" type="checkbox" value={node.newline} onChange={value=>change('newline',value)} disabled={readOnly}/></>:field('Einheit (optional)','unit')}
  </>
}

export default function SensorDashboards({view,create,save,remove,notify,canDataset,initialId}){
  const records=view.records.filter(record=>record.type==='sensorDashboard')
  const datasets=useMemo(()=>canDataset?view.records.filter(record=>record.type==='dataset'):[],[view.records,canDataset])
  const archive=view.project.data.archived
  const action=useAsync()
  const [active,setActive]=useState(()=>records.find(record=>record.id===initialId)||null)
  const [draft,setDraft]=useState(()=>active?.data||null)
  const [selected,setSelected]=useState(''), [kind,setKind]=useState('demo'), [mode,setMode]=useState(active?'view':'editor')
  const [demo,setDemo]=useState([]), [demoRunning,setDemoRunning]=useState(false), [usb,setUsb]=useState([])
  const [inlineError,setInlineError]=useState('')
  const serial=useSerial(setUsb)
  const demoTime=useRef(0)
  const nodes=useMemo(()=>draft?.nodes||[],[draft?.nodes])
  const signals=useMemo(()=>evaluate(nodes,demo,usb,datasets),[nodes,demo,usb,datasets])
  const node=nodes.find(item=>item.id===selected)
  const dirty=!!draft&&(!active||JSON.stringify(draft)!==JSON.stringify(active.data))
  const readOnly=archive||action.busy
  const hasUSB=nodes.some(item=>item.kind==='serial'||item.kind==='command')
  const liveOutputs=nodes.filter(item=>outputs.includes(item.kind))
  const visibleKinds=palette.filter(([id])=>canDataset||id!=='dataset')

  useEffect(()=>{
    if(!demoRunning)return
    const interval=setInterval(()=>{
      const t=demoTime.current+=.15
      const value=2+Math.sin(t*1.7)+.4*Math.sin(t*13)
      setDemo(old=>[...old,{t,value}].slice(-maxSamples))
    },150)
    return ()=>clearInterval(interval)
  },[demoRunning])

  const discardPrompt='Ungespeicherte Änderungen am Dashboard verwerfen?'
  useUnsavedChanges(dirty,discardPrompt)

  function ready(){return !dirty||window.confirm(discardPrompt)}
  function selectRecord(record){
    if(!ready())return
    setActive(record||null)
    setDraft(record?.data||{title:'Neues Sensor-Dashboard',nodes:cleanDashboard(defaultNodes),baud:115200,links:[]})
    setInlineError('')
    setSelected('')
    setMode(record?'view':'editor')
  }
  function editNode(id,changes){
    setDraft(old=>({...old,nodes:old.nodes.map(item=>item.id===id?{...item,...changes}:item)}))
  }
  function addNode(){
    const id=crypto.randomUUID()
    const places=Array.from({length:45},(_,i)=>({x:30+(i%3)*237,y:30+Math.floor(i/3)*103}))
    const position=places.find(({x,y})=>!nodes.some(node=>Math.abs(x-node.x)<sizes.width+12&&Math.abs(y-node.y)<sizes.height+12))
    const base=cleanDashboard([{id,kind,...position}])[0]
    setDraft(old=>({...old,nodes:[...old.nodes,base]}))
    setSelected(id)
  }
  function removeNode(id){
    setDraft(old=>({...old,nodes:old.nodes.filter(item=>item.id!==id).map(item=>item.input===id?{...item,input:''}:item)}))
    setSelected('')
  }
  function connect(id,input){
    try{
      const next=cleanDashboard(nodes.map(item=>item.id===id?{...item,input}:item))
      setDraft(old=>({...old,nodes:next}))
      setInlineError('')
    }catch(error){setInlineError(error.message)}
  }
  async function persist(){
    const next={...draft,title:draft.title.trim(),nodes:cleanDashboard(nodes)}
    if(!next.title)throw new Error('Gib dem Dashboard einen Namen.')
    next.links=[...new Set(next.nodes.filter(item=>item.dataset).map(item=>item.dataset))]
    if(active)await save('sensorDashboard',next,active)
    const record=active?{...active,data:next,version:active.version+1}:await create('sensorDashboard',next)
    setActive(record)
    setDraft(record.data)
    notify('Sensor-Dashboard gespeichert.')
  }
  async function removeDashboard(){
    if(!window.confirm('Dieses Sensor-Dashboard löschen?'))return
    await remove(active)
    setActive(null)
    setDraft(null)
    setMode('editor')
  }
  function csvFor(output){
    const {points,unit,axis}=signals.get(output.id)
    const safeUnit=unit.replace(/[^\p{L}\p{N}°%²³/ ._-]/gu,'')
    const lines=points.map(point=>(point.t+';'+point.value).replaceAll('.',','))
    download('sensor-messwerte.csv','\uFEFF'+[(axis==='Zeit'?'zeit_s':'messungsnummer')+';wert'+(safeUnit?' ['+safeUnit+']':''),...lines].join('\r\n'),'text/csv;charset=utf-8')
  }
  async function saveSeries(output){
    const {points,unit,axis}=signals.get(output.id)
    await create('dataset',{title:draft.title+' · '+output.label,columns:[{name:axis||'Messungsnummer',unit:axis==='Zeit'?'s':'',kind:'number'},{name:'Messwert',unit,kind:'number'}],
      rows:points.map(({t,value})=>[String(t),String(value)])})
    notify('Messreihe ins Projekt übernommen.')
  }

  return <div className="science-ui">
    <Heading title="Sensor-Dashboards" subtitle="Bausteine verbinden und Messsignale direkt ansehen." icon={Workflow}/>
    <div className="panel science-card">
      <div className="science-inline"><Field label="Projekt-Dashboard" value={active?.id||''} disabled={action.busy} options={ [['','Dashboard auswählen …'],...records.map(item=>[item.id,item.data.title])] } onChange={id=>{const record=records.find(item=>item.id===id);if(record)selectRecord(record)}}/>
        {!archive&&<button type="button" className="btn" onClick={()=>selectRecord()} disabled={action.busy}><Plus size={16}/> Neues Dashboard</button>}</div>
    </div>
    {action.error&&<p className="error" role="alert">{action.error}</p>}
    {inlineError&&<p className="error" role="alert">{inlineError}</p>}
    {!draft?<Empty icon={ChartNoAxesCombined}>Öffne ein Dashboard oder starte ein neues mit Testsignal und Live-Diagramm.</Empty>:<>
      <section className="panel science-card">
        <div className="row spread actions"><h2>{draft.title}</h2><div className="actions" role="group" aria-label="Dashboardansicht">
          <button type="button" className={'btn '+(mode==='editor'?'primary':'')} onClick={()=>setMode('editor')}>Designer</button>
          <button type="button" className={'btn '+(mode==='view'?'primary':'')} onClick={()=>setMode('view')}>Dashboard</button>
        </div></div>
        <div className="actions">
          {nodes.some(item=>item.kind==='demo')&&<><button type="button" className="btn" onClick={()=>setDemoRunning(!demoRunning)}>{demoRunning?<Square size={15}/>:<Play size={15}/>} {demoRunning?'Testsignal pausieren':'Testsignal starten'}</button>
            <button type="button" className="btn" onClick={()=>{setDemo([]);demoTime.current=0}}>Testsignal zurücksetzen</button></>}
          {hasUSB&&<><Field label="Baudrate" value={String(draft.baud)} options={['9600','19200','38400','57600','115200','230400','460800']} disabled={readOnly||serial.connected||serial.opening} onChange={baud=>setDraft(old=>({...old,baud:Number(baud)}))}/>
            <button type="button" className="btn" disabled={!serial.supported||serial.opening||action.busy} onClick={()=>action.run(()=>serial.connected?serial.disconnect():serial.connect(draft.baud))}><Cable size={16}/> {serial.connected?'USB trennen':'USB verbinden'}</button>
            {serial.status&&<span className="muted small" role="status">{serial.status}</span>}</>}
        </div>
        {hasUSB&&<p className="muted small">{serial.supported?'Der Sensor sendet pro Zeile eine Zahl oder mehrere mit Semikolon getrennte Werte. USB-Befehle werden nur über einen Klick gesendet.':'USB-Serial benötigt HTTPS oder localhost und einen Browser mit Web Serial, etwa Chrome oder Edge auf dem Rechner.'}</p>}
      </section>
      {mode==='editor'&&<section className="panel science-card">
        {!archive&&<div className="science-inline">
          <Field label="Dashboardname" value={draft.title} maxLength={120} disabled={readOnly} onChange={title=>setDraft(old=>({...old,title}))}/>
          <Field label="Baustein" value={kind} options={visibleKinds} onChange={setKind} disabled={readOnly}/>
          <button type="button" className="btn" onClick={addNode} disabled={readOnly||nodes.length>=24}><Plus size={16}/> Knoten hinzufügen</button>
        </div>}
        <NodeBoard nodes={nodes} active={selected} select={setSelected} readOnly={readOnly} move={(id,x,y)=>editNode(id,{x,y})} connect={connect}/>
        {node&&<div className="science-block science-form"><div className="row spread"><h3>{dashboardKinds[node.kind]} einstellen</h3>
          {!archive&&<button type="button" className="btn" onClick={()=>removeNode(node.id)} disabled={readOnly}><X size={15}/> Knoten entfernen</button>}</div>
          <div className="science-inline">{detailsFor(node,datasets,(key,value)=>editNode(node.id,typeof key==='object'?key:{[key]:value}),nodes,connect,readOnly)}</div>
        </div>}
        {!archive&&<div className="actions"><button type="button" className="btn primary" onClick={()=>action.run(persist)} disabled={readOnly||!dirty}><Save size={16}/> Dashboard speichern</button>
          {active&&<button type="button" className="btn" disabled={readOnly} onClick={()=>action.run(removeDashboard)}>Dashboard löschen</button>}</div>}
      </section>}
      {mode==='view'&&(liveOutputs.length?<div className="sensor-view-grid">{liveOutputs.map(output=>{
        const {points,unit,axis}=signals.get(output.id)
        const latest=points.at(-1)
        return <article className="panel science-card sensor-output" key={output.id}><h2>{output.label}</h2>
          {output.kind==='value'&&<strong className="sensor-value">{latest?number.format(latest.value)+(unit?' '+unit:''):'—'}</strong>}
          {output.kind==='chart'&&<><ViewChart points={points} label={output.label}/><p className="muted small">{axis&&axis+(axis==='Zeit'?' (s)':'')+' · '}{unit&&'Einheit '+unit+' · '}{points.length} Werte</p></>}
          {output.kind==='command'&&<button type="button" className="btn" disabled={!serial.connected||!output.command||action.busy} onClick={()=>action.run(()=>serial.send(output.command,output.newline))}>„{output.command||'Befehl'}“ senden</button>}
          {output.kind!=='command'&&points.length>0&&<div className="actions">
            <button type="button" className="btn" onClick={()=>csvFor(output)}><Download size={15}/> CSV</button>
            {canDataset&&!archive&&<button type="button" className="btn" disabled={action.busy} onClick={()=>action.run(()=>saveSeries(output))}>Als Messreihe speichern</button>}
          </div>}
        </article>
      })}</div>:<Empty>Füge im Designer eine Wertanzeige, ein Liniendiagramm oder einen USB-Befehl hinzu.</Empty>)}
    </>}
  </div>
}
