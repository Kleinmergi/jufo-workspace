const number=(label,min,max,step=0.1)=>({label,kind:'number',min,max,step})
const text=(label)=>({label,kind:'text'})
const select=(label,options)=>({label,kind:'select',options})
const species=[['A','Stoff A'],['B','Stoff B'],['C','Stoff C']]
const bodyPosition={x:number('x (m)',0,10),y:number('Höhe (m)',0,5.6)}
const movement={mass:number('Masse (kg)',0.05,100,0.05),vx:number('vₓ (m/s)',-20,20),vy:number('vᵧ (m/s)',-20,20)}
const size={width:number('Breite (m)',0.05,10,0.05),height:number('Höhe des Körpers (m)',0.05,4,0.05)}

export const planets={
  Mercury:['Merkur','#c3a69c'],Venus:['Venus','#e5b35b'],Earth:['Erde','#57bbe8'],Mars:['Mars','#ef7e68'],
  Jupiter:['Jupiter','#daa188'],Saturn:['Saturn','#e0c779'],Uranus:['Uranus','#76dcea'],Neptune:['Neptun','#8b9cff']
}

export const scenes={
  physics:{
    title:'Physik',engine:'Matter.js',topic:'Körper, Stöße und Schwerkraft',
    task:'Verändere die Masse eines Balls und vergleiche die Geschwindigkeiten vor und nach dem Stoß. Füge danach einen weiteren Ball oder einen Klotz hinzu.',
    model:'2D-Modell mit idealisierten Körpern. Bei einem isolierten, elastischen Stoß ohne Schwerkraft sollte der Gesamtimpuls annähernd erhalten bleiben.',
    fields:{gravity:number('Schwerebeschleunigung (m/s²)',0,20),restitution:number('Elastizität (0–1)',0,1,0.05),seconds:number('Messdauer (s)',1,20,1)},
    settings:{gravity:0,restitution:1,seconds:4},
    types:{
      ball:{label:'Ball',fields:{...bodyPosition,...movement,radius:number('Radius (m)',0.08,1.4,0.05)},defaults:{x:3,y:3,mass:1,vx:0,vy:0,radius:.35}},
      box:{label:'Klotz',fields:{...bodyPosition,...movement,...size},defaults:{x:6,y:3,mass:2,vx:0,vy:0,width:.65,height:.65}},
      ramp:{label:'Rampe / Boden',fields:{...bodyPosition,...size,angle:number('Neigung (°)',-85,85,1)},defaults:{x:5,y:.2,width:9.6,height:.22,angle:0}},
      tether:{label:'Faden',fields:{...bodyPosition,target:{kind:'body',label:'Befestigter Körper'},length:number('Fadenlänge (m)',.1,5,0.1)},defaults:{x:5,y:5,target:'ball-1',length:2}}
    },
    initial:[
      {type:'ball',id:'ball-1',name:'Ball links',x:2,y:3,mass:1,vx:2,vy:0,radius:.36},
      {type:'ball',id:'ball-2',name:'Ball rechts',x:7,y:3,mass:2,vx:-1,vy:0,radius:.36},
      {type:'ramp',id:'rampe-1',name:'Boden',x:5,y:.2,width:9.6,height:.22,angle:0}
    ]
  },
  astronomy:{
    title:'Astronomie',engine:'Astronomy Engine',topic:'Bahnen und Planetenkonstellationen',
    task:'Füge Venus hinzu. Stelle erst 120, dann 730 Tage ein und vergleiche, wie weit Venus und Mars in derselben Zeit kommen.',
    model:'Heliozentrische Positionen aus Ephemeriden, auf die Ekliptik projiziert. Die Objektgrößen dienen der Sichtbarkeit. Die Wahl der Planeten ändert die Darstellung.',
    fields:{start:{label:'Startdatum (UTC)',kind:'date'},days:number('Zeitraum (Tage)',1,25000,1)},
    settings:{start:'2026-01-01',days:730},
    types:{planet:{label:'Planet',fields:{body:select('Himmelskörper',Object.entries(planets).map(([id,[label]])=>[id,label]))},defaults:{body:'Venus'}}},
    initial:[{type:'planet',id:'planet-1',name:'Erde',body:'Earth'},{type:'planet',id:'planet-2',name:'Mars',body:'Mars'}]
  },
  biology:{
    title:'Biologie',engine:'ODEX',topic:'Räuber und Beute',
    task:'Ändere die Startpopulation der Räuber. Füge eine weitere Beutepopulation hinzu und beobachte den Einfluss auf die Kurven.',
    model:'Lotka–Volterra-Modell ohne Jahreszeiten, Ressourcenlimit und Raum. Alle Räuber interagieren mit allen Beutepopulationen. Die Werte sind Modellpopulationen.',
    fields:{days:number('Modellzeit (Tage)',1,100,1),encounter:number('Beutekontakt (1/(Tier·Tag))',0,0.2,0.001),conversion:number('Umwandlungsfaktor',0,1,0.01)},
    settings:{days:40,encounter:.025,conversion:.45},
    types:{population:{label:'Population',fields:{role:select('Rolle',[['prey','Beute'],['predator','Räuber']]),
      initial:number('Startpopulation',1,200,1),rate:number('Wachstum (Beute) / Sterberate (Räuber) pro Tag',0,1,0.05)},defaults:{role:'prey',initial:24,rate:.45}}},
    initial:[
      {type:'population',id:'beute-1',name:'Hasen',role:'prey',initial:36,rate:.6},
      {type:'population',id:'raeuber-1',name:'Füchse',role:'predator',initial:16,rate:.45}
    ]
  },
  chemistry:{
    title:'Chemie',engine:'ODEX',topic:'Reaktionskinetik',
    task:'Ändere das Verhältnis von Hin- und Rückreaktion. Füge danach einen Reaktionsweg von B zu C hinzu und vergleiche die Konzentrationen.',
    model:'Abstrakte Umwandlungen erster Ordnung in einem geschlossenen Modell. Die Summe der Konzentrationen bleibt erhalten.',
    fields:{seconds:number('Modellzeit (s)',1,100,1),A:number('Start A (mol/L)',0,10),B:number('Start B (mol/L)',0,10),C:number('Start C (mol/L)',0,10)},
    settings:{seconds:20,A:1,B:0,C:0},
    types:{reaction:{label:'Reaktionsweg',fields:{from:select('Ausgangsstoff',species),to:select('Produkt',species),rate:number('Geschwindigkeitskonstante (1/s)',0,5,0.05)},
      defaults:{from:'B',to:'C',rate:.15}}},
    initial:[
      {type:'reaction',id:'reaktion-1',name:'Hinreaktion',from:'A',to:'B',rate:.55},
      {type:'reaction',id:'reaktion-2',name:'Rückreaktion',from:'B',to:'A',rate:.2}
    ]
  }
}

