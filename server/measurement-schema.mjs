export const fieldKinds={number:'Zahl',text:'Text',choice:'Auswahl',date:'Datum',time:'Uhrzeit'}
export function numeric(value){
  const text=String(value??'').trim().replace(',','.')
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)&&Number.isFinite(Number(text))?Number(text):null
}
export function measurementIssue(column,value){
  if(!value)return column.required?'ist ein Pflichtfeld':''
  if(column.kind==='number'&&numeric(value)===null)return 'braucht einen gültigen Zahlenwert'
  if(column.kind==='choice'&&!column.choices?.includes(value))return 'braucht eine Auswahl aus der Liste'
  if(column.kind==='date'){
    const date=new Date(value+'T00:00:00Z')
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==value)return 'braucht ein gültiges Datum'
  }
  if(column.kind==='time'&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return 'braucht eine Uhrzeit (HH:MM)'
  return ''
}
export const columnLabel=column=>column.name+(column.unit?' ['+column.unit+']':'')
