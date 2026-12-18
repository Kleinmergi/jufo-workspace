import React,{useState} from 'react'
import { ArrowDownUp, Download } from 'lucide-react'
import { api, download, Field, Modal, pretty, typeNames } from './shared'

const example={
  format:'jufo-plan',version:1,planId:'wasserfilter-projekt',title:'Wasserfilter untersuchen',
  records:[
    {id:'phase-versuche',type:'phase',data:{title:'Versuche'}},
    {id:'messreihe-fertig',type:'milestone',data:{title:'Messreihe abgeschlossen',date:'2027-01-22',phase:'phase-versuche'}},
    {id:'messplan',type:'task',data:{title:'Messplan festlegen',start:'2027-01-11',end:'2027-01-13',phase:'phase-versuche'}},
    {id:'messung',type:'task',data:{title:'Messungen wiederholen',start:'2027-01-14',end:'2027-01-22',phase:'phase-versuche',milestone:'messreihe-fertig',dependencies:['messplan'],checklist:[{text:'Drei Wiederholungen protokollieren',done:false}]}},
    {id:'teamtermin',type:'event',data:{title:'Messaufbau besprechen',date:'2027-01-14',time:'14:30',links:['messung']}}
  ]
}
const json=value=>JSON.stringify(value,null,2)
const prompt=[
  'Erstelle für mein Jugend-forscht-Projekt eine importierbare JuFo-Planung. Frage bei fehlenden Angaben nach. Gib die fertige Antwort als JSON aus.',
  'Nutze format "jufo-plan", version 1 und eine eigene planId mit Buchstaben, Ziffern, Bindestrichen oder Unterstrichen. Vergib eindeutige Eintrags-IDs nach denselben Regeln. Behalte planId und Eintrags-IDs bei, wenn du denselben Plan überarbeitest.',
  'Nutze die Typen phase, milestone, task und event. Jeder Eintrag braucht data.title. Nutze YYYY-MM-DD für Daten und HH:MM für Uhrzeiten. phase, milestone, dependencies und links beziehen sich auf Eintrags-IDs. Trage assignees bei Aufgaben nur ein, wenn dir die exakten JuFo-Benutzernamen vorliegen. Lasse optionale Felder ohne bekannte Daten weg.',
  'Orientiere dich an diesem Beispiel\n'+json(example)
].join('\n\n')
const dateLabel=date=>pretty(date,{day:'numeric',month:'short',year:'numeric'})
const statuses={add:'Neu',update:'Änderung',same:'Identisch'}

export function PlanningTransferButton({onClick}){
  return <button type="button" className="btn" onClick={onClick}><ArrowDownUp size={16}/> Planung übertragen</button>
}

