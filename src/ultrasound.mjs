// Includes the time to send the ultrasonic burst before raising Echo.
export function ultrasoundDevice(part,schedule,write,cycle){
  let highSince, busy=false
  return high=>{
    if(high){
      highSince??=cycle()
      return
    }
    if(highSince===undefined)return
    const duration=cycle()-highSince
    highSince=undefined
    if(busy||duration<160)return
    busy=true
    schedule(()=>{
      write(5)
      schedule(()=>{
        write(0)
        busy=false
      },Math.round(part.value*58*16))
    },200*16)
  }
}
