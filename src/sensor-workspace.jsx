import React,{useEffect,useState} from 'react'
import { BookOpen, CodeXml, Cpu } from 'lucide-react'
import { blankCircuit,lightCircuit } from '../server/circuit-schema.mjs'
import { sensorTemplate,standardSensors } from '../server/sensor-templates.mjs'
import { api,Empty,Field,Heading,Modal,NewButton,useAsync } from './shared'
import { CircuitLab } from './circuit-lab'
import { SensorCatalog } from './sensor-catalog'
import { boardNames } from './circuit-board'

export function SensorWorkspace({view,user,create,save,edit,notify,allowedRecord,remove,refresh,openNotes,selected,onSelect}){
  const [sharedCatalog,setSharedCatalog]=useState([])
  const [library,setLibrary]=useState(false)
  const [draft,setDraft]=useState(null)
  const [dirty,setDirty]=useState(false)
  const action=useAsync()
  const archived=view.project.data.archived
  const manage=user.role!=='student'
  const circuits=view.records.filter(record=>record.type==='sensor')
  const active=circuits.find(record=>record.id===selected)||circuits[0]
  const projectCatalog=view.records.filter(record=>record.type==='sensorPreset').map(record=>({id:record.id,part:record.data.part}))
  const loadCatalog=()=>api('/projects/'+view.project.id+'/sensor-catalog').then(result=>setSharedCatalog(result.shared))
  useEffect(()=>{action.run(loadCatalog)},[view.project.id])
  function canLeave(){
    return !dirty||window.confirm('Schaltung mit ungespeicherten Änderungen wechseln?')
  }
  function openNew(){
    if(canLeave())setDraft({title:'',board:'uno',sensor:''})
  }
  async function add(){
    const light=draft.board==='light'
    const board=light?'uno':draft.board
    const sensor=light?'ldr':draft.sensor
    const template=sensor?sensorTemplate(board,sensor):null
    const simulation=light?lightCircuit():blankCircuit(board)
    const title=draft.title.trim()||(light?'Uno-Lichtmessung':template?.data.title||'Neue Schaltung')
    const data={...template?.data,title,simulation}
    const record=template&&allowedRecord('code')
      ?await save('sensor',data,null,{board,sensor})
      :await create('sensor',data)
    onSelect(record.id)
    setDirty(false)
    setDraft(null)
  }
  return <>
    <Heading title="Sensorlabor" subtitle="Schaltungen bauen, Sensoren anschließen und Sketches testen." icon={Cpu}
      actions={<>
        {manage&&<button className="btn" onClick={()=>{action.run(loadCatalog);setLibrary(true)}}><BookOpen size={16}/> Sensorbibliothek</button>}
        {!archived&&<NewButton onClick={openNew}>Schaltung</NewButton>}
      </>}/>
    {action.error&&!draft&&<p role="alert" className="error">{action.error}</p>}
    {active?<div className="sensor-workspace">
      <div className="toolbar sensor-workspace-bar">
        <Field label="Schaltung" options={circuits.map(record=>[record.id,record.data.title])} value={active.id} onChange={id=>{
          if(canLeave()){setDirty(false);onSelect(id)}
        }}/>
        <div className="actions">
          <button className="btn" onClick={()=>openNotes(active)}>{archived?'Aufbau ansehen':'Aufbau und Notizen'}</button>
          {!archived&&<button className="btn danger" onClick={()=>{
            if(window.confirm('„'+active.data.title+'“ mit seiner Verdrahtung löschen?'))action.run(async()=>{
              await remove(active);setDirty(false);onSelect('')
            })
          }}>Schaltung löschen</button>}
        </div>
      </div>
      <CircuitLab key={active.id} view={view} record={active} save={save} refresh={refresh} edit={edit} notify={notify}
        allowedRecord={allowedRecord} catalog={[...sharedCatalog,...projectCatalog]} onDirty={setDirty}/>
    </div>:<Empty icon={CodeXml}>Erstellt eine Schaltung oder startet mit dem fertigen Uno-Lichtaufbau.</Empty>}
    {library&&manage&&<SensorCatalog projectId={view.project.id} archived={archived} close={()=>{setLibrary(false);action.run(loadCatalog)}} refresh={refresh}/>}
    {draft&&<Modal title="Schaltung anlegen" close={()=>setDraft(null)} module="sensor"><form className="form" onSubmit={event=>{event.preventDefault();action.run(add)}}>
      <Field label="Name der Schaltung" value={draft.title} onChange={title=>setDraft({...draft,title})} maxLength={120}/>
      <Field label="Aufbau" options={[...Object.entries(boardNames),['light','Uno-Lichtmessung mit Fotowiderstand']]} value={draft.board}
        onChange={board=>setDraft({...draft,board})}/>
      {draft.board!=='light'&&<details className="task-details">
        <summary>Anschlussnotizen und Beispielcode für Hardware</summary>
        <div className="form">
          <Field label="Hardware-Vorlage" options={[[ '','Keine'],...standardSensors.filter(([id])=>id!=='blank')]}
            value={draft.sensor} onChange={sensor=>setDraft({...draft,sensor})}/>
          <p className="muted small">Legt Anschlussnotizen und bei aktiver Code-IDE einen Sketch an. Das Steckbrett bleibt frei zum Verdrahten.</p>
        </div>
      </details>}
      {action.error&&<p role="alert" className="error">{action.error}</p>}
      <button className="btn primary" disabled={action.busy}>Schaltung anlegen</button>
    </form></Modal>}
  </>
}
