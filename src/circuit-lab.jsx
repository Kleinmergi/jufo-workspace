import React,{useEffect,useRef,useState} from 'react'
import { Cable,Cpu,Download,Play,Plus,Save,Square,Trash2 } from 'lucide-react'
import { api,download,Field,IconButton,Modal,useAsync } from './shared'
import { blankCircuit,circuitVoltage,cleanCircuit,endpointIds,interfaces,lightCircuit,parts } from '../server/circuit-schema.mjs'
import { CircuitBoard,boardNames,endpointLabel } from './circuit-board'
import { SensorSpriteEditor } from './sensor-sprite-editor'
import defaultHex from './unolicht.hex?raw'

const partOptions=Object.entries(parts).map(([id,part])=>[id,part.name])
const protocolOptions=Object.entries(interfaces).map(([id,protocol])=>[id,protocol.name])
const serialMax=16000
export function CircuitLab({view,record,save,edit,notify,allowedRecord,close}){
  const archived=view.project.data.archived
  const [circuit,setCircuit]=useState(()=>record.data.simulation||blankCircuit('uno'))
  const [version,setVersion]=useState(record.version)
  const [selected,setSelected]=useState('')
  const [partType,setPartType]=useState('ldr')
  const [modelId,setModelId]=useState('')
  const [first,setFirst]=useState('')
  const [target,setTarget]=useState('')
  const [serial,setSerial]=useState('')
  const [state,setState]=useState(null)
  const [active,setActive]=useState(false)
  const [dirty,setDirty]=useState(false)
  const [uploaded,setUploaded]=useState(null)
  const worker=useRef(null)
  const serialView=useRef(null)
  const action=useAsync()
  const sketchFiles=view.records.filter(item=>item.type==='code'&&/\.ino$/i.test(item.data.title))
  const linked=sketchFiles.find(item=>record.data.links?.includes(item.id))
  const [firmware,setFirmware]=useState(()=>linked&&(view.simulatorCompiler&&allowedRecord('code'))?linked.id:'demo')
  const edited=circuit.parts.find(part=>part.id===selected)
  const locked=archived||active||action.busy
  const canCompile=view.simulatorCompiler&&allowedRecord('code')
  const wireSet=new Set(circuit.wires.flat())
  const models=view.records.filter(item=>item.type==='sensor'&&item.id!==record.id).flatMap(item=>
    (item.data.simulation?.parts||[]).filter(part=>part.type==='sensor').map(part=>({id:item.id+'/'+part.id,label:part.name+' · '+item.data.title,part})))
  const model=models.find(item=>item.id===modelId)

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
  }
  function clear(next){
    stop()
    update(next)
    setFirst('')
    setTarget('')
    setSelected('')
    setState(null)
    setSerial('')
    setFirmware('demo')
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
    const position=circuit.parts.length%10
    const defaults=partType==='sensor'?{protocol:'analog',name:'Eigener Sensor',unit:'',address:64,register:0}:{}
    update({...circuit,parts:[...circuit.parts,{type:partType,value:parts[partType].value,...defaults,...template,id,
      x:position%2===0?557:650,y:65+Math.floor(position/2)*66
    }]})
    setSelected(id)
  }
  function modifyPart(id,changes){
    const next={...circuit,parts:circuit.parts.map(part=>part.id===id?{...part,...changes}:part)}
    if(changes.protocol){
      const part=next.parts.find(item=>item.id===id)
      const pins=interfaces[changes.protocol].pins
      if(part.pinPositions)part.pinPositions=Object.fromEntries(Object.entries(part.pinPositions).filter(([pin])=>pins.includes(pin)))
      const endpoints=new Set(endpointIds(next))
      next.wires=next.wires.filter(pair=>pair.every(endpoint=>endpoints.has(endpoint)))
      if(first.startsWith(id+':'))setFirst('')
      setTarget('')
    }
    if(active&&Object.hasOwn(changes,'value')){
      worker.current?.postMessage({type:'adjust',id,value:changes.value})
    }
    if(archived){setCircuit(next);return}
    update(next)
  }
  function changeSprite(id,change){
    setCircuit(previous=>({...previous,parts:previous.parts.map(part=>part.id===id?{...part,...change(part)}:part)}))
    setDirty(true)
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
        (await api('/projects/'+view.project.id+'/simulation/compile',{method:'POST',body:{file:firmware}})).hex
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
  async function store(){
    await save('sensor',{...record.data,simulation:cleanCircuit(circuit)},{...record,version})
    setVersion(version+1)
    setDirty(false)
    notify('Schaltung gespeichert.')
  }
  const endpointOptions=[['','Anschluss wählen'],...endpointIds(circuit).map(id=>[id,endpointLabel(circuit,id)])]
  const openWorkshop=()=>{
    if(dirty&&!window.confirm('Schaltung mit ungespeicherten Änderungen schließen?'))return
    close()
  }
  return <Modal title={'Schaltung · '+record.data.title} module="sensor" wide close={openWorkshop}>
    <div className="form circuit-lab">
      <div className="toolbar sim-toolbar">
        <Field label="Board" value={circuit.board} options={Object.entries(boardNames)} disabled={locked} onChange={board=>{
          if((circuit.parts.length||circuit.wires.length)&&!window.confirm('Für das andere Board eine leere Schaltung öffnen?'))return
          clear(blankCircuit(board))
        }}/>
        <div className="actions">
          {!archived&&<button className="btn" disabled={locked} onClick={()=>{
            if(!(circuit.parts.length||circuit.wires.length)||window.confirm('Aktuelle Schaltung durch die Lichtvorlage ersetzen?'))clear(lightCircuit())
          }}>Uno-Lichtvorlage</button>}
          <button className="btn primary" disabled={archived||active||action.busy||!dirty} onClick={()=>action.run(store)}><Save size={16}/> Schaltung speichern</button>
        </div>
      </div>
      <CircuitBoard circuit={circuit} selected={selected} first={first} wired={wireSet} onPin={wire} onSelect={setSelected}
        onMove={(id,x,y)=>modifyPart(id,{x,y})} leds={state?.leds??[]} locked={locked}/>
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
          <h3><Cpu size={17}/> Bauteile</h3>
          {!archived&&<div className="actions">
            <Field label="Bauteiltyp" value={partType} options={partOptions} onChange={setPartType} disabled={locked}/>
            <button className="btn" disabled={locked||circuit.parts.length>=24} onClick={()=>addPart()}><Plus size={16}/> Bauteil hinzufügen</button>
          </div>}
          {!archived&&models.length>0&&<div className="actions">
            <Field label="Sensor aus anderem Projektaufbau" options={[[ '','Sensor auswählen'],...models.map(model=>[model.id,model.label])]}
              value={modelId} onChange={setModelId} disabled={locked}/>
            <button className="btn" disabled={locked||!model||circuit.parts.length>=24} onClick={()=>addPart(model.part)}>Sensor kopieren</button>
          </div>}
          <Field label="Bauteil bearbeiten" value={selected} options={[[ '','Bauteil auswählen'],...circuit.parts.map((part,i)=>[part.id,(part.name||parts[part.type].name)+' · '+(i+1)])]} onChange={setSelected}/>
          {edited&&<>
            {edited.type==='sensor'&&<>
              <Field label="Sensorname" value={edited.name} maxLength={65} disabled={locked} onChange={name=>modifyPart(selected,{name})}/>
              <Field label="Schnittstelle" options={protocolOptions} value={edited.protocol} disabled={locked}
                onChange={protocol=>modifyPart(selected,{protocol,value:protocol==='onewire'?22:0})}/>
              <p className="muted small">{interfaces[edited.protocol][circuit.board]}. {interfaces[edited.protocol].simulated&&circuit.board==='uno'?'Verhaltensmodell verfügbar.':'Verdrahtungsvorlage.'}</p>
              {edited.protocol==='onewire'&&<>
                <p className="muted small">DS18B20-kompatibles Modell. Ein Sensor pro DQ-Leitung. Nutze VCC und GND sowie einen Pull-up von DQ nach VCC (z. B. 4,7 kΩ).</p>
                <Field label="Temperatur (°C)" type="number" min={-55} max={125} step="0.0625" value={edited.value}
                  onChange={value=>modifyPart(selected,{value:Math.max(-55,Math.min(125,Number(value)))})}/>
              </>}
              {['i2c','spi'].includes(edited.protocol)&&<>
                {edited.protocol==='i2c'&&<Field label="I²C-Adresse (dezimal)" type="number" min={8} max={119} value={edited.address}
                  disabled={locked} onChange={value=>modifyPart(selected,{address:Number(value)})}/>}
                <Field label="Startregister (dezimal)" type="number" min={0} max={255} value={edited.register}
                  disabled={locked} onChange={value=>modifyPart(selected,{register:Number(value)})}/>
                <p className="muted small">{edited.protocol==='i2c'?'Registeradresse schreiben und zwei Bytes lesen.':'SPI-Modus 0: CS aktiv LOW, Registeradresse senden, dann zwei Bytes lesen.'} Das höhere Byte kommt zuerst.</p>
              </>}
              <Field label="Messgröße / Einheit (optional)" value={edited.unit} maxLength={24} disabled={locked} onChange={unit=>modifyPart(selected,{unit})}/>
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
            <SensorSpriteEditor key={edited.id} part={edited} locked={locked} change={change=>changeSprite(edited.id,change)}/>
            {!archived&&<button className="btn danger" disabled={locked} onClick={removePart}>Bauteil entfernen</button>}
          </>}
        </section>
      </div>
      {circuit.board==='uno'?<section className="form sim-console">
        <h3>Arduino Uno simulieren</h3>
        <div className="actions">
          <Field label="Programm" value={firmware} disabled={active||action.busy}
            options={[[ 'demo','Uno-Lichtvorlage'],['upload','Eigene HEX-Datei'],...(canCompile?sketchFiles.map(item=>[item.id,item.data.title]):[])]}
            onChange={setFirmware}/>
          {active?<button className="btn" onClick={stop}><Square size={16}/> Stoppen</button>:
            <button className="btn primary" disabled={action.busy||firmware==='upload'&&!uploaded} onClick={start}><Play size={16}/> {action.busy?'Kompiliert …':'Simulation starten'}</button>}
          {linked&&allowedRecord('code')&&<button className="btn" disabled={active||action.busy} onClick={()=>{
            if(!dirty||window.confirm('Schaltung mit ungespeicherten Änderungen schließen?')){close();edit('code',linked)}
          }}>Sketch in Code-IDE öffnen</button>}
        </div>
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
      </section>:<p className="message">ESP32-Aufbauten lassen sich speichern und verdrahten. Die Firmware-Simulation läuft in dieser Version auf dem Arduino Uno.</p>}
      {action.error&&<p className="error" role="alert">{action.error}</p>}
    </div>
  </Modal>
}
