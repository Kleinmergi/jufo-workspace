import { useEffect,useRef,useState } from 'react'

import { circuitWidth as boardWidth,circuitHeight as boardHeight,surfaceBounds } from '../server/circuit-schema.mjs'

export { boardWidth,boardHeight }
const initial={scale:1,x:0,y:0}
const center={x:boardWidth/2,y:boardHeight/2}
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value))
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)

export function useCircuitViewport(){
  const svg=useRef(null)
  const current=useRef(initial),gesture=useRef(null),touches=useRef(new Map())
  const suppressClick=useRef(false),space=useRef(false)
  const [view,setView]=useState(initial)
  const [hand,setHand]=useState(false),[panning,setPanning]=useState(false)
  const [cursor,setCursor]=useState(null),[hoverPin,setHoverPin]=useState('')
  const world=(point,from=current.current)=>({x:(point.x-from.x)/from.scale,y:(point.y-from.y)/from.scale})
  const screen=event=>new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.current.getScreenCTM().inverse())
  function apply(next){
    const {scale}=next
    const margin=54
    const bounded={scale,x:clamp(next.x,margin-boardWidth*scale,boardWidth-margin),
      y:clamp(next.y,margin-boardHeight*scale,boardHeight-margin)}
    current.current=bounded
    setView(bounded)
  }
  function anchored(scale,source,target,base=current.current){
    scale=clamp(scale,0.65,4)
    const focus=world(source,base)
    apply({scale,x:target.x-focus.x*scale,y:target.y-focus.y*scale})
  }
  function zoom(factor,point=center){
    anchored(current.current.scale*factor,point,point)
  }
  function reset(){apply(initial)}
  useEffect(()=>{
    const node=svg.current
    const wheel=event=>{
      if(!event.ctrlKey&&!event.metaKey)return
      event.preventDefault()
      const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?400:1)
      zoom(Math.exp(-delta*0.003),screen(event))
    }
    node.addEventListener('wheel',wheel,{passive:false})
    return ()=>node.removeEventListener('wheel',wheel)
  },[])
  function capture(id){
    if(!svg.current.hasPointerCapture(id))svg.current.setPointerCapture(id)
  }
  function down(event){
    if(event.button!==0&&event.button!==1)return
    const point=screen(event)
    if(!gesture.current&&touches.current.size===0)suppressClick.current=false
    const isTouch=event.pointerType==='touch'
    if(isTouch){
      touches.current.set(event.pointerId,point)
      const fingers=[...touches.current.entries()]
      if(fingers.length===2){
        const [[first,a],[second,b]]=fingers
        gesture.current={type:'pinch',first,second,at:midpoint(a,b),gap:Math.max(1,distance(a,b)),base:current.current}
        capture(first)
        capture(second)
        suppressClick.current=true
        setPanning(true)
        setHoverPin('')
        return
      }
      if(fingers.length>2)return
    }
    if(gesture.current)return
    const pin=event.target.closest('[data-pin]')
    const part=event.target.closest('[data-part]')
    if(event.button===1||space.current||hand||!pin&&!part){
      if(event.button===1)event.preventDefault()
      gesture.current={type:'pan',id:event.pointerId,at:point,base:current.current}
      capture(event.pointerId)
    }
  }
  function move(event,movePart,preview){
    const point=screen(event)
    if(touches.current.has(event.pointerId))touches.current.set(event.pointerId,point)
    const action=gesture.current
    if(action?.type==='pinch'){
      const a=touches.current.get(action.first),b=touches.current.get(action.second)
      if(a&&b)anchored(action.base.scale*distance(a,b)/action.gap,action.at,midpoint(a,b),action.base)
      return
    }
    if(action?.id===event.pointerId){
      if(action.type==='pan'){
        const dx=point.x-action.at.x,dy=point.y-action.at.y
        if(suppressClick.current||Math.hypot(dx,dy)>3){
          suppressClick.current=true
          setPanning(true)
          apply({...action.base,x:action.base.x+dx,y:action.base.y+dy})
        }
      }else{
        const next=world(point)
        if(action.moved||distance(next,action.at)>3/current.current.scale){
          action.moved=true
          const {minX,maxX,minY,maxY}=surfaceBounds[action.part]||surfaceBounds.part
          movePart(action.part,clamp(Math.round(next.x+action.dx),minX,maxX),clamp(Math.round(next.y+action.dy),minY,maxY))
        }
      }
      return
    }
    if(preview)setCursor(world(point))
    setHoverPin(event.target.closest('[data-pin]')?.dataset.pin||'')
  }
  function up(event){
    touches.current.delete(event.pointerId)
    const action=gesture.current
    if(!action)return
    if(action.type==='pinch'){
      if(touches.current.has(action.first)&&touches.current.has(action.second))return
      const remaining=[...touches.current.entries()][0]
      gesture.current=remaining?{type:'pan',id:remaining[0],at:remaining[1],base:current.current}:null
    }else if(action.id===event.pointerId)gesture.current=null
    if(!gesture.current)setPanning(false)
  }
  function startPart(event,part,select,locked){
    if(event.button!==0||space.current||hand||touches.current.size>1)return
    select(part.id)
    if(locked)return
    const at=world(screen(event))
    gesture.current={type:'part',id:event.pointerId,part:part.id,at,dx:part.x-at.x,dy:part.y-at.y}
    capture(event.pointerId)
  }
  function keyDown(event){
    if(event.target!==svg.current)return
    if(event.code==='Space'){event.preventDefault();space.current=true;return}
    const shifts={ArrowLeft:[42,0],ArrowRight:[-42,0],ArrowUp:[0,42],ArrowDown:[0,-42]}
    const shift=shifts[event.key]
    if(shift){event.preventDefault();apply({...current.current,x:current.current.x+shift[0],y:current.current.y+shift[1]})}
    else if(['+','=','-','0','Home'].includes(event.key)){
      event.preventDefault()
      if(event.key==='0'||event.key==='Home')reset()
      else zoom(event.key==='-'?1/1.25:1.25)
    }
  }
  const events={
    onPointerDownCapture:down,onPointerMove:move,onPointerUp:up,onPointerCancel:up,
    onPointerLeave:()=>{setCursor(null);setHoverPin('')},
    onKeyDown:keyDown,onKeyUp:event=>{if(event.code==='Space')space.current=false},
    onBlur:()=>{space.current=false}
  }
  return {svg,view,hand,setHand,panning,zoom,reset,events,startPart,cursor,hoverPin,
    canWire:event=>!hand&&!space.current&&(!suppressClick.current||event.detail===0)}
}
