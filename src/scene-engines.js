import Matter from 'matter-js'
import { Ecliptic, HelioVector } from 'astronomy-engine'
import { Solver } from 'odex'
import { planets } from './scene-models.js'

const colors=['#48dfb0','#ffb85f','#70b8ff','#f083ac','#c3a7ff','#f5e57b','#60d8ed','#ed927c']
const pixel=60
const dt=1000/60
const width=600
const height=336

function mechanics({settings,objects}){
  const {Engine,Bodies,Body,Composite,Constraint}=Matter
  const engine=Engine.create({gravity:{x:0,y:settings.gravity,scale:pixel/1e6},positionIterations:10,velocityIterations:10})
  const bodies=new Map()
  for(const [index,item] of objects.entries()){
    if(item.type==='tether')continue
    const x=item.x*pixel,y=height-item.y*pixel
    const options={restitution:settings.restitution,friction:0,frictionStatic:0,frictionAir:0}
    const body=item.type==='ball'?Bodies.circle(x,y,item.radius*pixel,options,32):Bodies.rectangle(x,y,item.width*pixel,item.height*pixel,
      {...options,isStatic:item.type==='ramp',angle:-(item.angle||0)*Math.PI/180})
    if(!body.isStatic){
      Body.setMass(body,item.mass)
      Body.setVelocity(body,{x:item.vx*pixel/60,y:-item.vy*pixel/60})
    }
    bodies.set(item.id,{body,item,color:item.type==='ramp'?'#7993b3':colors[index%colors.length]})
    Composite.add(engine.world,body)
  }
  const ropes=objects.filter(item=>item.type==='tether').map(item=>{
    const pointA={x:item.x*pixel,y:height-item.y*pixel}
    const bodyB=bodies.get(item.target).body
    Composite.add(engine.world,Constraint.create({pointA,bodyB,length:item.length*pixel,stiffness:1}))
    return {pointA,target:item.target}
  })
  const moving=[...bodies.values()].filter(({body})=>!body.isStatic)
  const frames=[]
  for(let step=0;step<=settings.seconds*60;step++){
    if(step>0)Engine.update(engine,dt)
    if(step%3!==0)continue
    const time=step/60
    const tracks=[...bodies.values()].map(({item,body,color})=>({
      id:item.id,name:item.name,color,x:body.position.x,y:body.position.y,angle:body.angle,
      radius:item.type==='ball'?item.radius*pixel:0,
      vertices:body.vertices.map(({x,y})=>[x,y])
    }))
    const measurements=moving.map(({item,body,color})=>({
      name:item.name,color,values:[body.position.x/pixel,(height-body.position.y)/pixel,body.velocity.x*60/pixel,-body.velocity.y*60/pixel]
    }))
    frames.push({time,tracks,measurements,extra:['Gesamtimpuls pₓ',moving.reduce((sum,{item,body})=>sum+item.mass*body.velocity.x*60/pixel,0),'kg·m/s']})
  }
  return {frames,ropes,timeLabel:'Zeit (s)',headers:['x (m)','y (m)','vₓ (m/s)','vᵧ (m/s)'],width,height}
}

function solarSystem({settings,objects}){
  const start=new Date(settings.start+'T00:00:00Z').valueOf()
  const day=86400000
  const frames=[]
  let radius=0
  for(let i=0;i<=240;i++){
    const time=settings.days*i/240
    const date=new Date(start+time*day)
    const tracks=objects.map(planet=>{
      const position=Ecliptic(HelioVector(planet.body,date)).vec
      radius=Math.max(radius,Math.hypot(position.x,position.y))
      return {id:planet.id,name:planet.name,color:planets[planet.body][1],x:position.x,y:position.y,z:position.z}
    })
    frames.push({time,date:date.toISOString().slice(0,10),tracks,measurements:tracks.map(body=>({
      name:body.name,color:body.color,values:[body.x,body.y,Math.hypot(body.x,body.y,body.z)]
    }))})
  }
  return {frames,radius,timeLabel:'Zeit seit Start (Tage)',headers:['x (AE)','y (AE)','Sonnenabstand (AE)'],width,height}
}