export function defaultScene(subject){
  const {settings,initial}=scenes[subject]
  return structuredClone({subject,settings,objects:initial})
}

export function addSceneObject(scene,type){
  const {label,defaults}=scenes[scene.subject].types[type]
  let count=1
  while(scene.objects.some(object=>object.id===type+'-'+count))count++
  const values={...defaults}
  if(type==='planet'){
    values.body=Object.keys(planets).find(body=>!scene.objects.some(object=>object.body===body))??defaults.body
  }
  if(type==='tether')values.target=scene.objects.find(object=>['ball','box'].includes(object.type))?.id||''
  const name=type==='planet'?planets[values.body][0]:label+' '+count
  return {...scene,objects:[...scene.objects,{type,id:type+'-'+count,name,...values}]}
}

function sanitize(field,value){
  if(field.kind==='number'){
    if((typeof value!=='number'&&typeof value!=='string')||!String(value).trim())throw new Error(field.label+': Gib eine Zahl ein.')
    const result=Number(value)
    if(!Number.isFinite(result)||result<field.min||result>field.max||(field.step===1&&!Number.isInteger(result)))throw new Error(field.label+': Wert zwischen '+field.min+' und '+field.max+' erforderlich.')
    return result
  }
  if(field.kind==='date'){
    const date=new Date(value+'T00:00:00Z')
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==value||
      value<'1900-01-01'||value>'2099-12-31')throw new Error('Das Startdatum muss zwischen 1900 und 2099 liegen.')
  }
  if(field.kind==='select'&&!field.options.some(([id])=>id===value))throw new Error(field.label+': Auswahl ungültig.')
  if((field.kind==='text'||field.kind==='body')&&(typeof value!=='string'||!value.trim()||value.length>60))throw new Error(field.label+': Gib einen Namen oder Körper an.')
  return typeof value==='string'?value.trim():value
}

function fields(definition,data){
  if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Objekt oder Modellparameter fehlen.')
  return Object.fromEntries(Object.entries(definition).map(([key,field])=>[key,sanitize(field,data[key])]))
}

export function validateScene(input,subject){
  const library=scenes[subject]
  if(!library||input?.subject!==subject)throw new Error('Die Szene gehört zu einem anderen Fach.')
  if(!Array.isArray(input.objects)||!input.objects.length||input.objects.length>16)throw new Error('Verwende zwischen einem und 16 Objekten.')
  const objects=input.objects.map(object=>{
    if(!object||!Object.hasOwn(library.types,object.type)||typeof object.id!=='string'||!/^[a-zA-Z0-9_-]{1,48}$/.test(object.id))throw new Error('Objekttyp oder ID ungültig.')
    const {id,type,name}=object
    return {id,type,name:sanitize(text('Objektname'),name),...fields(library.types[type].fields,object)}
  })
  if(new Set(objects.map(object=>object.id)).size!==objects.length)throw new Error('Objekt-IDs müssen eindeutig sein.')
  if(subject==='astronomy'&&new Set(objects.map(object=>object.body)).size!==objects.length)throw new Error('Jeden Planeten einmal hinzufügen.')
  for(const object of objects){
    if(object.type==='tether'&&!objects.some(other=>other.id===object.target&&['ball','box'].includes(other.type)))throw new Error(object.name+': Wähle einen Ball oder Klotz.')
    if(object.type==='reaction'&&object.from===object.to)throw new Error(object.name+': Ausgangsstoff und Produkt müssen verschieden sein.')
  }
  return {subject,settings:fields(library.fields,input.settings),objects}
}