export default function PlanningTransfer({project,userId,close,refresh,notify}){
  const path='/projects/'+project.id+'/planning-transfer'
  const draftKey='jufo-planning-draft:'+userId+':'+project.id
  const [input,setInput]=useState(()=>{try{return localStorage.getItem(draftKey)||''}catch{return ''}})
  const [preview,setPreview]=useState(null)
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const archived=project.data.archived
  function edit(value){setInput(value);setPreview(null);setError('');setNotice('')}
  async function run(action){
    setBusy(true);setError('');setNotice('')
    try{await action()}catch(cause){setError(cause.message)}finally{setBusy(false)}
  }
  function saveDraft(){
    run(()=>{
      if(input.trim())localStorage.setItem(draftKey,input)
      else localStorage.removeItem(draftKey)
      setNotice(input.trim()?'Entwurf in diesem Browser gespeichert.':'Gespeicherter Entwurf entfernt.')
    })
  }
  function check(){
    run(async()=>{
      setPreview(null)
      const source=input.trim().replace(/^\x60{3}(?:json)?\s*\r?\n([\s\S]*)\r?\n\x60{3}$/i,'$1')
      let plan
      try{plan=JSON.parse(source)}catch{throw new Error('Füge eine gültige JSON-Planung ein oder öffne eine JuFo-Planungsdatei.')}
      setPreview({plan,...await api(path+'/preview',{method:'POST',body:plan})})
    })
  }
  function apply(){
    run(async()=>{
      let result
      try{result=await api(path,{method:'POST',body:{plan:preview.plan,token:preview.token}})}
      catch(cause){setPreview(null);throw cause}
      setPreview(null)
      await refresh()
      notify(result.add+' neu · '+result.update+' aktualisiert · '+result.same+' identisch')
      close()
    })
  }
  return <Modal title="Planung importieren und exportieren" module="gantt" wide close={close}><div className="form">
    <p className="muted">Übertrage Aufgaben, Phasen, Meilensteine, Kalendereinträge und Kanban-Spalten zwischen JuFo-Projekten.</p>
    <div className="actions">
      <button type="button" className="btn" disabled={busy} onClick={()=>run(async()=>{
        const plan=await api(path)
        download('jufo-plan-'+plan.exportedAt.slice(0,10)+'.json',json(plan),'application/json')
      })}><Download size={16}/> Planung als JSON</button>
      {!archived&&<button type="button" className="btn" disabled={busy} onClick={()=>download('jufo-plan-beispiel.json',json(example),'application/json')}>Beispieldatei</button>}
    </div>
    {!archived&&<>
      <details>
        <summary>Planung mit ChatGPT erstellen</summary>
        <p>Übernimm diese Vorlage in einen Chat und ergänze dein Projektthema. Füge das fertige JSON unten ein.</p>
        <Field label="Kopiervorlage für ChatGPT" type="textarea" readOnly rows={5} value={prompt}/>
        <button type="button" className="btn" disabled={busy} onClick={()=>run(async()=>{
          await navigator.clipboard.writeText(prompt)
          setNotice('Kopiervorlage kopiert.')
        })}>Kopiervorlage kopieren</button>
      </details>
      <label className="field"><span>JSON-Datei öffnen</span><input type="file" accept=".json,application/json" disabled={busy} onChange={event=>{
        const file=event.target.files[0]
        event.target.value=''
        if(file)run(async()=>edit(await file.text()))
      }}/></label>
      <Field label="JSON-Planung einfügen oder bearbeiten" type="textarea" rows={8} spellCheck={false} value={input} onChange={edit} disabled={busy}/>
      <div className="actions">
        <button type="button" className="btn" disabled={busy} onClick={saveDraft}>{input.trim()?'Entwurf speichern':'Entwurf entfernen'}</button>
        <button type="button" className="btn primary" disabled={busy||!input.trim()} onClick={check}>Vorschau prüfen</button>
      </div>
      {preview&&<section aria-label="Importvorschau" className="form">
        <p><strong>{preview.counts.add} neu · {preview.counts.update} Änderungen · {preview.counts.same} identisch</strong></p>
        {!!preview.addedColumns.length&&<p>Neue Kanban-Spalten · {preview.addedColumns.map(column=>column.label).join(', ')}</p>}
        {!!preview.missingAssignees.length&&<p className="muted">Für diese Benutzernamen gibt es im Zielprojekt keine passende Zuständigkeit · {preview.missingAssignees.join(', ')}</p>}
        <ul className="planning-transfer-preview">
          {preview.rows.map(row=><li key={row.id}><strong>{row.title}</strong><span className="muted small">{typeNames[row.type]} · {statuses[row.status]}{row.start?' · '+dateLabel(row.start):''}{row.end?(row.start?' bis ':' · ')+dateLabel(row.end):''}{row.time?' · '+row.time+' Uhr':''}</span></li>)}
        </ul>
        <button type="button" className="btn primary" disabled={busy||!(preview.counts.add+preview.counts.update+preview.addedColumns.length)} onClick={apply}>Planung übernehmen</button>
      </section>}
    </>}
    {error&&<p className="error" role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
  </div></Modal>
}
