import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

const planningTypes=new Set(['phase','milestone','task','event'])
const fields={
  phase:['title'],
  milestone:['title','description','date','phase','done'],
  task:['title','description','start','end','priority','tags','status','progress','checklist','phase','milestone','dependencies'],
  event:['title','description','date','time','eventType','rrule','reminder']
}
const keyPattern=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const select=(type,data)=>Object.fromEntries(fields[type].filter(key=>Object.hasOwn(data,key)).map(key=>[key,data[key]]))
const error=message=>{throw Object.assign(new Error(message),{status:400})}

export function exportPlan(project,records,members){
  const planning=records.filter(record=>planningTypes.has(record.type))
  const ids=new Set(planning.map(record=>record.id))
  const usernames=new Map(members.map(member=>[member.id,member.username]))
  return {
    format:'jufo-plan',version:1,planId:project.id,title:project.data.title,
    exportedAt:new Date().toISOString(),columns:project.data.columns,
    records:planning.map(({id,type,data})=>({
      id,type,data:{
        ...select(type,data),
        ...(data.links?.length?{links:data.links.filter(link=>ids.has(link))}:{}),
        ...(type==='task'?{assignees:(data.assignees||[]).map(id=>usernames.get(id)).filter(Boolean)}:{})
      }
    }))
  }
}

function importedId(projectId,planId,key){
  const [a,b,c,d,e]=hash([projectId,planId,key]).slice(0,32).match(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/).slice(1)
  return [a,b,c,d,e].join('-')
}

function mergeColumns(existing,incoming=[]){
  if(!Array.isArray(incoming))error('Kanban-Spalten müssen als Liste vorliegen.')
  const result=[...existing], keys=new Set()
  for(const column of incoming){
    if(!column||typeof column.id!=='string'||!column.id.trim()||column.id.length>70||
      typeof column.label!=='string'||!column.label.trim()||column.label.length>60||keys.has(column.id))
      error('Eine Kanban-Spalte ist ungültig oder doppelt angegeben.')
    keys.add(column.id)
    if(!result.some(item=>item.id===column.id))result.push({id:column.id,label:column.label.trim()})
  }
  if(result.length>16)error('Das Zielprojekt unterstützt insgesamt bis zu 16 Kanban-Spalten.')
  return result
}

export function preparePlan(payload,{project,records,members,sanitize,checkDependencies}){
  if(payload?.format!=='jufo-plan'||payload.version!==1||typeof payload.planId!=='string'||!keyPattern.test(payload.planId)||
    !Array.isArray(payload.records))error('Erwartet wird eine JuFo-Planung mit format „jufo-plan“, version 1, planId und records.')
  const byId=new Map(records.map(record=>[record.id,record]))
  const imported=new Map()
  const columns=mergeColumns(project.data.columns,payload.columns)
  const usernames=new Map(members.map(member=>[member.username,member.id]))
  const memberIds=new Set(usernames.values())
  const missing=new Set()
  const ownPlan=payload.planId===project.id

  for(const item of payload.records){
    if(!item||!planningTypes.has(item.type)||typeof item.id!=='string'||!keyPattern.test(item.id)||
        !item.data||typeof item.data!=='object'||Array.isArray(item.data)||imported.has(item.id)){
      error('Prüfe Typ, Inhalt und eindeutige ID jedes Planungseintrags.')
    }
    const id=ownPlan?item.id:importedId(project.id,payload.planId,item.id)
    if(ownPlan&&!byId.has(id)&&!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)){
      error('Ein Export des Zielprojekts muss gültige Eintrags-IDs enthalten. Für eigene Pläne vergib eine eigene planId.')
    }
    const previous=byId.get(id)
    if(previous&&previous.type!==item.type)error('Der Typ eines bestehenden Eintrags kann nicht geändert werden.')
    imported.set(item.id,{id,type:item.type,data:item.data,previous})
  }
  const byImportedId=new Map([...imported.values()].map(item=>[item.id,item]))

  function lookup(id){return byImportedId.get(id)??byId.get(id)}
  function resolve(key,type){
    if(!key)return ''
    if(typeof key!=='string'||!keyPattern.test(key))error('Eine Verknüpfungs-ID ist ungültig.')
    const id=imported.get(key)?.id??(ownPlan?key:importedId(project.id,payload.planId,key))
    const record=lookup(id)
    if(!record||!planningTypes.has(record.type)||type&&record.type!==type)error('Verknüpfung „'+key+'“ fehlt im Plan oder hat den falschen Typ.')
    return id
  }
  function list(value,label){
    if(!Array.isArray(value)||value.some(item=>typeof item!=='string'||!item.trim()))error(label+' muss eine Liste von Namen oder IDs sein.')
    return [...new Set(value)]
  }
  const updates=[]
  for(const item of imported.values()){
    const data={...item.previous?.data,...select(item.type,item.data)}
    try{
      if(Object.hasOwn(item.data,'phase'))data.phase=resolve(item.data.phase,'phase')
      if(Object.hasOwn(item.data,'milestone'))data.milestone=resolve(item.data.milestone,'milestone')
      if(Object.hasOwn(item.data,'dependencies'))data.dependencies=list(item.data.dependencies,'Abhängigkeiten').map(key=>resolve(key,'task'))
      if(Object.hasOwn(item.data,'links')){
        const external=(item.previous?.data.links||[]).filter(id=>byId.has(id)&&!planningTypes.has(byId.get(id).type))
        data.links=[...external,...list(item.data.links,'Verknüpfungen').map(key=>resolve(key))]
      }
      if(item.type==='task'){
        if(Object.hasOwn(item.data,'assignees')){
          data.assignees=list(item.data.assignees,'Zuständigkeiten').map(name=>{
            const id=usernames.get(name.toLowerCase())
            if(!id)missing.add(name)
            return id
          }).filter(Boolean)
        }
        if(data.status&&!columns.some(column=>column.id===data.status))error('Die Kanban-Spalte „'+data.status+'“ fehlt.')
        if(data.checklist?.some?.(entry=>!entry||typeof entry.text!=='string'))error('Checklisten brauchen Einträge mit „text“ und optional „done“.')
      }
      const clean=sanitize(item.type,data,project.id,{lookup,columns,memberIds})
      const status=!item.previous?'add':isDeepStrictEqual(item.previous.data,clean)?'same':'update'
      updates.push({id:item.id,type:item.type,data:clean,status,version:item.previous?.version})
    }catch(cause){if(cause.status!==400)throw cause;error('Eintrag „'+(data.title||item.id)+'“: '+cause.message)}
  }
  const projected=new Map(updates.map(item=>[item.id,item]))
  for(const item of updates.filter(item=>item.type==='task')){
    checkDependencies(project.id,item.id,item.data,item.type,id=>projected.get(id)??byId.get(id))
  }
  const rows=updates.map(({id,type,status,data})=>({
    id,type,status,title:data.title,start:data.start||'',end:data.end||data.date||'',time:data.time||''
  }))
  const counts=Object.fromEntries(['add','update','same'].map(status=>[status,rows.filter(row=>row.status===status).length]))
  const addedColumns=columns.slice(project.data.columns.length)
  const preview={rows,counts,addedColumns,missingAssignees:[...missing]}
  return {updates,columns,preview:{...preview,token:hash([project.id,project.version,updates,columns,preview])}}
}
