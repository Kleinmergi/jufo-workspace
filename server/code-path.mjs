export function validCodePath(path){
  return typeof path==='string'&&path.length<=180&&path.split('/').every(segment=>
    /^[a-z\d_.-]{1,80}$/i.test(segment)&&!segment.endsWith('.')&&segment.toLowerCase()!=='.git'&&
    !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment))
}
