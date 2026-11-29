import React,{useEffect,useState} from 'react'
import { Cpu, Plus, Trash2 } from 'lucide-react'
import { interfaces } from '../server/circuit-schema.mjs'
import { newSensor,standardParts } from '../server/sensor-catalog.mjs'
import { partSprite } from './circuit-sprites'
import { SensorSpriteEditor } from './sensor-sprite-editor'
import { api,Field,Modal,useAsync } from './shared'

export function CatalogPartList({items,action}){
  return <ul className="sensor-catalog-list">{items.map(item=>{
    const sprite=partSprite(item.part)
    return <li key={item.id}>
      <img src={sprite.data} alt="" width="38" height="38"/>
      <div><b>{item.name||item.part.name}</b><small className="muted">{item.detail||interfaces[item.part.protocol].name}</small></div>
      {action?.(item)}
    </li>
  })}</ul>
}

export function SensorCatalog({projectId,close,refresh,archived=false}){
  const path=projectId?'/projects/'+projectId:'/admin'
  const endpoint=path+'/sensor-catalog'
  const [catalog,setCatalog]=useState(null)
  const [active,setActive]=useState(null)
  const action=useAsync()
  async function load(){
    const data=await api(endpoint)
    setCatalog(projectId?data:{shared:[],project:data})
  }
  useEffect(()=>{action.run(load)},[endpoint])
  const change=part=>setActive(previous=>({...previous,part:{...previous.part,...part}}))
  const save=async()=>{
    const {id,version,part,previous}=active
    if(projectId){
      await api(path+'/records'+(id?'/'+id:''),{method:id?'PUT':'POST',
        body:{type:'sensorPreset',version,data:{title:part.name,part}}})
    }else{
      await api(endpoint+(id?'/'+id:''),{method:id?'PUT':'POST',body:id?{part,previous}:part})
    }
    setActive(null)
    await load()
    await refresh?.()
  }
  const remove=async()=>{
    const {id,previous,version}=active
    await api(projectId?path+'/records/'+id:endpoint+'/'+id,{method:'DELETE',body:projectId?{version}:{previous}})
    setActive(null)
    await load()
    await refresh?.()
  }
  return <Modal title={projectId?'Sensorbibliothek des Projekts':'Gemeinsame Sensorbibliothek'} wide close={close} module={projectId?'sensor':undefined}>
    <div className="form">
      <p className="muted">{projectId?'Eigene Vorlagen stehen den Mitgliedern dieses Projekts zur Verfügung.':'Eigene Vorlagen stehen in allen Projekten zur Verfügung.'}</p>
      <div className="sensor-catalog-edit">
        <div className="form">
          {!archived&&<button type="button" className="btn primary" disabled={action.busy}
            onClick={()=>setActive({part:newSensor()})}><Plus size={16}/> Sensorvorlage anlegen</button>}
          {catalog?.project.length>0&&<CatalogPartList items={catalog.project} action={item=><button type="button" className="btn" disabled={action.busy}
            onClick={()=>setActive({...item,previous:item.part})}>{archived?'Ansehen':'Bearbeiten'}</button>}/>}
          <details className="task-details"><summary>Standardbauteile und Sensoren</summary><CatalogPartList items={standardParts}
            action={item=>!archived&&item.part.type==='sensor'&&<button type="button" className="btn" disabled={action.busy}
              onClick={()=>setActive({part:{...item.part,name:item.part.name+' (Kopie)'}})}>Als Vorlage übernehmen</button>}/></details>
          {!!catalog?.shared.length&&<details className="task-details"><summary>Gemeinsame Bibliothek</summary><CatalogPartList items={catalog.shared}/></details>}
        </div>
        {active&&<form className="form panel" onSubmit={event=>{event.preventDefault();action.run(save)}}>
          <h3><Cpu size={16}/> {active.id?'Sensorvorlage bearbeiten':'Neue Sensorvorlage'}</h3>
          <Field label="Sensorname" value={active.part.name} onChange={name=>change({name})} maxLength={65} required disabled={archived||action.busy}/>
          <Field label="Schnittstelle" value={active.part.protocol} onChange={protocol=>change({protocol,value:protocol==='onewire'?22:0,pinPositions:undefined})}
            options={Object.entries(interfaces).map(([key,item])=>[key,item.name])} disabled={archived||action.busy}/>
          <p className="muted small">{interfaces[active.part.protocol].uno}</p>
          <Field label="Messgröße / Einheit" value={active.part.unit} onChange={unit=>change({unit})} maxLength={24} disabled={archived||action.busy}/>
          <Field label="Startwert" type="number" step="any" value={active.part.value} onChange={value=>change({value:Number(value)})} disabled={archived||action.busy}/>
          {active.part.protocol==='i2c'&&<Field label="I²C-Adresse (dezimal)" type="number" min={8} max={119} value={active.part.address}
            onChange={address=>change({address:Number(address)})} disabled={archived||action.busy}/>}
          {['i2c','spi'].includes(active.part.protocol)&&<Field label="Startregister (dezimal)" type="number" min={0} max={255} value={active.part.register}
            onChange={register=>change({register:Number(register)})} disabled={archived||action.busy}/>}
          <SensorSpriteEditor key={active.id||'new'} part={active.part} locked={archived||action.busy}
            change={update=>setActive(previous=>previous?{...previous,part:{...previous.part,...update(previous.part)}}:previous)}/>
          {!archived&&<div className="actions">
            <button className="btn primary" disabled={action.busy}>Vorlage speichern</button>
            {active.id&&<button type="button" className="btn danger" disabled={action.busy}
              onClick={()=>{if(window.confirm('Sensorvorlage aus der Bibliothek entfernen?'))action.run(remove)}}><Trash2 size={16}/> Löschen</button>}
          </div>}
        </form>}
      </div>
      {action.error&&<p role="alert" className="error">{action.error}</p>}
    </div>
  </Modal>
}
