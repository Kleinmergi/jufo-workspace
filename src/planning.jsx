import React,{useMemo,useRef,useState} from 'react'
import { PlanningTransferButton } from './planning-transfer'
import ICAL from 'ical.js'
import Papa from 'papaparse'
import { CalendarDays, ChevronLeft, ChevronRight, Download, Flag, GripVertical, List, Plus, Settings2, Upload, ZoomIn, ZoomOut } from 'lucide-react'
import { addDays, diff, download, Empty, Field, Heading, IconButton, inOrder, isDone, NewButton, overdue, parsed, pretty, stats, TaskCheck, today } from './shared'

function Tabs({values,value,set}){return <div className="tabs">{values.map(x=><button key={x} className={x===value?'selected':''} aria-pressed={x===value} onClick={()=>set(x)}>{x}</button>)}</div>}
function TaskCard({record,columns,archived,edit,patch,people}){
  const {data:d}=record
  const drag=useRef()
  return <article className="kanban-card" draggable={!archived} onDragStart={e=>{e.dataTransfer.setData('text/plain',record.id);e.dataTransfer.effectAllowed='move'}}>
    <div className="row spread"><span className={'priority '+(d.priority==='Hoch'?'amber':'')}>{d.priority||'Normal'}</span>
      <button title="Aufgabe per Berührung verschieben" aria-label="Aufgabe verschieben. Alternativ Status auswählen." type="button" className="drag-touch" disabled={archived} onPointerDown={e=>{if(e.pointerType==='mouse') return;e.currentTarget.setPointerCapture(e.pointerId);drag.current=true}} onPointerUp={e=>{if(!drag.current)return;drag.current=false;const col=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-column]')?.dataset.column;if(col&&col!==d.status)patch(record,{status:col})}} onPointerCancel={()=>{drag.current=false}}><GripVertical size={18}/></button>
    </div>
    <button className="text-button card-title" onClick={()=>edit('task',record)}>{d.title}</button>
    {d.tags&&<span className="badge">{d.tags}</span>}
    <div className="row spread small"><span className={overdue(record)?'late':'muted'}>{d.end?pretty(d.end):'Ohne Frist'}</span><span className="muted">{people.filter(p=>d.assignees?.includes(p.id)).map(p=>p.name).join(', ')}</span></div>
    <select aria-label={'Status: '+d.title} value={d.status||'open'} disabled={archived} onChange={e=>patch(record,{status:e.target.value})}>{columns.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select>
  </article>
}
export function Tasks({view,edit,patch,columnsEdit,go,presentation,transfer}){
  const [mode,setMode]=useState(presentation.taskView==='list'?'Liste':'Kanban'),[query,setQuery]=useState('')
  const columns=view.project.data.columns,archived=view.project.data.archived
  const tasks=view.records.filter(r=>r.type==='task'&&(r.data.title+' '+(r.data.tags||'')).toLowerCase().includes(query.toLowerCase())).sort(inOrder('end'))
  function drop(e,status){e.preventDefault();const item=tasks.find(t=>t.id===e.dataTransfer.getData('text/plain'));if(item&&item.data.status!==status)patch(item,{status})}
  return <><Heading title="Aufgaben" subtitle="Arbeitsschritte planen, verteilen und abschließen." actions={<>{transfer&&<PlanningTransferButton onClick={transfer}/>}<NewButton disabled={archived} onClick={()=>edit('task')}>Aufgabe</NewButton>{columnsEdit&&<IconButton icon={Settings2} label="Kanban-Spalten bearbeiten" onClick={columnsEdit}/>}</>}/>
    <div className="toolbar"><Tabs values={['Kanban','Liste',...(presentation.modules.includes('calendar')?['Kalender']:[]),...(presentation.modules.includes('gantt')?['Gantt']:[])]} value={mode} set={value=>value==='Kalender'?go('calendar'):value==='Gantt'?go('gantt'):setMode(value)}/><Field label="Aufgaben suchen" type="search" value={query} onChange={setQuery} placeholder="Titel oder Schlagwort"/></div>
    {mode==='Kanban'?<div className="kanban">{columns.map(column=>{const items=tasks.filter(t=>(t.data.status||'open')===column.id);return <section className="kanban-column" key={column.id} data-column={column.id} onDragOver={e=>{if(!archived)e.preventDefault()}} onDrop={e=>{if(!archived)drop(e,column.id)}}><header><span className={'column-dot '+column.id}/><h2>{column.label}</h2><span className="badge">{items.length}</span><IconButton icon={Plus} label={'Aufgabe in '+column.label} disabled={archived} onClick={()=>edit('task',null,{status:column.id})}/></header>{items.map(r=><TaskCard key={r.id} record={r} columns={columns} archived={archived} edit={edit} patch={patch} people={view.members}/>)}{!items.length&&<div className="drop-empty">Keine Aufgaben</div>}</section>})}</div>:<div className="panel">{tasks.length?tasks.map(item=><TaskCheck key={item.id} item={item} patch={patch} edit={edit} archived={archived}/>):<Empty>Keine passenden Aufgaben.</Empty>}</div>}
  </>
}
function recurrence(r,start,end){
  if(!r.data.rrule) return [r.data.date]
  try{
    const recurrence=ICAL.Recur.fromString(r.data.rrule)
    const iter=recurrence.iterator(ICAL.Time.fromDateString(r.data.date)), out=[]
    for(let i=0;i<2000;i++){
      const next=iter.next()?.toString()
      if(!next||next>end)break
      if(next>=start) out.push(next)
    }
    return out
  }catch{return [r.data.date]}
}
function itemsIn(records,start,end){
  return records.filter(r=>['task','event','milestone'].includes(r.type)).flatMap(r=>{
    const first=r.type==='task'?r.data.end:r.data.date
    if(!first)return []
    return (r.type==='event'?recurrence(r,start,end):[first]).filter(date=>date>=start&&date<=end).map(date=>({r,date}))
  }).sort((a,b)=>(a.date+(a.r.data.time||'')).localeCompare(b.date+(b.r.data.time||'')))
}
function calendarRange(date,mode){
  const d=parsed(date)
  const week=addDays(date,-((d.getUTCDay()+6)%7))
  if(mode==='Tag')return [date,date]
  if(mode==='Woche')return [week,addDays(week,6)]
  if(mode==='Liste')return [date,addDays(date,90)]
  const first=date.slice(0,7)+'-01'
  const start=addDays(first,-((parsed(first).getUTCDay()+6)%7))
  return [start,addDays(start,41)]
}
function icsEscape(text){return String(text||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/([,;])/g,'\\$1')}
function exportICS(records){
  const events=records.filter(r=>['task','event','milestone'].includes(r.type)&&(r.data.date||r.data.end)).flatMap(r=>{
    const d=r.data, date=(r.type==='task'?d.end:d.date)?.replaceAll('-','')
    if(!date) return []
    const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')
    return ['BEGIN:VEVENT','UID:'+r.id+'@jufo','DTSTAMP:'+stamp,d.time?'DTSTART:'+date+'T'+d.time.replace(':','')+'00':'DTSTART;VALUE=DATE:'+date,'SUMMARY:'+icsEscape(d.title),...(d.description?['DESCRIPTION:'+icsEscape(d.description)]:[]),...(d.rrule?['RRULE:'+d.rrule]:[]),...(Number(d.reminder)>0?['BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+Number(d.reminder)+'M','DESCRIPTION:'+icsEscape(d.title),'END:VALARM']:[]),'END:VEVENT']
  })
  download('JuFo-Kalender.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//JuFo Workspace//Kalender//DE',...events,'END:VCALENDAR',''].join('\r\n'),'text/calendar;charset=utf-8')
}
export function CalendarView({records,edit,patch,create,readOnly=false,projects,notify,initialView='month',lite=false,transfer}){
  const [date,setDate]=useState(today),[mode,setMode]=useState({list:'Liste',week:'Woche',month:'Monat'}[initialView]||'Monat'),[excluded,setExcluded]=useState([]),[importing,setImporting]=useState(false)
  const importInput=useRef()
  const shown=records.filter(r=>!excluded.includes(r.project_id))
  const [start,end]=calendarRange(date,mode)
  const allItems=itemsIn(shown,start,end)
  function move(direction){
    if(mode==='Monat'){const d=parsed(date.slice(0,7)+'-01');d.setUTCMonth(d.getUTCMonth()+direction);setDate(d.toISOString().slice(0,10))}
    else setDate(addDays(date,direction*(mode==='Woche'?7:mode==='Liste'?30:1)))
  }
  async function importICS(file){
    let count=0
    setImporting(true)
    try{
      if(file.size>1_000_000)throw new Error('Die ICS-Datei darf höchstens 1 MB groß sein.')
      const events=new ICAL.Component(ICAL.parse(await file.text())).getAllSubcomponents('vevent')
      if(!events.length||events.length>100)throw new Error('Die ICS-Datei muss 1 bis 100 Termine enthalten.')
      for(const node of events){
        const event=new ICAL.Event(node), start=event.startDate
        if(!start)continue
        const date=start.toString().slice(0,10)
        const time=start.isDate?'':String(start.hour).padStart(2,'0')+':'+String(start.minute).padStart(2,'0')
        const rule=node.getFirstPropertyValue('rrule')?.toString()||''
        await create('event',{title:event.summary||'Importierter Termin',date,time,description:event.description||'',rrule:rule,eventType:'Individueller Termin'})
        count++
      }
      notify(count+' Termine importiert.')
    }catch(e){notify((count?count+' Termine importiert. ':'')+e.message,true)}
    finally{setImporting(false);importInput.current.value=''}
  }
  function drop(e,onDate){
    e.preventDefault()
    const record=records.find(r=>r.id===e.dataTransfer.getData('text/plain'))
    if(!record)return
    if(record.type==='task'){
      const offset=diff(onDate,record.data.end)
      patch(record,{end:onDate,start:record.data.start?addDays(record.data.start,offset):''})
    }else if(!record.data.rrule)patch(record,{date:onDate})
  }
  const itemButton=({r,date})=><button className={'calendar-item '+r.type+(overdue(r)?' overdue':'')} key={r.id+date} draggable={!lite&&!readOnly&&!r.data.rrule} onDragStart={e=>e.dataTransfer.setData('text/plain',r.id)} onClick={()=>edit(r.type,r)}>{r.data.time&&<small>{r.data.time}</small>} <span>{r.data.title}</span>{projects&&<small> · {projects.find(p=>p.id===r.project_id)?.data.shortTitle||projects.find(p=>p.id===r.project_id)?.data.title}</small>}</button>
  const reminders=itemsIn(shown,addDays(today(),-1),addDays(today(),8)).filter(({r,date:d})=>{const time=new Date(d+'T'+(r.data.time||'00:00')).getTime();return Number(r.data.reminder)>0&&time>=Date.now()&&time-Date.now()<=Number(r.data.reminder)*60000})
  return <><Heading title={projects?'Projektkalender':'Kalender'} subtitle={lite?undefined:'Termine, Abgaben und Meilensteine gemeinsam planen.'} actions={<>{transfer&&<PlanningTransferButton onClick={transfer}/>}{!lite&&<button className="btn" onClick={()=>exportICS(shown)}><Download size={16}/> ICS</button>}{!readOnly&&<>{!lite&&<><button className="btn" disabled={importing} onClick={()=>importInput.current.click()}><Upload size={16}/> Import</button><input ref={importInput} type="file" accept=".ics,text/calendar" hidden onChange={e=>{if(e.target.files[0])importICS(e.target.files[0])}}/></>}<NewButton onClick={()=>edit('event',null,{date})}>Termin</NewButton></>}</>}/>
    {projects&&<div className="actions filters">{projects.map(p=><label key={p.id} className="badge"><input type="checkbox" checked={!excluded.includes(p.id)} onChange={e=>setExcluded(e.target.checked?excluded.filter(id=>id!==p.id):[...excluded,p.id])}/>{p.data.shortTitle||p.data.title}</label>)}</div>}
    {reminders.length>0&&<div className="message amber">Termin steht bevor: {reminders.map(({r})=>r.data.title).join(', ')}</div>}
    <div className="toolbar"><div className="actions"><IconButton icon={ChevronLeft} label="Zurück" onClick={()=>move(-1)}/><strong>{pretty(date,mode==='Monat'?{month:'long',year:'numeric'}:{day:'numeric',month:'long',year:'numeric'})}</strong><IconButton icon={ChevronRight} label="Weiter" onClick={()=>move(1)}/><button className="btn" onClick={()=>setDate(today())}>Heute</button></div>{!lite&&<Tabs values={['Tag','Woche','Monat','Liste']} value={mode} set={setMode}/>}</div>
    {(mode==='Monat'||mode==='Woche')?<div className="calendar-scroll"><div className="calendar-grid">{['Mo','Di','Mi','Do','Fr','Sa','So'].map(day=><div key={day} className="weekday">{day}</div>)}{Array.from({length:diff(end,start)+1},(_,i)=>{
      const onDate=addDays(start,i)
      return <div key={onDate} className={'calendar-cell '+(mode==='Monat'&&!onDate.startsWith(date.slice(0,7))?'dim ':'')+(onDate===today()?'current':'')} onDragOver={e=>{if(!readOnly)e.preventDefault()}} onDrop={e=>{if(!readOnly)drop(e,onDate)}}><button className="day-button" aria-label={(readOnly?'Tag öffnen ':'Termin erstellen am ')+pretty(onDate)} onClick={()=>readOnly?(setDate(onDate),setMode('Tag')):edit('event',null,{date:onDate})}>{Number(onDate.slice(8))}</button>{allItems.filter(x=>x.date===onDate).map(itemButton)}</div>
    })}</div></div>:<div className="panel calendar-list">{allItems.length?allItems.map(item=><div className="row" key={item.r.id+item.date}><time>{pretty(item.date,{weekday:'short',day:'numeric',month:'long'})}</time>{itemButton(item)}</div>):<Empty icon={CalendarDays}>In diesem Zeitraum gibt es keine Einträge.</Empty>}</div>}
  </>
}
function GanttBar({entry,step,base,patch,edit,archived}){
  const drag=useRef()
  const [shift,setShift]=useState(0)
  const {r}=entry,d=r.data, milestone=r.type==='milestone'
  const start=milestone?d.date:d.start||d.end,end=milestone?d.date:d.end||d.start
  function down(e,resize=false){if(archived||e.button!==0)return;e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,resize,days:0}}
  function move(e){if(!drag.current)return;const delta=Math.round((e.clientX-drag.current.x)/step);drag.current.days=drag.current.resize?Math.max(diff(start,end),delta):delta;setShift(drag.current.days)}
  function up(){
    if(!drag.current)return
    const {days,resize}=drag.current;drag.current=null;setShift(0)
    if(days){if(milestone)patch(r,{date:addDays(start,days)});else patch(r,{start:resize?start:addDays(start,days),end:addDays(end,days)})}
    else if(!resize)edit(r.type,r)
  }
  const pointer={onPointerMove:move,onPointerUp:up,onPointerCancel:()=>{drag.current=null;setShift(0)}}
  const left=(diff(start,base)+(drag.current?.resize?0:shift))*step
  const width=Math.max(step,(diff(end,start)+1+(drag.current?.resize?shift:0))*step)
  return <div className={'gantt-bar '+(milestone?'diamond ':'')+(overdue(r)?'bar-late ':'')+(d.done||isDone(r)?'bar-done':'')} style={{left:milestone?left+step/2-8:left+1,width:milestone?16:width-2}}>
    <button className="bar-main" type="button" aria-label={d.title} title={d.title} onPointerDown={e=>down(e)} {...pointer} onClick={e=>{if(e.detail===0||archived)edit(r.type,r)}}>{!milestone&&<><span className="bar-fill" style={{width:(d.progress||0)+'%'}}/><span className="bar-caption">{d.title}</span></>}</button>
    {!archived&&!milestone&&<button className="resize-bar" type="button" title="Balken verlängern" aria-label={'Enddatum von '+d.title+' bearbeiten'} onPointerDown={e=>down(e,true)} {...pointer} onClick={e=>{if(e.detail===0)edit(r.type,r)}}/>}
  </div>
}
export function Gantt({view,edit,patch,transfer}){
  const [resolution,setResolution]=useState('Woche'),[zoom,setZoom]=useState(0),[collapsed,setCollapsed]=useState([])
  const archived=view.project.data.archived
  const {tasks,milestones}=stats(view.records)
  const phases=view.records.filter(r=>r.type==='phase')
  const dated=[...tasks.filter(r=>r.data.start||r.data.end),...milestones]
  const dates=dated.flatMap(r=>[r.data.start,r.data.end,r.data.date]).filter(Boolean).concat(today()).sort()
  const base=addDays(dates[0],-2),span=Math.min(1500,Math.max(28,diff(dates.at(-1),base)+8))
  const interval={Tag:1,Woche:7,Monat:30}[resolution]
  const step=Math.max(3,{Tag:32,Woche:13,Monat:5}[resolution]+zoom)
  const groups=[...phases,{id:'',data:{title:'Ohne Phase'}}]
  const rows=groups.flatMap(phase=>[{phase},...(collapsed.includes(phase.id)?[]:dated.filter(r=>(r.data.phase||'')===phase.id).map(r=>({r})))])
  const coordinates=new Map(rows.flatMap((entry,i)=>entry.r?[[entry.r.id,{x:diff(entry.r.data.start||entry.r.data.end||entry.r.data.date,base)*step,end:diff(entry.r.data.end||entry.r.data.start||entry.r.data.date,base)*step+step,y:i*40+20}]]:[]))
  const svgWidth=span*step
  function exportPlan(){download('JuFo-Zeitplan.csv',Papa.unparse({fields:['Typ','Titel','Phase','Start','Ende','Fortschritt','Vorgänger'],data:dated.map(r=>[r.type==='task'?'Aufgabe':'Meilenstein',r.data.title,phases.find(p=>p.id===r.data.phase)?.data.title||'',r.data.start||r.data.date||'',r.data.end||r.data.date||'',r.data.done?100:r.data.progress||0,(r.data.dependencies||[]).map(id=>tasks.find(t=>t.id===id)?.data.title).filter(Boolean).join(', ')])},{delimiter:';',escapeFormulae:true}),'text/csv;charset=utf-8')}
  return <><Heading title="Zeitplan" subtitle="Projektphasen, Meilensteine und Abhängigkeiten." actions={<>{transfer&&<PlanningTransferButton onClick={transfer}/>}<button className="btn" onClick={exportPlan}><Download size={16}/> CSV</button><button className="btn" disabled={archived} onClick={()=>edit('phase')}><Plus size={16}/> Phase</button><NewButton disabled={archived} onClick={()=>edit('milestone')}>Meilenstein</NewButton></>}/>
    <div className="toolbar"><Tabs values={['Tag','Woche','Monat']} value={resolution} set={setResolution}/><div className="actions"><IconButton icon={ZoomOut} label="Verkleinern" disabled={zoom<=-7} onClick={()=>setZoom(zoom-1)}/><IconButton icon={ZoomIn} label="Vergrößern" disabled={zoom>=28} onClick={()=>setZoom(zoom+1)}/></div></div>
    <div className="gantt-scroll"><div className="gantt-table" style={{gridTemplateColumns:'var(--gantt-label) '+svgWidth+'px'}}><div className="gantt-label gantt-header">Phase / Aufgabe</div><div className="gantt-ticks" style={{width:svgWidth}}>{Array.from({length:Math.ceil(span/interval)},(_,i)=><span key={i} style={{left:i*interval*step}}>{pretty(addDays(base,i*interval),resolution==='Monat'?{month:'short',year:'numeric'}:{day:'numeric',month:'short'})}</span>)}</div>
    {rows.map(entry=>entry.phase?<React.Fragment key={'phase'+entry.phase.id}><div className="gantt-label phase-label"><button className="text-button" onClick={()=>setCollapsed(collapsed.includes(entry.phase.id)?collapsed.filter(x=>x!==entry.phase.id):[...collapsed,entry.phase.id])}>{collapsed.includes(entry.phase.id)?'▸':'▾'} {entry.phase.data.title}</button>{entry.phase.id&&<IconButton icon={Settings2} label="Phase bearbeiten" onClick={()=>edit('phase',entry.phase)}/>}</div><div className="gantt-track phase-band"/></React.Fragment>:<React.Fragment key={entry.r.id}><div className="gantt-label"><button className="text-button" onClick={()=>edit(entry.r.type,entry.r)}>{entry.r.type==='milestone'&&<Flag size={13}/>} {entry.r.data.title}</button></div><div className="gantt-track" style={{backgroundSize:step*interval+'px 100%'}}><GanttBar entry={entry} step={step} base={base} patch={patch} edit={edit} archived={archived}/></div></React.Fragment>)}
    <div className="today-line" style={{left:'calc(var(--gantt-label) + '+diff(today(),base)*step+'px)'}}/>
    <svg className="gantt-deps" width={svgWidth} height={rows.length*40} aria-hidden="true"><defs><marker id="arrowhead" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="#a3a3a3"/></marker></defs>{tasks.flatMap(task=>(task.data.dependencies||[]).map(id=>{const from=coordinates.get(id),to=coordinates.get(task.id);if(!from||!to)return null;const mid=from.end+12;return <path key={task.id+id} d={`M ${from.end} ${from.y} H ${mid} V ${to.y} H ${to.x}`} fill="none" stroke="#a3a3a3" markerEnd="url(#arrowhead)" strokeDasharray="3 3"/>}))}</svg></div></div>
    {tasks.some(t=>!t.data.start&&!t.data.end)&&<div className="panel"><h2>Aufgaben ohne Zeitangabe</h2>{tasks.filter(t=>!t.data.start&&!t.data.end).map(t=><TaskCheck key={t.id} item={t} patch={patch} edit={edit} archived={archived}/>)}</div>}
  </>
}