function curves(scene){
  const {subject,settings,objects}=scene
  const isBiology=subject==='biology'
  const names=isBiology?objects.map(species=>species.name):['Stoff A','Stoff B','Stoff C']
  const start=isBiology?objects.map(species=>species.initial):[settings.A,settings.B,settings.C]
  const end=isBiology?settings.days:settings.seconds
  const concentrations=['A','B','C']
  function change(_,values){
    if(values.some(value=>!Number.isFinite(value)||Math.abs(value)>1e8))
      throw new Error('Das Modell wächst zu stark. Wähle eine kürzere Modellzeit oder kleinere Raten.')
    if(isBiology){
      const preyCount=objects.reduce((sum,species,i)=>sum+(species.role==='prey'?values[i]:0),0)
      const predatorCount=objects.reduce((sum,species,i)=>sum+(species.role==='predator'?values[i]:0),0)
      return objects.map(({role,rate},i)=>values[i]*(role==='prey'
        ?rate-settings.encounter*predatorCount
        :-rate+settings.encounter*settings.conversion*preyCount))
    }
    const derivative=[0,0,0]
    for(const reaction of objects){
      const from=concentrations.indexOf(reaction.from), to=concentrations.indexOf(reaction.to)
      const transfer=reaction.rate*values[from]
      derivative[from]-=transfer
      derivative[to]+=transfer
    }
    return derivative
  }
  const evaluate=new Solver(change,start.length,{absoluteTolerance:1e-8,relativeTolerance:1e-8}).integrate(0,start)
  const axis=isBiology?'Population':'Konzentration (mol/L)'
  const frames=[]
  let maximum=0
  for(let i=0;i<=240;i++){
    const time=end*i/240
    const values=evaluate(time).map(value=>Math.max(0,value))
    if(values.some(value=>!Number.isFinite(value)||value>1e8))throw new Error('Die gewählten Parameter ergeben keine darstellbare Lösung.')
    maximum=Math.max(maximum,...values)
    frames.push({time,values,measurements:names.map((name,j)=>({name,color:colors[j%colors.length],values:[values[j]]})),
      extra:isBiology?null:['Summe',values.reduce((sum,value)=>sum+value,0),'mol/L']})
  }
  return {frames,names,maximum:maximum||1,axis,timeLabel:isBiology?'Zeit (Tage)':'Zeit (s)',headers:[axis],width,height}
}

export function simulate(scene){
  const result=scene.subject==='physics'?mechanics(scene):scene.subject==='astronomy'?solarSystem(scene):curves(scene)
  return {...result,subject:scene.subject}
}

export function drawScene(canvas,result,index){
  const ctx=canvas.getContext('2d')
  const {width:w,height:h}=result
  ctx.fillStyle='#13222f'
  ctx.fillRect(0,0,w,h)
  const frame=result.frames[index]
  function line(points,color,weight=1){
    if(!points.length)return
    ctx.beginPath()
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
    ctx.strokeStyle=color
    ctx.lineWidth=weight
    ctx.stroke()
  }
  function dot(x,y,r,color){
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.arc(x,y,r,0,2*Math.PI)
    ctx.fill()
  }
  function name(label,x,y,color='#deeaf3'){
    ctx.fillStyle=color
    ctx.font='12px system-ui, sans-serif'
    ctx.fillText(label,x,y,145)
  }
  if(result.subject==='physics'){
    for(let i=1;i<10;i++)line([[i*pixel,0],[i*pixel,h]],'#26394a')
    for(let i=1;i<6;i++)line([[0,h-i*pixel],[w,h-i*pixel]],'#26394a')
    for(const rope of result.ropes){
      const target=frame.tracks.find(track=>track.id===rope.target)
      line([[rope.pointA.x,rope.pointA.y],[target.x,target.y]],'#eef0db',2)
      dot(rope.pointA.x,rope.pointA.y,4,'#eef0db')
    }
    for(const item of frame.tracks){
      if(item.radius){
        dot(item.x,item.y,item.radius,item.color)
        line([[item.x,item.y],[item.x+Math.cos(item.angle)*item.radius,item.y+Math.sin(item.angle)*item.radius]],'#16303f',2)
      }else{
        line([...item.vertices,item.vertices[0]],item.color,2)
        ctx.fillStyle=item.color+'66'
        ctx.fill()
      }
      name(item.name,item.x-15,item.y-20)
    }
    name('Raster: 1 m',9,17)
  }else if(result.subject==='astronomy'){
    const scale=(h/2-25)/Math.max(result.radius,.1)
    const pos=body=>[w/2+body.x*scale,h/2-body.y*scale]
    line([[0,h/2],[w,h/2]],'#26394a')
    line([[w/2,0],[w/2,h]],'#26394a')
    for(const [i,body] of frame.tracks.entries()){
      line(result.frames.map(sample=>pos(sample.tracks[i])),body.color+'63')
      const [x,y]=pos(body)
      dot(x,y,5,body.color)
      name(body.name,x+7,y-6,body.color)
    }
    dot(w/2,h/2,10,'#ffd182')
    name('Sonne',w/2+14,h/2+5)
    name(frame.date,10,19)
  }else{
    const left=65,right=w-20,top=28,bottom=h-43
    const end=result.frames.at(-1).time
    const x=t=>left+(right-left)*t/end
    const y=value=>bottom-(bottom-top)*value/result.maximum
    for(let i=0;i<=4;i++){
      const value=result.maximum*i/4
      line([[left,y(value)],[right,y(value)]],'#38526a')
      name(Number(value.toPrecision(3)).toLocaleString('de-DE'),5,y(value)+4)
    }
    result.names.forEach((_,i)=>line(result.frames.slice(0,index+1).map(sample=>[x(sample.time),y(sample.values[i])]),colors[i%colors.length],2.5))
    frame.values.forEach((value,i)=>dot(x(frame.time),y(value),3.5,colors[i%colors.length]))
    name(result.axis,8,17)
    name(result.timeLabel+' · 0 bis '+end,left,bottom+24)
  }
}
