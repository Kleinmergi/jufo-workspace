import { hardwareParts } from '../server/hardware-parts.mjs'
import { endpointIds } from '../server/circuit-schema.mjs'

export function connectCircuit(circuit){
  const parents=new Map(endpointIds(circuit).map(id=>[id,id]))
  const root=id=>{
    while(parents.get(id)!==id)id=parents.get(id)
    return id
  }
  for(let row=1;row<=10;row++){
    for(const group of ['ABCDE','FGHIJ'])for(const pin of group.slice(1)){
      parents.set('bb:'+pin+row,'bb:'+group[0]+row)
    }
    for(const rail of ['+','−'])parents.set('bb:'+rail+row,'bb:'+rail+'1')
  }
  for(const [a,b] of circuit.wires)parents.set(root(a),root(b))
  const same=(a,b)=>root(a)===root(b)
  const powered=part=>same(part.id+':GND','board:GND')&&
    (same(part.id+':VCC','board:5V')||same(part.id+':VCC','board:3V3'))
  const supply=part=>same(part.id+':VCC','board:5V')?5:3.3
  return {root,same,powered,supply}
}

export function electricalState(circuit,net,outputs={},peripheralLow=[],echo=[]){
  const fixed=new Map(), conflict=new Set(), links=new Map()
  function drive(pin,voltage){
    const node=net.root(pin)
    if(fixed.has(node)&&Math.abs(fixed.get(node)-voltage)>0.001)conflict.add(node)
    fixed.set(node,voltage)
  }
  function resistance(a,b,ohms){
    const aNet=net.root(a), bNet=net.root(b)
    if(aNet===bNet)return
    for(const [from,to] of [[aNet,bNet],[bNet,aNet]]){
      if(!links.has(from))links.set(from,[])
      links.get(from).push([to,1/ohms])
    }
  }
  const ground='board:GND', vcc='board:5V'
  drive(ground,0)
  drive(vcc,5)
  drive('board:3V3',3.3)
  for(const pin of peripheralLow)drive('board:'+pin,0)
  for(const [pin,voltage] of echo)drive(pin,voltage)
  for(const [pin,state] of Object.entries(outputs)){
    if(state===3)resistance('board:'+pin,vcc,30000)
    if(state===0||state===1)drive('board:'+pin,state*5)
  }
  for(const part of circuit.parts){
    const id=part.id
    if(part.type==='resistor')resistance(id+':1',id+':2',part.value)
    if(part.type==='ldr')resistance(id+':1',id+':2',200000*Math.pow(0.0025,part.value/100))
    if(part.type==='button'&&part.value)resistance(id+':1',id+':2',0.05)
    const model=hardwareParts[part.type]?.model
    if(model&&net.powered(part)){
      const supply=net.supply(part), voltage=Math.min(supply,part.value)
      if(model==='analog')drive(id+':OUT',voltage)
      if(model==='digital')drive(id+':OUT',part.value>=0.5?supply:0)
      if(model==='dual'){
        drive(id+':AO',voltage)
        drive(id+':DO',voltage>=supply/2?supply:0)
      }
    }
    if(part.type==='sensor'&&net.powered(part)){
      const supply=net.supply(part)
      if(part.protocol==='analog')drive(id+':OUT',Math.min(supply,part.value))
      if(part.protocol==='gpio')drive(id+':OUT',part.value>=0.5?supply:0)
    }
  }
  const voltages=new Map(fixed)
  // Only groups connected to a source get a DC voltage. Open inputs stay unassigned.
  for(const node of voltages.keys()){
    for(const [next] of links.get(node)||[])if(!voltages.has(next))voltages.set(next,0)
  }
  const unknown=[...voltages.keys()].filter(node=>!fixed.has(node))
  for(let step=0;step<160;step++){
    let delta=0
    for(const node of unknown){
      let current=0, conductance=0
      for(const [next,weight] of links.get(node)){
        current+=weight*voltages.get(next)
        conductance+=weight
      }
      const potential=current/conductance
      delta=Math.max(delta,Math.abs(voltages.get(node)-potential))
      voltages.set(node,potential)
    }
    if(delta<0.00001)break
  }
  const voltage=pin=>voltages.get(net.root(pin))
  return {voltage,shorted:conflict.size>0,
    leds:circuit.parts.filter(part=>part.type==='led'&&voltage(part.id+':A')-voltage(part.id+':K')>=1.8).map(part=>part.id)}
}
