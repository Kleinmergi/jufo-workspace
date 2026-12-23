export function summarize(values){
  if(!values.length)return null
  const sorted=values.toSorted((a,b)=>a-b)
  const quantile=p=>{
    const index=(sorted.length-1)*p
    const lower=Math.floor(index), upper=Math.ceil(index)
    return sorted[lower]+(sorted[upper]-sorted[lower])*(index-lower)
  }
  const mean=sorted.reduce((sum,value)=>sum+value/sorted.length,0)
  const sd=sorted.length>1?Math.sqrt(sorted.reduce((sum,value)=>sum+(value-mean)**2,0)/(sorted.length-1)):null
  const q1=quantile(.25), q3=quantile(.75), median=quantile(.5)
  const fence=1.5*(q3-q1)
  const inside=sorted.filter(value=>value>=q1-fence&&value<=q3+fence)
  const outliers=sorted.filter(value=>value<q1-fence||value>q3+fence)
  return {count:sorted.length,mean,sd,sem:sd===null?null:sd/Math.sqrt(sorted.length),q1,q3,median,low:inside[0],high:inside.at(-1),outliers,min:sorted[0],max:sorted.at(-1)}
}
export function histogram(values,summary){
  if(!summary)return []
  const {min,max}=summary
  if(min===max)return [{x:min,y:values.length}]
  const bins=Math.min(24,Math.ceil(Math.sqrt(values.length)))
  const step=(max-min)/bins
  const counts=Array(bins).fill(0)
  values.forEach(value=>counts[Math.min(bins-1,Math.floor((value-min)/step))]++)
  return counts.map((y,i)=>({x:min+(i+.5)*step,y,from:min+i*step,to:min+(i+1)*step}))
}

// Integrate the piecewise-linear curve only within the observed domain.
export function calculus(points,lower=null,upper=null){
  const sorted=points.toSorted((a,b)=>a.x-b.x)
  if(sorted.length<2)return {error:'Für diese Rechnung sind mindestens zwei Punkte nötig.'}
  if(sorted.some((point,i)=>i>0&&point.x===sorted[i-1].x))
    return {error:'Mehrere Werte haben denselben X-Wert. Gruppiere oder mittlere diese Werte zuerst.'}
  const min=Math.max(lower??-Infinity,sorted[0].x)
  const max=Math.min(upper??Infinity,sorted.at(-1).x)
  if(min>=max)return {error:'Der X-Bereich muss mindestens einen Abschnitt der Messreihe enthalten.'}
  const integral=[], derivative=[], curve=[]
  let signed=0, area=0
  for(let i=1;i<sorted.length;i++){
    const a=sorted[i-1], b=sorted[i]
    const from=Math.max(min,a.x),to=Math.min(max,b.x)
    if(from>=to)continue
    const slope=(b.y-a.y)/(b.x-a.x)
    const y0=a.y+slope*(from-a.x), y1=a.y+slope*(to-a.x), width=to-from
    if(!integral.length){integral.push({x:from,y:0});curve.push({x:from,y:y0})}
    curve.push({x:to,y:y1})
    signed+=width*(y0+y1)/2
    const u=Math.abs(y0),v=Math.abs(y1)
    area+=y0*y1<0?width*(u*u+v*v)/(2*(u+v)):width*(u+v)/2
    integral.push({x:to,y:signed})
    derivative.push({x:(from+to)/2,y:slope})
  }
  return {integral,derivative,curve,signed,area,min,max}
}
