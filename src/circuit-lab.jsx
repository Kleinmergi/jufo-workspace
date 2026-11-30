import React,{useEffect,useRef,useState} from 'react'
import { Cable,CodeXml,Cpu,Download,Play,Plus,Save,Square,Trash2 } from 'lucide-react'
import { api,download,Field,IconButton,useAsync } from './shared'
import { blankCircuit,circuitVoltage,cleanCircuit,endpointIds,interfaces,parts,pinsFor,surfaceOrigins } from '../server/circuit-schema.mjs'
import { CircuitBoard,boardNames,endpointLabel } from './circuit-board'
import { standardParts } from '../server/sensor-catalog.mjs'
import { CatalogPartList } from './sensor-catalog'
import defaultHex from './unolicht.hex?raw'

import { hardwareGroups,hardwareParts } from '../server/hardware-parts.mjs'

const serialMax=16000
export function CircuitLab({view,record,save,refresh,edit,notify,allowedRecord,catalog,onDirty}){
  const archived=view.project.data.archived
  const [circuit,setCircuit]=useState(()=>record.data.simulation||blankCircuit('uno'))
  const [version,setVersion]=useState(record.version)
  const [selected,setSelected]=useState('')
  const [search,setSearch]=useState('')
  const [group,setGroup]=useState('all')
  const [first,setFirst]=useState('')
  const [target,setTarget]=useState('')
  const [serial,setSerial]=useState('')
  const [state,setState]=useState(null)
  const [active,setActive]=useState(false)
  const [dirty,setDirty]=useState(false)
  const [uploaded,setUploaded]=useState(null)
  const worker=useRef(null)
  const serialView=useRef(null)
  const codePanel=useRef(null)
  const action=useAsync()
  const sketchFiles=view.records.filter(item=>item.type==='code'&&/\.ino$/i.test(item.data.title))
  const recordProgram=record.data.program??sketchFiles.find(item=>record.data.links?.includes(item.id))?.id??''
  const [program,setProgram]=useState(recordProgram)
  const linked=sketchFiles.find(item=>item.id===program)
  const canCode=allowedRecord('code')
  const canCompile=view.simulatorCompiler&&canCode
  const [firmware,setFirmware]=useState(()=>canCompile&&program?'linked':'demo')
  const edited=circuit.parts.find(part=>part.id===selected)
  const locked=archived||active||action.busy
  const wireSet=new Set(circuit.wires.flat())
  const hardware=edited&&hardwareParts[edited.type]
  const normalize=text=>text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'')
  const query=normalize(search)
  const items=[...standardParts,...catalog].filter(item=>(group==='all'||(item.category||'basic')===group)&&
    normalize(item.name||item.part.name).includes(query))

  useEffect(()=>{
    if(dirty||active||action.busy||record.version<=version)return
    setCircuit(record.data.simulation||blankCircuit('uno'))
    setProgram(recordProgram)
    setFirmware(canCompile&&recordProgram?'linked':'demo')
    setVersion(record.version)
    setSelected('')
    setFirst('')
    setTarget('')
    setState(null)
  },[record,recordProgram,version,dirty,active,action.busy,canCompile])
  useEffect(()=>()=>worker.current?.terminate(),[])
  useEffect(()=>{if(serialView.current)serialView.current.scrollTop=serialView.current.scrollHeight},[serial])
  function stop(){
    worker.current?.terminate()
    worker.current=null
    setActive(false)
  }
  function update(next){
    setCircuit(next)
    setDirty(true)
    onDirty(true)
  }
  function wire(id){
    if(id===first){setFirst('');return}
    if(!first){setFirst(id);return}
    if(circuit.wires.length>=120){action.setError('Die Schaltung kann bis zu 120 Leitungen enthalten.');return}
    if(!circuit.wires.some(pair=>pair.includes(first)&&pair.includes(id)))update({...circuit,wires:[...circuit.wires,[first,id]]})
    setFirst('')
    setTarget('')
  }
  function addPart(template){
    const id=Array.from(crypto.getRandomValues(new Uint8Array(12)),byte=>byte.toString(16).padStart(2,'0')).join('')
    const positions=Array.from({length:10},(_,i)=>[i%2===0?552:654,55+Math.floor(i/2)*76])
    const [x,y]=positions.find(([x,y])=>circuit.parts.every(part=>Math.abs(part.x-x)>75||Math.abs(part.y-y)>70))
      ??positions[circuit.parts.length%positions.length]
    update({...circuit,parts:[...circuit.parts,{...template,id,x,y}]})
    setSelected(id)
  }
  function modifyPart(id,changes){
    const next={...circuit,parts:circuit.parts.map(part=>part.id===id?{...part,...changes}:part)}
    if(active&&Object.hasOwn(changes,'value')){
      worker.current?.postMessage({type:'adjust',id,value:changes.value})
    }
    if(archived){setCircuit(next);return}
    update(next)
  }
  function movePart(id,x,y){
    if(Object.hasOwn(surfaceOrigins,id)){
      update({...circuit,layout:{...circuit.layout,[id]:{x,y}}})
    }else modifyPart(id,{x,y})
  }
  function removePart(){
    update({...circuit,parts:circuit.parts.filter(part=>part.id!==selected),
      wires:circuit.wires.filter(pair=>pair.every(endpoint=>!endpoint.startsWith(selected+':')))})
    if(first.startsWith(selected+':'))setFirst('')
    setTarget('')
    setSelected('')
  }
  function start(){
    action.run(async()=>{
      const model=cleanCircuit(circuit)
      const hex=firmware==='demo'?defaultHex:firmware==='upload'?uploaded?.hex:
        (await api('/projects/'+view.project.id+'/simulation/compile',{method:'POST',body:{file:linked?.id}})).hex
      if(!hex)throw Error('Wähle zuerst eine HEX-Datei.')
      setSerial('')
      setState(null)
      const next=new Worker(new URL('./circuit.worker.js',import.meta.url),{type:'module'})
      worker.current=next
      next.onmessage=({data})=>{
        if(data.type==='error'){action.setError(data.message);stop();return}
        setState(data.state)
        if(data.serial)setSerial(previous=>(previous+data.serial).slice(-serialMax))
        if(data.state.shorted){action.setError('Spannungskonflikt. Prüfe die Versorgungsleitungen und die Ausgangspins.');stop()}
      }
      next.onerror=()=>{action.setError('Der Simulator konnte nicht gestartet werden.');stop()}
      const simulation={...model,parts:model.parts.map(({sprite,pinPositions,...part})=>part)}
      next.postMessage({type:'start',hex,circuit:simulation})
      setActive(true)
    })
  }
  async function store(nextProgram=linked?.id??''){
    await save('sensor',{...record.data,program:nextProgram,simulation:cleanCircuit(circuit)},{...record,version})
    setVersion(version+1)
    setDirty(false)
    onDirty(false)
    notify('Schaltung gespeichert.')
  }
  const endpointOptions=[['','Anschluss wählen'],...endpointIds(circuit).map(id=>[id,endpointLabel(circuit,id)])]
  async function createSketch(){
    const file=await api('/projects/'+view.project.id+'/simulation/sketch',{method:'POST',body:{
      circuit:record.id,version,simulation:cleanCircuit(circuit)
    }})
    setProgram(file.id)
    setVersion(version+1)
    setDirty(false)
    onDirty(false)
    if(canCompile)setFirmware('linked')
    await refresh()
    notify('Sketch angelegt und mit der Schaltung verknüpft.')
  }
  return <div className="form circuit-lab">
      <div className="toolbar sim-toolbar">
        <Field label="Board" value={circuit.board} options={Object.entries(boardNames)} disabled={locked} onChange={board=>{
          if((circuit.parts.length||circuit.wires.length)&&!window.confirm('Für das andere Board eine leere Verdrahtung öffnen?'))return
          update(blankCircuit(board))
          setFirst('')
          setTarget('')
          setSelected('')
          setState(null)
          setSerial('')
        }}/>
        <span className="muted small">{circuit.parts.length} Bauteile · {circuit.wires.length} Leitungen</span>
        <button type="button" className="btn" onClick={()=>{
          codePanel.current?.scrollIntoView({block:'nearest'})
          codePanel.current?.focus({preventScroll:true})
        }}><CodeXml size={16}/> Zum Code</button>
        <button className="btn primary" disabled={locked||!dirty} onClick={()=>action.run(()=>store())}><Save size={16}/> Schaltung speichern</button>
      </div>
      <div className="sim-workbench">
        <div className="form sim-board-area">
          <div className="row spread"><h2>Steckbrett</h2><span className="muted small">{first?'Zweiten Kontakt auswählen':'Zwei Kontakte antippen, um ein Kabel zu ziehen'}</span></div>
          <CircuitBoard circuit={circuit} selected={selected} first={first} wired={wireSet} onPin={wire} onSelect={setSelected}
            onMove={movePart} leds={state?.leds??[]} locked={locked}/>
        </div>
        <section className="form sim-library panel">
          <h3><Cpu size={17}/> Bauteile und Sensoren</h3>
          <Field label="Bauteilgruppe" value={group} onChange={setGroup}
            options={[[ 'all','Alle'],['basic','Grundbauteile und eigene Vorlagen'],...Object.entries(hardwareGroups)]}/>
          <Field label="Bauteile suchen" type="search" value={search} onChange={setSearch} placeholder="Name eingeben …"/>
          {items.length?<CatalogPartList items={items} action={item=><IconButton icon={Plus} label={(item.name||item.part.name)+' hinzufügen'}
            disabled={locked||circuit.parts.length>=24} onClick={()=>addPart(item.part)}/>}/>:<p className="muted">Keine passenden Bauteile.</p>}
        </section>
      </div>
      <div className="sim-controls">
        <section className="form">
          <h3><Cable size={17}/> Verdrahtung</h3>
          <p className="muted small">Tippe zwei Kontakte an. A–E und F–J sind je Reihe verbunden. Die beiden Versorgungsschienen sind längs verbunden.</p>
          {!archived&&<>
            <div className="actions sim-wire-select">
              <Field label="Erster Anschluss" options={endpointOptions} value={first} onChange={setFirst} disabled={locked}/>
              <Field label="Zweiter Anschluss" options={endpointOptions} value={target} onChange={setTarget} disabled={locked}/>
              <button className="btn" onClick={()=>wire(target)} disabled={locked||!first||!target||target===first}>Verbinden</button>
            </div>
            {first&&<p role="status" className="muted small">Gewählt: {endpointLabel(circuit,first)} <button className="text-button" disabled={locked} onClick={()=>setFirst('')}>Abbrechen</button></p>}
          </>}
          {circuit.wires.length>0&&<details className="task-details"><summary>Leitungen ({circuit.wires.length})</summary>
            <ul className="sim-wires">{circuit.wires.map((wire,index)=><li key={wire.join('/')}>
              <span>{wire.map(id=>endpointLabel(circuit,id)).join(' → ')}</span>
              {!archived&&<IconButton icon={Trash2} label={'Leitung '+(index+1)+' entfernen'} disabled={locked} onClick={()=>update({...circuit,wires:circuit.wires.filter((_,i)=>i!==index)})}/>}
            </li>)}</ul>
          </details>}
        </section>
        <section className="form">
          <h3><Cpu size={17}/> Bauteil im Aufbau</h3>
          <Field label="Bauteil bearbeiten" value={selected} options={[[ '','Bauteil auswählen'],...circuit.parts.map((part,i)=>[part.id,(part.name||parts[part.type].name)+' · '+(i+1)])]} onChange={setSelected}/>
          {edited&&<>
            {hardware&&<>
              <p className="muted small">Anschlüsse · {pinsFor(edited).join(', ')}</p>
              <span className="badge">{hardware.model&&circuit.board==='uno'?'Uno-Simulation':'Verdrahtung'}</span>
              {hardware.model==='ultrasound'&&<p className="muted small">5-V-Variante. Bei einem realen ESP32 benötigt Echo eine Pegelanpassung auf 3,3 V.</p>}
              {circuit.board==='uno'&&hardware.model==='digital'&&<Field label="Ausgang HIGH" type="checkbox" value={edited.value>=0.5}
                onChange={checked=>modifyPart(selected,{value:Number(checked)})}/>}
              {circuit.board==='uno'&&['ultrasound','onewire','analog','dual'].includes(hardware.model)&&<Field
                label={hardware.model==='ultrasound'?'Entfernung (cm)':hardware.model==='onewire'?'Temperatur (°C)':'Ausgangsspannung (V)'}
                type="number" step="any" value={edited.value}
                min={hardware.model==='ultrasound'?2:hardware.model==='onewire'?-55:0}
                max={hardware.model==='ultrasound'?400:hardware.model==='onewire'?125:5}
                onChange={value=>{
                  const min=hardware.model==='ultrasound'?2:hardware.model==='onewire'?-55:0
                  const max=hardware.model==='ultrasound'?400:hardware.model==='onewire'?125:5
                  modifyPart(selected,{value:Math.max(min,Math.min(max,Number(value)))})
                }}/>}
            </>}
            {edited.type==='sensor'&&<>
              <p className="muted small">{interfaces[edited.protocol].name} · {interfaces[edited.protocol][circuit.board]}</p>
              {edited.protocol==='onewire'&&<Field label="Temperatur (°C)" type="number" min={-55} max={125} step="0.0625" value={edited.value}
                onChange={value=>modifyPart(selected,{value:Math.max(-55,Math.min(125,Number(value)))})}/>}
              {edited.protocol==='i2c'&&<span className="badge">Adresse 0x{edited.address.toString(16).toUpperCase()} · Register {edited.register}</span>}
              {edited.protocol==='spi'&&<span className="badge">Modus 0 · Register {edited.register}</span>}
            </>}
            {edited.type==='ldr'&&<label className="field"><span>Lichtstärke (relativ) · {edited.value} %</span>
              <input aria-label="Lichtstärke" type="range" min="0" max="100" value={edited.value} onChange={event=>modifyPart(selected,{value:Number(event.target.value)})}/>
            </label>}
            {edited.type==='resistor'&&<Field label="Widerstand (Ω)" type="number" min={1} max={1e8} disabled={locked} value={edited.value}
              onChange={value=>modifyPart(selected,{value:Number(value)})}/>}
            {(edited.type==='button'||edited.type==='sensor'&&edited.protocol==='gpio')&&<Field type="checkbox" label={edited.type==='button'?'Taster geschlossen':'Ausgang HIGH'}
              value={edited.value!==0} onChange={checked=>modifyPart(selected,{value:Number(checked)})}/>}
            {edited.type==='sensor'&&['analog','i2c','spi'].includes(edited.protocol)&&<Field label={edited.protocol==='analog'?'Ausgangsspannung (V)':'Messwert (0–65535)'}
              value={edited.value} type="number" min={0} max={edited.protocol==='analog'?circuitVoltage(circuit.board):65535}
              step={edited.protocol==='analog'?'0.01':'1'} onChange={value=>modifyPart(selected,{value:Math.max(0,Math.min(edited.protocol==='analog'?circuitVoltage(circuit.board):65535,Number(value)))})}/>}
            {!archived&&<button className="btn danger" disabled={locked} onClick={removePart}>Bauteil entfernen</button>}
          </>}
        </section>
      </div>
      <section className="form sim-console" ref={codePanel} tabIndex={-1} aria-label="Code und Simulation">
        <h3>Code und Simulation</h3>
        {canCode&&<div className="actions sim-program">
          <Field label="Arduino-Sketch der Schaltung" value={linked?.id||''} disabled={locked}
            options={[[ '','Sketch auswählen'],...sketchFiles.map(item=>[item.id,item.data.title])]}
            onChange={id=>{setProgram(id);setDirty(true);onDirty(true);if(canCompile)setFirmware(id?'linked':'demo')}}/>
          {!archived&&<button className="btn" disabled={locked} onClick={()=>action.run(createSketch)}>Neuen Sketch anlegen</button>}
          {linked&&<button className="btn" disabled={active||action.busy} onClick={()=>action.run(async()=>{
            if(dirty)await store()
            edit('code',linked)
          })}>Sketch in Code-IDE öffnen</button>}
        </div>}
        {linked&&canCode&&<details className="task-details"><summary>Sketch ansehen</summary><pre className="sim-code-preview">{linked.data.content}</pre></details>}
        {circuit.board==='uno'?<>
        <div className="actions">
          <Field label="Programm für die Simulation" value={firmware} disabled={active||action.busy}
            options={[[ 'demo','Uno-Lichtvorlage'],['upload','Eigene HEX-Datei'],...(canCompile&&linked?[[ 'linked','Verknüpfter Sketch']]:[])]}
            onChange={setFirmware}/>
          {active?<button className="btn" onClick={stop}><Square size={16}/> Stoppen</button>:
            <button className="btn primary" disabled={action.busy||firmware==='upload'&&!uploaded||firmware==='linked'&&!linked} onClick={start}><Play size={16}/> {action.busy?'Bitte warten …':'Simulation starten'}</button>}
        </div>
        {canCode&&linked&&!canCompile&&<p className="muted small">Für den verknüpften Sketch kannst du eine kompilierte HEX-Datei laden. Das direkte Kompilieren ist auf diesem Server deaktiviert.</p>}
        {firmware==='upload'&&<label className="btn upload-label">Uno-HEX laden<input type="file" accept=".hex" disabled={active||action.busy} onChange={event=>{
          const file=event.target.files[0]
          if(file)action.run(async()=>{
            setUploaded(null)
            if(file.size>200000)throw Error('Die HEX-Datei ist zu groß.')
            setUploaded({name:file.name,hex:await file.text()})
          })
        }}/></label>}
        {firmware==='upload'&&uploaded&&<span className="muted small">{uploaded.name}</span>}
        <div className="row spread"><label htmlFor="sim-serial">Serieller Monitor</label><span className="badge">A0: {state?.a0==null?'—':state.a0.toLocaleString('de-DE',{maximumFractionDigits:2})+' V'}</span></div>
        <textarea id="sim-serial" className="sim-serial" ref={serialView} readOnly value={serial} placeholder="Hier erscheint die Ausgabe des laufenden Sketches." rows={6}/>
        <div className="actions"><button className="btn" disabled={!serial} onClick={()=>download('simulation.csv',serial,'text/csv')}><Download size={16}/> Serielle Ausgabe laden</button></div>
        </>:<p className="message">ESP32-Aufbauten lassen sich speichern und verdrahten. Die Firmware-Simulation läuft auf dem Arduino Uno.</p>}
      </section>
      {action.error&&<p className="error" role="alert">{action.error}</p>}
  </div>
}
