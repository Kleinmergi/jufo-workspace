function crc8(bytes){
  let crc=0
  for(const byte of bytes){
    crc^=byte
    for(let bit=0;bit<8;bit++)crc=(crc&1)?(crc>>1)^0x8c:crc>>1
  }
  return crc
}
const bitAt=(bytes,index)=>((bytes[index>>3]??255)>>(index%8))&1

// A single externally powered DS18B20-compatible device on one AVR pin.
export function oneWireDevice(part,schedule,setLow,cycle){
  const identifier=[0x28,...Array.from({length:6},(_,i)=>part.id.charCodeAt(i%part.id.length))]
  identifier.push(crc8(identifier))
  let state='idle', lowSince, inByte=0, inBits=0, outgoing=[], position=0, searchSlot=0, pending=[]
  let alarms=[75,70,0x7f], temperature=85, generation=0

  function transmit(data){
    outgoing=data
    position=0
    state='send'
  }
  function command(byte){
    if(state==='rom'){
      if(byte===0xcc)state='function'
      else if(byte===0x33)transmit(identifier)
      else if(byte===0xf0){state='search';searchSlot=0}
      else if(byte===0x55){state='match';pending=[]}
      else state='idle'
    }else if(state==='match'){
      pending.push(byte)
      if(pending.length===8)state=pending.every((value,i)=>value===identifier[i])?'function':'idle'
    }else if(state==='write'){
      pending.push(byte)
      if(pending.length===3){alarms=pending;state='function'}
    }else if(state==='function'){
      if(byte===0x44){temperature=part.value;state='ready'}
      else if(byte===0x4e){state='write';pending=[]}
      else if(byte===0xb4)state='ready'
      else if(byte===0xbe){
        const value=Math.round(temperature*16)&0xffff
        const scratch=[value&255,value>>8,...alarms,0xff,0x0c,0x10]
        transmit([...scratch,crc8(scratch)])
      }
    }
  }
  function respond(value,width){
    if(value)return
    const token=++generation
    setLow(true)
    schedule(()=>{if(token===generation)setLow(false)},width)
  }
  function observe(drivingLow){
    if(drivingLow){
      lowSince??=cycle()
      return
    }
    if(lowSince===undefined)return
    const duration=(cycle()-lowSince)/16
    lowSince=undefined
    if(duration>=400){
      state='rom'
      inBits=0
      inByte=0
      const token=++generation
      setLow(false)
      schedule(()=>{if(token===generation)respond(0,120)},28)
      return
    }
    if(state==='idle'||duration<1)return
    const incoming=Number(duration<35)
    if(state==='send'){
      respond(bitAt(outgoing,position++),42)
      if(position>=outgoing.length*8)state='idle'
      return
    }
    if(state==='ready')return
    if(state==='search'){
      const requested=bitAt(identifier,Math.floor(searchSlot/3))
      const subslot=searchSlot++%3
      if(subslot<2)respond(requested^subslot,42)
      else if(incoming!==requested)state='idle'
      else if(searchSlot===192)state='function'
      return
    }
    inByte|=incoming<<inBits
    if(++inBits===8){
      command(inByte)
      inBits=0
      inByte=0
    }
  }
  return {observe}
}
