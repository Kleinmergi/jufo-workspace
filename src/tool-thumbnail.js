export function captureToolThumbnail(url){
  return new Promise(resolve=>{
    const frame=document.createElement('iframe')
    frame.title='Vorschaubild wird erstellt'
    frame.setAttribute('sandbox','allow-scripts')
    frame.setAttribute('aria-hidden','true')
    frame.tabIndex=-1
    frame.className='project-tool-capture'
    frame.src=url+'?capture=1'
    function finish(image){
      clearTimeout(timer)
      window.removeEventListener('message',receive)
      frame.remove()
      resolve(image)
    }
    function receive(event){
      if(event.origin!=='null'||event.source!==frame.contentWindow||event.data?.type!=='jufo-app-thumbnail')return
      const source=event.data.image
      if(typeof source!=='string'||!source.startsWith('data:image/svg+xml')||source.length>4_000_000){finish('');return}
      const image=new Image()
      image.onload=()=>{
        try{
          const canvas=document.createElement('canvas')
          canvas.width=480
          canvas.height=270
          canvas.getContext('2d').drawImage(image,0,0,480,270)
          finish(canvas.toDataURL('image/jpeg',.78))
        }catch{finish('')}
      }
      image.onerror=()=>finish('')
      image.src=source
    }
    const timer=setTimeout(()=>finish(''),6500)
    window.addEventListener('message',receive)
    document.body.append(frame)
  })
}

export async function prepareToolThumbnail(file){
  if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type))
    throw new Error('Wähle ein Vorschaubild als PNG, JPEG, WebP oder GIF.')
  if(file.size>10*1024*1024)throw new Error('Das Vorschaubild darf höchstens 10 MiB groß sein.')
  const bitmap=await createImageBitmap(file).catch(()=>{throw new Error('Das Vorschaubild konnte nicht gelesen werden.')})
  try{
    const canvas=document.createElement('canvas')
    canvas.width=480
    canvas.height=270
    const context=canvas.getContext('2d')
    const scale=Math.max(canvas.width/bitmap.width,canvas.height/bitmap.height)
    const width=bitmap.width*scale,height=bitmap.height*scale
    context.fillStyle='#fff'
    context.fillRect(0,0,canvas.width,canvas.height)
    context.drawImage(bitmap,(canvas.width-width)/2,(canvas.height-height)/2,width,height)
    return canvas.toDataURL('image/jpeg',.82)
  }finally{bitmap.close()}
}
