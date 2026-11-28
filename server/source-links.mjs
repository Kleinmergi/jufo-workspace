export const importLinkLimit=100
export const importTextLimit=240000

function webUrl(value){
  if(typeof value!=='string'||!value||value.length>2048||!/^https?:\/\//i.test(value)||/\s/.test(value))return null
  try{
    const url=new URL(value)
    return url.username||url.password?null:url
  }catch{return null}
}

export function parseSourceLinks(text,existingUrls=[]){
  const entries=[], errors=[]
  let duplicates=0
  if(typeof text!=='string'||text.length>importTextLimit){
    return {entries,duplicates,errors:['Die Linkliste ist zu lang. Teile sie in kleinere Listen auf.']}
  }
  const lines=text.split(/\r?\n/).map((line,index)=>({text:line.trim(),number:index+1})).filter(line=>line.text)
  if(lines.length>importLinkLimit){
    return {entries,duplicates,errors:[`Pro Import sind bis zu ${importLinkLimit} Links möglich.`]}
  }
  const seen=new Set(existingUrls.map(value=>webUrl(value)?.href).filter(Boolean))
  for(const line of lines){
    const bareUrl=webUrl(line.text)
    const separator=bareUrl?-1:line.text.search(/[|\t]/)
    const title=separator<0?'':line.text.slice(0,separator).trim()
    const url=bareUrl||(separator<0?null:webUrl(line.text.slice(separator+1).trim()))
    if(!url){
      errors.push(`Zeile ${line.number}: Gib eine vollständige Webadresse mit https:// oder http:// an.`)
      continue
    }
    if(seen.has(url.href)){
      duplicates++
      continue
    }
    seen.add(url.href)
    const address=url.host+(url.pathname==='/'?'':url.pathname)+url.search+url.hash
    entries.push({title:(title||address).slice(0,240),url:url.href})
  }
  return {entries,duplicates,errors}
}
