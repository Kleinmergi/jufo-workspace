import { avrCircuit } from './avr-circuit.mjs'

let timer, simulation, serial=''
self.onmessage=({data})=>{
  if(data.type==='adjust'){
    simulation?.adjust(data.id,data.value)
    return
  }
  clearInterval(timer)
  if(data.type!=='start')return
  try{
    serial=''
    simulation=avrCircuit(data.hex,data.circuit,byte=>{if(serial.length<4096)serial+=String.fromCharCode(byte)})
    timer=setInterval(()=>{
      try{
        const state=simulation.run(16_000*35)
        self.postMessage({type:'tick',state,serial})
        serial=''
        if(state.shorted)clearInterval(timer)
      }catch(error){
        clearInterval(timer)
        self.postMessage({type:'error',message:error.message})
      }
    },35)
  }catch(error){self.postMessage({type:'error',message:error.message})}
}
