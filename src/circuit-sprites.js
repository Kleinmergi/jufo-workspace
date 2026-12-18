import { hardwareParts } from '../server/hardware-parts.mjs'
import { pinsFor } from '../server/circuit-schema.mjs'

const atBottom=(x)=>[x,170/192]
const defaults={
  ldr:{width:96,height:96,pins:{'1':atBottom(73/192),'2':atBottom(119/192)}},
  led:{width:96,height:96,pins:{A:atBottom(73/192),K:atBottom(119/192)}},
  resistor:{width:96,height:44,pins:{'1':[8/192,43/88],'2':[183/192,43/88]}},
  button:{width:96,height:52,pins:{'1':[17/192,53/104],'2':[173/192,53/104]}}
}

export function partSprite(part){
  const pins=pinsFor(part)
  const preset=defaults[part.type]
  const hardware=hardwareParts[part.type]
  const fallback=part.sprite||{
    data:'/circuit-parts/'+(hardware?'hardware-'+hardware.art:preset?part.type:'sensor-'+pins.length)+'.png',
    width:preset?.width??96,
    height:preset?.height??96
  }
  const points=pins.map((pin,index)=>{
    const x=(index+1)/(pins.length+1)
    const side=hardware&&pins.length>=6
    const left=index<Math.ceil(pins.length/2)
    const slot=left?index:pins.length-index-1
    const contact=side?[left?0.05:0.95,0.34+slot*0.11]:hardware?[x,0.72]:atBottom(x)
    return [pin,part.pinPositions?.[pin]??(part.sprite?[x,0.88]:preset?.pins[pin]??contact)]
  })
  return {...fallback,points}
}
