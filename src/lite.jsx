import { DeleteMeasurement, MeasurementField } from './measurement-fields'
import React,{useState} from 'react'
import { ProjectPhaseCards } from './project-phases'
import { ArrowRight, BookOpen, Check, ChartNoAxesCombined, ListTodo, Plus } from 'lucide-react'
import { Empty, Field, Heading, Modal, ModuleIcon, NewButton, Panel, TaskCheck, inOrder, isDone, pretty, today, useAsync } from './shared'

const tools=[
  {id:'tasks',type:'task',label:'Aufgaben',action:'Neue Aufgabe'},
  {id:'calendar',type:'event',label:'Termine',action:'Neuer Termin'},
  {id:'dataset',type:'dataset',label:'Messdaten',action:'Messwert erfassen'},
  {id:'journal',type:'journal',label:'Notizen',action:'Neue Notiz'}
]
export const liteModules=['overview',...tools.map(tool=>tool.id)]

export function LiteHome({view,user,can,go,edit,patch}){
  const {project,records}=view
  const archived=project.data.archived
  const modules=tools.filter(tool=>can(tool.id))
  const ownTasks=records.filter(r=>r.type==='task'&&!isDone(r)&&r.data.assignees?.includes(user.id)).sort(inOrder('end')).slice(0,4)
  const title=project.data.shortTitle||project.data.title
  return <div className="lite-home">
    <Heading title={title}/>
    <ProjectPhaseCards can={can} go={go}/>
    {modules.length?<div className="lite-shortcuts" aria-label="Schnellerfassung">{modules.map(tool=>
      <section className="lite-shortcut" key={tool.id}>
        <button type="button" className="lite-tool-link text-button" onClick={()=>go(tool.id)}>
          <ModuleIcon module={tool.id} size={21}/><span>{tool.label}</span><ArrowRight size={16}/>
        </button>
        {!archived&&<button type="button" className="btn" onClick={()=>tool.id==='dataset'?go('dataset'):edit(tool.type)}>
          <Plus size={15}/>{tool.action}
        </button>}
      </section>
    )}</div>:<Empty>Für dieses Projekt ist in Lite kein Erfassungsbereich eingeblendet.</Empty>}
    {can('tasks')&&ownTasks.length>0&&<Panel title="Meine nächsten Aufgaben" icon={ListTodo} extra="lite-panel">
      {ownTasks.map(item=><TaskCheck key={item.id} item={item} patch={patch} edit={edit} archived={archived}/>)}
    </Panel>}
  </div>
}

export function LiteTasks({view,edit,patch}){
  const archived=view.project.data.archived
  const tasks=view.records.filter(r=>r.type==='task').sort(inOrder('end'))
  const open=tasks.filter(item=>!isDone(item)), done=tasks.filter(isDone)
  const row=item=><TaskCheck key={item.id} item={item} patch={patch} edit={edit} archived={archived}/>
  return <>
    <Heading title="Aufgaben" actions={<NewButton disabled={archived} onClick={()=>edit('task')}>Aufgabe</NewButton>}/>
    <Panel title="Offen" icon={ListTodo} extra="lite-panel">{open.length?open.map(row):<Empty>Keine offenen Aufgaben.</Empty>}</Panel>
    {done.length>0&&<details className="panel lite-disclosure"><summary><Check size={18}/> Erledigt ({done.length})</summary>{done.map(row)}</details>}
  </>
}

export function LiteNotes({view,edit}){
  const archive=view.project.data.archived
  const notes=view.records.filter(record=>record.type==='journal').sort((a,b)=>(b.data.date||'').localeCompare(a.data.date||'')||b.created.localeCompare(a.created))
  return <>
    <Heading title="Notizen" actions={<NewButton disabled={archive} onClick={()=>edit('journal')}>Notiz</NewButton>}/>
    {notes.length?<div className="panel lite-panel">{notes.map(note=><button key={note.id} type="button" className="lite-record text-button" onClick={()=>edit('journal',note)}>
      <BookOpen size={18}/><span>{note.data.title}<small>{pretty(note.data.date||note.created)}</small></span><ArrowRight size={16}/>
    </button>)}</div>:<Empty>Hier erscheinen eure Notizen.</Empty>}
  </>
}

const limit=5000
const columnLabel=column=>column.unit?column.name+' ('+column.unit+')':column.name
const emptyRow=columns=>columns.map(()=>'')

