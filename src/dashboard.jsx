import React from 'react'
import { CodeXml, ArrowRight, CalendarDays, CircleCheck, Flag, LayoutGrid, ListTodo, Activity, TriangleAlert, Milestone, Layers3, Calendar, MoreHorizontal, Plus, FlaskConical } from 'lucide-react'
import { ProjectPhaseCards } from './project-phases'
import { ModuleTiles, recordModule } from './presentation'
import { ActivityList, Avatar, Empty, Heading, IconButton, NewButton, Panel, Progress, stats, TaskCheck, TextLink, today, inOrder, pretty, clock } from './shared'

export function Dashboard({view,user,go,edit,patch,projectMenu,presentation}){
  const {project,records,members,activity}=view,d=project.data
  const s=stats(records)
  const can=module=>presentation.modules.includes(module)
  const show=widget=>presentation.widgets.includes(widget)
  const mine=s.open.filter(r=>r.data.assignees?.includes(user.id)).sort(inOrder('end'))
  const events=records.filter(r=>r.type==='event'&&r.data.date>=today()).sort(inOrder('date'))
  const phases=records.filter(r=>r.type==='phase')
  const remaining=s.next?s.open.filter(task=>task.data.milestone===s.next.id).length:0
  return <>
    <div className="project-heading">
      <div><div className="eyebrow"><span className="green-dot"/> Forschungsprojekt</div><h1>{d.shortTitle||d.title}</h1>
        {d.shortTitle&&d.shortTitle!==d.title&&<p className="project-subtitle">{d.title.slice(d.shortTitle.length).replace(/^\s*[–—-]\s*/,'')}</p>}
        <div className="project-meta"><span><FlaskConical size={14}/>{d.field||'Forschungsprojekt'}</span><span><Calendar size={14}/>JuFo {d.year}</span>{d.grade&&<span>Klasse {d.grade}</span>}{d.demo&&<span className="badge demo">Beispielprojekt</span>}{d.archived&&<span className="badge">Archiviert</span>}</div>
      </div>
      <div className="actions"><button type="button" className="btn" onClick={()=>go('schueler-apps')}><CodeXml size={17}/> Schüler-Apps</button>{can('tasks')&&<NewButton disabled={d.archived} onClick={()=>edit('task')}>Aufgabe</NewButton>}{projectMenu&&<IconButton icon={MoreHorizontal} label="Projektaktionen" onClick={projectMenu}/>}</div>
    </div>
    {show('metrics')&&<div className="metrics">
      <div className="metric"><span><CircleCheck/> Fortschritt</span><strong>{s.progress}<small> %</small></strong><Progress value={s.progress}/></div>
      <div className="metric"><span><ListTodo/> Offene Aufgaben</span><strong>{s.open.length}</strong><small className={s.late.length?'late':'muted'}>{s.late.length?s.late.length+' überfällig':'Keine überfälligen'}</small></div>
      <div className="metric"><span><Flag/> Meilensteine</span><strong>{s.achieved}<small> / {s.milestones.length}</small></strong><small className="muted">{s.milestones.length-s.achieved} geplant</small></div>
    </div>}
    <ProjectPhaseCards can={can} go={go}/>
    <ModuleTiles visible={presentation.modules} layout={presentation.layout} go={go}/>
    {presentation.widgets.length>0&&<div className="dash-grid">
        {show('milestone')&&<Panel title="Nächster Meilenstein" icon={Flag} action={can('gantt')&&<TextLink onClick={()=>go('gantt')}>Zeitplan</TextLink>}>
          {s.next?<button className="milestone-feature" disabled={!can('gantt')} onClick={()=>edit('milestone',s.next)}><span className="feature-icon"><Flag size={22}/></span><span><strong>{s.next.data.title}</strong><small>{pretty(s.next.data.date,{day:'numeric',month:'long'})} · {remaining} offene {remaining===1?'Aufgabe':'Aufgaben'}</small></span><ArrowRight size={18}/></button>:<Empty icon={Milestone}>Kein offener Meilenstein.</Empty>}
        </Panel>}
        {show('myTasks')&&can('tasks')&&<Panel title="Meine nächsten Aufgaben" icon={ListTodo} action={<TextLink onClick={()=>go('tasks')}>Aufgaben</TextLink>}>
          {mine.length?mine.slice(0,5).map(r=><TaskCheck key={r.id} item={r} patch={patch} edit={edit} archived={d.archived}/>):<Empty>Dir sind derzeit keine offenen Aufgaben zugewiesen.</Empty>}
        </Panel>}
        {show('upcoming')&&can('calendar')&&<Panel title="Anstehende Termine" icon={CalendarDays} action={<TextLink onClick={()=>go('calendar')}>Kalender</TextLink>}>
          {events.length?events.slice(0,4).map(r=><button className="event-row" key={r.id} onClick={()=>edit('event',r)}><span className="event-date"><b>{r.data.date.slice(8)}</b><small>{pretty(r.data.date,{month:'short'})}</small></span><span><b>{r.data.title}</b><small>{[r.data.time&&r.data.time+' Uhr',r.data.eventType].filter(Boolean).join(' · ')}</small></span></button>):<Empty>Keine anstehenden Termine.</Empty>}
        </Panel>}
        {show('team')&&can('team')&&<Panel title="Team" icon={LayoutGrid} action={<TextLink onClick={()=>go('team')}>Team öffnen</TextLink>}>
          <div className="team-strip">{members.map(m=><div key={m.id}><Avatar name={m.name}/><span>{m.name}<small>{m.role==='student'?'Forschungsteam':'Betreuung'}</small></span></div>)}</div>
        </Panel>}
      {show('overdue')&&can('tasks')&&s.late.length>0&&<Panel title="Überfällige Aufgaben" icon={TriangleAlert}>{s.late.map(r=><TaskCheck key={r.id} item={r} patch={patch} edit={edit} archived={d.archived}/>)}</Panel>}
      {show('phases')&&can('gantt')&&<Panel title="Projektphasen" icon={Layers3} action={<TextLink onClick={()=>go('gantt')}>Bearbeiten</TextLink>}>{phases.length?phases.map(p=>{const value=stats(s.tasks.filter(t=>t.data.phase===p.id)).progress;return <div className="phase-progress" key={p.id}><div><span>{p.data.title}</span><small>{value} %</small></div><Progress value={value}/></div>}):<Empty>Es wurden noch keine Phasen angelegt.</Empty>}</Panel>}
      {show('activity')&&<Panel title="Letzte Aktivitäten" icon={Activity}><ActivityList items={activity.filter(entry=>{const type=records.find(r=>r.id===entry.target)?.type;return !recordModule[type]||can(recordModule[type])}).slice(0,6)} edit={edit} records={records}/></Panel>}
      {show('quick')&&['journal','calendar','gantt','experiment'].some(can)&&<Panel title="Schnellaktionen" icon={Plus}><div className="actions">{[['journal','Tagebucheintrag','journal'],['event','Termin','calendar'],['milestone','Meilenstein','gantt'],['experiment','Experiment','experiment']].filter(([, ,module])=>can(module)).map(([t,label])=><button key={t} className="btn" disabled={d.archived} onClick={()=>edit(t)}><Plus size={15}/>{label}</button>)}</div></Panel>}
    </div>}
  </>
}
export function Portfolio({data,user,open,newProject,join,showCalendar,showTasks,lite=false}){
  return <><Heading title={user.role==='student'?'Meine Forschungsprojekte':'Meine Forschungsgruppen'} subtitle={user.role==='student'?'Wähle ein Projekt, um mit deiner Gruppe weiterzuarbeiten.':'Fortschritt und Termine deiner Forschungsgruppen im Blick.'} actions={<><button className="btn" onClick={join}>Code eingeben</button>{!lite&&user.role!=='student'&&<NewButton onClick={newProject}>Neues Projekt</NewButton>}</>}/>
    {!lite&&user.role!=='student'&&<div className="actions portfolio-actions"><button className="btn" onClick={showCalendar}><CalendarDays size={16}/> Projektkalender</button><button className="btn" onClick={showTasks}><ListTodo size={16}/> Alle Aufgaben</button></div>}
    {data.projects.length?<div className="portfolio-grid">{data.projects.map(p=>{
      const s=stats(data.summary.filter(item=>item.project_id===p.id)),d=p.data
      const people=data.members.filter(m=>m.project_id===p.id)
      const last=[p.updated,...data.summary.filter(x=>x.project_id===p.id).map(x=>x.updated)].sort().at(-1)
      return <button className="panel portfolio-card" key={p.id} onClick={()=>open(p.id)}><span className="feature-icon"><FlaskConical size={22}/></span><span className="eyebrow">{d.field||'Forschungsprojekt'} · {d.year}</span><h2>{d.shortTitle||d.title}</h2><span className="muted small">{d.demo?'Beispielprojekt':d.archived?'Archiviert':people.map(m=>m.name).join(' · ')}</span><div className="portfolio-progress"><span>Fortschritt</span><b>{s.progress} %</b><Progress value={s.progress}/></div><div className="small">{s.open.length} offen · <span className={s.late.length?'late':'muted'}>{s.late.length} überfällig</span></div><div className="muted small">{s.next?pretty(s.next.data.date)+' · '+s.next.data.title:'Kein geplanter Meilenstein'}</div><div className="muted small">Letzte Änderung {clock(last)}</div><ArrowRight className="card-arrow" size={20}/></button>
    })}</div>:<Empty>Hier erscheinen deine Projekte. Mit einem Einladungscode kannst du einer Forschungsgruppe beitreten.</Empty>}
  </>
}
