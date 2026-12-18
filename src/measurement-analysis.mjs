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