export function LiteMeasurements({view,edit,remove,notify}){
  const archived=view.project.data.archived
  const series=view.records.filter(r=>r.type==='dataset').sort(inOrder('title'))
  return <>
    <Heading title="Messdaten" subtitle="Wähle eine Messreihe, um Werte einzutragen." actions={<NewButton disabled={archived} onClick={()=>edit('dataset')}>Messreihe</NewButton>}/>
    {series.length?<div className="panel lite-panel">{series.map(record=><div className="row" key={record.id}><button type="button" className="lite-record text-button" onClick={()=>edit('dataset',record)}>
      <ChartNoAxesCombined size={18}/><span>{record.data.title}<small>{record.data.rows.length} {record.data.rows.length===1?'Messung':'Messungen'}</small></span><ArrowRight size={16}/>
    </button>{!archived&&<DeleteMeasurement record={record} remove={remove} notify={notify}/>}</div>)}</div>:<Empty>Hier erscheinen eure Messreihen.</Empty>}
  </>
}

export function LiteDatasetEditor({model,view,save,close}){
  const record=model.record
  const archived=view.project.data.archived
  const [name,setName]=useState(record?.data.title||'')
  const [columns,setColumns]=useState(record?.data.columns||[{name:'Messung',unit:''},{name:'Messwert',unit:''}])
  const rows=record?.data.rows||[]
  const canAppend=rows.length<limit
  const [index,setIndex]=useState(archived||!canAppend?Math.max(0,rows.length-1):rows.length)
  const [values,setValues]=useState(()=>rows[index]||emptyRow(columns))
  const action=useAsync()
  const editing=index<rows.length
  const busy=archived||action.busy
  function selectRow(next){
    setIndex(next)
    setValues(rows[next]||emptyRow(columns))
  }
  function setColumn(column,key,value){
    setColumns(old=>old.map((item,i)=>i===column?{...item,[key]:value}:item))
  }
  function setValue(column,value){
    setValues(old=>columns.map((_,i)=>i===column?value:(old[i]||'')))
  }
  async function submit(){
    if(busy)return
    if(!values.some(v=>v.trim()))throw new Error('Gib mindestens einen Messwert ein.')
    if(!editing&&!canAppend)throw new Error('Diese Reihe hat bereits 5.000 Zeilen.')
    const row=columns.map((_,i)=>values[i]||'')
    const nextRows=editing?rows.map((item,i)=>i===index?row:item):[...rows,row]
    await save('dataset',{...record?.data,title:name,columns,rows:nextRows},record)
    close()
  }
  return <Modal module="dataset" title={record?'Messwert erfassen':'Messreihe anlegen'} close={close}>
    <form className="form lite-entry-form" onSubmit={event=>{event.preventDefault();action.run(submit)}}>
      {record?<p className="lite-series-name"><strong>{name}</strong></p>:<>
        <Field label="Titel" value={name} onChange={setName} required disabled={busy}/>
        <fieldset className="lite-fields"><legend>Spalten und Einheiten</legend>{columns.map((column,i)=>
          <div className="lite-column-fields" key={i}>
            <Field label={'Name der Spalte '+(i+1)} value={column.name} onChange={value=>setColumn(i,'name',value)} required disabled={busy}/>
            <Field label={'Einheit '+(i+1)} value={column.unit} onChange={value=>setColumn(i,'unit',value)} disabled={busy}/>
          </div>
        )}</fieldset>
      </>}
      {record&&rows.length>0&&<Field label="Messung auswählen" value={String(index)} options={[
        ...(!archived&&canAppend?[[String(rows.length),'Neue Messung']]:[]),
        ...rows.slice(-20).map((_,i)=>{const position=Math.max(0,rows.length-20)+i;return [String(position),'Messung '+(position+1)]})
      ]} onChange={value=>selectRow(Number(value))} disabled={action.busy}/>}
      {rows.length>20&&<p className="muted small">Ältere Messungen findest du in Full.</p>}
      {(!archived||editing)&&<fieldset className="lite-fields"><legend>{editing?'Messung '+(index+1):'Neue Messung'}</legend>
        {!editing&&rows.length>0&&columns.some(column=>column.repeat)&&<button type="button" className="btn" disabled={busy} onClick={()=>setValues(columns.map((column,i)=>column.repeat?rows.at(-1)[i]||'':''))}>Messung wiederholen</button>}
        {columns.map((column,i)=><MeasurementField key={i} column={column} label={columnLabel(column)||'Spalte '+(i+1)} value={values[i]} onChange={value=>setValue(i,value)} disabled={busy}/>)}
      </fieldset>}
      {action.error&&<p className="error" role="alert">{action.error}</p>}
      {!archived&&<div className="form-footer"><button className="btn primary" disabled={busy}>{action.busy?'Speichert …':'Speichern'}</button></div>}
    </form>
  </Modal>
}
