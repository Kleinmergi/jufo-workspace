// Signal names refer to the component, not to any specific controller.
// The X40 rows follow the manufacturer pin order where the kit defines one.
const kit=[
  ['001','Temperatursensor DS18B20','DQ VCC GND','temperature','onewire'],
  ['002','Erschütterungsschalter','OUT VCC GND','switch','digital'],
  ['003','Hall-Magnetschalter','OUT VCC GND','temperature','digital'],
  ['004','Tastermodul','GND VCC OUT','switch','digital'],
  ['005','Infrarot-Sender','GND NC IN','light'],
  ['006','Passiver Piezo-Summer','GND VCC IN','sound'],
  ['009','RGB-LED (SMD)','GND G R B','light'],
  ['010','Lichtschranke','OUT VCC GND','optic','digital'],
  ['011','Zweifarben-LED (5 mm)','G R GND','light'],
  ['012','Aktiver Summer','GND VCC IN','sound'],
  ['013','NTC-Temperatursensor','GND VCC OUT','temperature','analog'],
  ['015','DHT11 Temperatur und Feuchte','GND VCC DATA','humidity'],
  ['016','RGB-LED (5 mm)','GND B R G','light'],
  ['017','Neigungsschalter','OUT VCC GND','switch','digital'],
  ['018','Fotowiderstandsmodul','GND VCC OUT','optic','analog'],
  ['019','5-V-Relaismodul','GND VCC IN NC COM NO','relay'],
  ['020','Neigungsschalter (Modulvariante)','GND VCC OUT','switch','digital'],
  ['021','Mini-Reedkontakt','GND VCC OUT','switch','digital'],
  ['022','Infrarot-Empfänger','OUT VCC GND','optic'],
  ['023','XY-Joystick','SW X Y GND VCC','joystick'],
  ['024','Linearer Hall-Sensor','DO VCC GND AO','optic','dual'],
  ['025','Reed-Magnetsensor','DO VCC GND AO','switch','dual'],
  ['026','Flammensensor','DO VCC GND AO','optic','dual'],
  ['027','Magic Light Cup','LED OUT VCC GND','light'],
  ['028','Thermistor mit Schaltausgang','DO VCC GND AO','temperature','dual'],
  ['029','Zweifarben-LED (3 mm)','G R GND','light'],
  ['031','Klopfsensor','GND VCC OUT','sound','digital'],
  ['032','Hindernisdetektor','EN OUT VCC GND','optic','digital'],
  ['033','Linienfolger','OUT VCC GND','optic','digital'],
  ['034','Siebenfarben-Blink-LED','GND VCC','light'],
  ['035','Analoger Magnetsensor','OUT VCC GND','temperature','analog'],
  ['036','Metall-Touchsensor','DO VCC GND AO','switch','dual'],
  ['037','Mikrofon (hohe Empfindlichkeit)','DO VCC GND AO','sound','dual'],
  ['038','Mikrofonmodul','DO VCC GND AO','sound','dual'],
  ['039','Optischer Pulssensor','GND VCC OUT','optic','analog'],
  ['040','Drehgeber','CLK DT SW VCC GND','joystick'],
  ['050','Ultraschall-Abstandssensor','GND ECHO TRIG VCC','ultrasound','ultrasound'],
  ['051','Pegelwandler (4 Kanäle)','HV GND LV HV1 HV2 HV3 HV4 LV1 LV2 LV3 LV4','chip'],
  ['052','Luftdrucksensor (BMP180/BMP280 je nach Kit)','5V GND SCL SDA 3V3','chip'],
  ['053','ADS1115 Analog-Digital-Wandler','VCC GND SCL SDA ADDR ALRT A0 A1 A2 A3','chip'],
  ['054','Fototransistor','OUT VCC GND','optic','analog']
]
const extras=[
  ['bme280','BME280','VCC GND SCL SDA','chip'],
  ['ne555','NE555','GND TRIG OUT RESET CONT THRES DISCH VCC','dip'],
  ['hc-sr04','HC-SR04','VCC TRIG ECHO GND','ultrasound','ultrasound'],
  ['sht31','SHT31','VCC GND SCL SDA ADDR ALERT','humidity'],
  ['mpu-6050','MPU-6050','VCC GND SCL SDA XDA XCL AD0 INT','chip'],
  ['bh1750','BH1750','VCC GND SCL SDA ADDR','optic']
]
export const hardwareGroups={kit:'Joy-IT X40',extra:'Weitere Bauteile'}
export const hardwareParts=Object.fromEntries([
  ...kit.map(([code,name,pins,art,model])=>['ky-'+code,'KY-'+code+' '+name,pins,art,model,'kit']),
  ...extras.map(row=>[...row.slice(0,4),row[4],'extra'])
].map(([id,name,pins,art,model,category])=>{
  const value=model==='onewire'?22:model==='ultrasound'?100:['analog','dual'].includes(model)?1:0
  return [id,{name,pins:pins.split(' '),art,model,category,value,label:id.toUpperCase()}]
}))
