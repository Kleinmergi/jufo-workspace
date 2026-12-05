export const dashboardKinds = {
  demo:'Testsignal',
  serial:'USB-Serial',
  dataset:'Projekt-Messreihe',
  scale:'Skalieren',
  average:'Gleitender Mittelwert',
  value:'Wertanzeige',
  chart:'Liniendiagramm',
  command:'USB-Befehl'
}
export const acceptsInput=kind=>['scale','average','value','chart'].includes(kind)
export const emitsOutput=kind=>['demo','serial','dataset','scale','average'].includes(kind)
const text=(value,length)=>typeof value==='string'?value.trim().slice(0,length):''
const number=(value,fallback,min,max)=>typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback

export function cleanDashboard(nodes,resolveDataset){
  if(!Array.isArray(nodes)||nodes.length>24)throw new Error('Das Dashboard unterstützt bis zu 24 Knoten.')
  const result=nodes.map(node=>{
    if(!node||!Object.hasOwn(dashboardKinds,node.kind)||typeof node.id!=='string'||!/^[a-z0-9-]{1,48}$/i.test(node.id))
      throw new Error('Ein Knoten ist ungültig.')
    const {id,kind}=node
    const base={id,kind,label:text(node.label,80)||dashboardKinds[kind],x:number(node.x,12,0,1800),y:number(node.y,12,0,1600)}
    if(acceptsInput(kind))base.input=text(node.input,48)
    if(kind==='dataset'){
      base.dataset=text(node.dataset,64)
      if(base.dataset&&resolveDataset)resolveDataset(base.dataset)
      base.column=Math.round(number(node.column,0,0,47))
    }
    if(kind==='scale')Object.assign(base,{factor:number(node.factor,1,-1e9,1e9),offset:number(node.offset,0,-1e9,1e9)})
    if(kind==='average')base.window=Math.round(number(node.window,5,1,100))
    if(['dataset','demo','serial','scale','average','value','chart'].includes(kind))base.unit=text(node.unit,40)
    if(kind==='serial')base.field=Math.round(number(node.field,1,1,32))
    if(kind==='command'){
      base.command=text(node.command,120).replace(/[\x00-\x1f\x7f]/g,'')
      base.newline=node.newline!==false
    }
    return base
  })
  const byId=new Map(result.map(node=>[node.id,node]))
  if(byId.size!==result.length)throw new Error('Knoten müssen eindeutige IDs haben.')
  for(const node of result){
    if(node.input&&!emitsOutput(byId.get(node.input)?.kind))throw new Error('Eine Verbindung braucht einen gültigen Ausgang.')
    const seen=new Set()
    let current=node
    while(current?.input){
      if(seen.has(current.id))throw new Error('Knoten dürfen keine Rückkopplung bilden.')
      seen.add(current.id)
      current=byId.get(current.input)
    }
  }
  return result
}
