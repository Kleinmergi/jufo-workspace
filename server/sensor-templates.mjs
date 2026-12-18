const boards = {
  esp32: {name:'ESP32 DevKitC (klassischer ESP32)', voltage:'3,3 V', digital:'GPIO 27', digitalCode:'27', adc:'GPIO 34', adcCode:'34', bits:12, sda:'GPIO 21', scl:'GPIO 22'},
  uno: {name:'Arduino Uno R3', voltage:'5 V', digital:'D2', digitalCode:'2', adc:'A0', adcCode:'A0', bits:10, sda:'A4 (SDA)', scl:'A5 (SCL)'}
}

const sensors = {
  blank: {
    name:'Eigener Sensor',
    purpose:'Messgröße und Einheit festlegen.',
    interface:'Serielle USB-Verbindung, 115200 Baud. CSV mit Semikolon.',
    calibration:'Referenzwert und Bedingungen festlegen.',
    tests:'Erst die serielle Verbindung prüfen. Danach Stromversorgung, Signal und Datenblatt des Sensors prüfen.',
    header:'zeit_ms',
    read:'Serial.println(millis());'
  },
  dht22: {
    name:'DHT22', purpose:'Lufttemperatur (°C) und relative Luftfeuchte (% rF).',
    parts:'DHT22, 10-kΩ-Pull-up (bei Modulen ggf. vorhanden).',
    protocol:'Digitales DHT-Protokoll',
    library:'DHT sensor library von Adafruit und Adafruit Unified Sensor',
    range:'Datenblatt des konkreten DHT22-Moduls prüfen.',
    resolution:'Ausgabeschritt des Sensors laut Datenblatt. Die CSV-Nachkommastellen sind kein Genauigkeitsnachweis.',
    calibration:'Mit einem Referenzthermo- und Hygrometer am gleichen Ort vergleichen. Vor dem Vergleich warten, bis sich beide Werte stabilisiert haben.',
    tests:'Mehrere Werte bei Raumtemperatur erfassen. Luftstrom, direkte Sonne und Wärme vom Board vermeiden.',
    interval:2500,
    header:'zeit_ms;temperatur_c;feuchte_prozent',
    includes:'#include <DHT.h>',
    globals:board=>`DHT sensor(${board.digitalCode}, DHT22);`,
    setup:'sensor.begin();',
    read:`const float temperatur = sensor.readTemperature();
const float feuchte = sensor.readHumidity();
if (!isnan(temperatur) && !isnan(feuchte)) {
  Serial.print(millis());
  Serial.print(';');
  Serial.print(temperatur, 1);
  Serial.print(';');
  Serial.println(feuchte, 1);
} else {
  Serial.println(F("# DHT22: kein Messwert"));
}`
  },
  ds18b20: {
    name:'DS18B20', purpose:'Temperatur (°C), etwa mit einer abgedichteten Sonde.',
    parts:'DS18B20 und 4,7-kΩ-Pull-up. Dreiadrige Versorgung verwenden.',
    protocol:'1-Wire',
    library:'OneWire und DallasTemperature',
    range:'Den zulässigen Bereich der konkreten Sonde prüfen. Bei Flüssigkeiten nur den laut Hersteller geeigneten Teil der Sonde eintauchen.',
    resolution:'Auf 12 Bit eingestellt, rechnerischer Schritt 0,0625 °C.',
    calibration:'Sonde und Referenzthermometer im selben stabilen Temperaturbad vergleichen. Mehrere Referenztemperaturen erfassen.',
    tests:'Nur eine Sonde für diesen Sketch anschließen. Bei Verbindungsfehlern Pull-up und Pinbelegung prüfen.',
    interval:2000,
    header:'zeit_ms;temperatur_c',
    includes:'#include <OneWire.h>\n#include <DallasTemperature.h>',
    globals:board=>`OneWire bus(${board.digitalCode});\nDallasTemperature sensor(&bus);`,
    setup:'sensor.begin();\nsensor.setResolution(12);',
    read:`sensor.requestTemperatures();
const float temperatur = sensor.getTempCByIndex(0);
if (temperatur != DEVICE_DISCONNECTED_C && !isnan(temperatur)) {
  Serial.print(millis());
  Serial.print(';');
  Serial.println(temperatur, 4);
} else {
  Serial.println(F("# DS18B20: kein Messwert"));
}`
  },
  bme280: {
    name:'BME280', purpose:'Lufttemperatur (°C), relative Luftfeuchte (% rF) und Luftdruck (hPa).',
    parts:'BME280-I²C-Modul. Die Vorlage prüft die Adressen 0x76 und 0x77.',
    protocol:'I²C', i2c:true,
    library:'Adafruit BME280 Library mit Adafruit Unified Sensor und Adafruit BusIO',
    range:'Temperatur-, Feuchte- und Druckbereich im Datenblatt des Moduls nachschlagen.',
    calibration:'Am selben Ort zur selben Zeit gegen Referenzgeräte prüfen. Für den Druck den tatsächlichen Stationsdruck vergleichen.',
    tests:'Prüfen, ob ein BME280 verbaut ist. Ein BMP280 hat keinen Luftfeuchtesensor.',
    header:'zeit_ms;temperatur_c;feuchte_prozent;druck_hpa',
    includes:'#include <Wire.h>\n#include <Adafruit_BME280.h>',
    globals:()=>'Adafruit_BME280 sensor;',
    setup:`if (!sensor.begin(0x76) && !sensor.begin(0x77)) {
  Serial.println(F("# BME280 nicht gefunden"));
  for (;;) delay(1000);
}`,
    read:`const float temperatur = sensor.readTemperature();
const float feuchte = sensor.readHumidity();
const float druck = sensor.readPressure() / 100.0f;
if (isfinite(temperatur) && isfinite(feuchte) && isfinite(druck) && druck > 0) {
  Serial.print(millis());
  Serial.print(';');
  Serial.print(temperatur, 2);
  Serial.print(';');
  Serial.print(feuchte, 2);
  Serial.print(';');
  Serial.println(druck, 2);
} else {
  Serial.println(F("# BME280: kein Messwert"));
}`
  },
  bh1750: {
    name:'BH1750', purpose:'Beleuchtungsstärke (lx).',
    parts:'BH1750-I²C-Modul. ADDR auf niedrigem Pegel für 0x23.',
    protocol:'I²C', i2c:true,
    library:'BH1750 von Christopher Laws',
    range:'Messbereich und untere Nachweisgrenze mit dem konkreten Modul prüfen.',
    resolution:'Der Sketch verwendet den hochauflösenden Modus. Die praktisch nutzbare Auflösung am Aufbau prüfen.',
    calibration:'Mit einem Luxmeter bei gleicher Ausrichtung und mehreren stabilen Lichtstärken vergleichen.',
    tests:'Sensor abdecken und danach bei stabiler Beleuchtung erneut messen. Für sehr dunkle Umgebungen zuerst die Nachweisgrenze ermitteln.',
    header:'zeit_ms;helligkeit_lx',
    includes:'#include <Wire.h>\n#include <BH1750.h>',
    globals:()=>'BH1750 sensor;',
    setup:`if (!sensor.begin(BH1750::CONTINUOUS_HIGH_RES_MODE, 0x23)) {
  Serial.println(F("# BH1750 nicht gefunden"));
  for (;;) delay(1000);
}
delay(250);`,
    read:`const float lux = sensor.readLightLevel();
if (lux >= 0) {
  Serial.print(millis());
  Serial.print(';');
  Serial.println(lux, 2);
} else {
  Serial.println(F("# BH1750: kein Messwert"));
}`
  },
  ldr: {
    name:'LDR (Fotowiderstand)', purpose:'Relative Helligkeit als ADC-Rohwert.',
    parts:'Fotowiderstand und 10-kΩ-Widerstand als Spannungsteiler.',
    protocol:'Analoger Eingang', analog:true,
    calibration:'Hell- und Dunkelwert bei festem Aufbau aufnehmen. Für Lux eine Kalibrierung gegen ein Luxmeter über mehrere Stufen durchführen.',
    tests:'Bei dieser Schaltung sollte der Rohwert im Hellen ansteigen. Sättigung sowie Schwankungen bei gleichbleibendem Licht prüfen.',
    header:'zeit_ms;helligkeit_roh',
    read:board=>`Serial.print(millis());\nSerial.print(';');\nSerial.println(analogRead(${board.adcCode}));`
  }
}

export const sensorBoards = Object.entries(boards).map(([id,board])=>[id,board.name])
export const standardSensors = Object.entries(sensors).map(([id,sensor])=>[id,sensor.name])
const pin = (from,to,note='')=>({from,to,note})
const indent = code=>code.split('\n').map(line=>'  '+line).join('\n')

export function sensorTemplate(boardId,sensorId){
  if(!Object.hasOwn(boards,boardId)||!Object.hasOwn(sensors,sensorId))return null
  const board=boards[boardId], sensor=sensors[sensorId]
  const esp=boardId==='esp32'
  const interval=sensor.interval??1000
  const power=sensor.i2c?'3,3 V':board.voltage
  const pins=[]
  if(sensor.i2c){
    const note=esp?'I²C-Pull-ups auf 3,3 V.':'Über einen bidirektionalen I²C-Pegelwandler, Uno-Seite 5 V und Sensorseite 3,3 V.'
    pins.push(pin('VCC',power,'Am Datenblatt des Moduls prüfen.'),pin('GND','GND','Gemeinsame Masse.'),pin('SDA',board.sda,note),pin('SCL',board.scl,note))
    if(sensorId==='bh1750')pins.push(pin('ADDR','GND','Für I²C-Adresse 0x23. Modulbeschaltung prüfen.'))
  }else if(sensor.analog){
    pins.push(pin('LDR','Zwischen '+power+' und Messknoten'),pin('10 kΩ','Zwischen Messknoten und GND'),pin('Messknoten',board.adc,'Maximal zulässige Eingangsspannung laut Board prüfen.'))
  }else if(sensorId!=='blank'){
    const resistance=sensorId==='ds18b20'?'4,7 kΩ':'10 kΩ'
    pins.push(pin('VCC',power,'Pinbelegung am konkreten Modul prüfen.'),pin('GND','GND'),pin('DATA',board.digital,`Pull-up ${resistance} zwischen DATA und VCC. Bei Modulen vorhandenen Pull-up prüfen.`))
  }
  const data={
    title:sensor.name+' · '+board.name, stage:'Entwurf', purpose:sensor.purpose,
    hardware:[board.name,sensor.parts,sensor.i2c&&!esp?'Bidirektionaler I²C-Pegelwandler für 5 V / 3,3 V.':''].filter(Boolean).join('\n'),
    interface:sensor.interface??`${sensor.protocol}. Seriell 115200 Baud, CSV mit Semikolon.`,
    range:sensor.analog?`0–${2**board.bits-1} ADC-Schritte. Nutzbaren Bereich am Aufbau prüfen.`:sensor.range??'',
    resolution:sensor.analog?`${board.bits} Bit ADC. Rohwerte als Schritte dokumentieren.`:sensor.resolution??'',
    uncertainty:'Herstellerangabe und eigene Vergleichsmessungen ergänzen.',
    calibration:sensor.calibration,
    sampling:`Pause zwischen Abfragen: ${(interval/1000).toLocaleString('de-DE')} s. Zeitstempel in ms seit dem Start. Zeilen mit # enthalten Statusmeldungen.`,
    tests:sensor.tests,
    pins
  }
  const setup=[
    'Serial.begin(115200);',
    sensor.i2c?(esp?`Wire.begin(21, 22);`:'Wire.begin();'):'',
    sensor.analog&&esp?'analogReadResolution(12);':'',
    sensor.setup,
    `Serial.println(F("${sensor.header}"));`
  ].filter(Boolean).join('\n')
  const sketch=[
    `// ${data.title}`, '// Den Anschlussplan im Sensorlabor vor dem Aufbau prüfen.',
    sensor.library?`// Bibliotheken in der Arduino IDE installieren: ${sensor.library}`:'',
    sensor.includes,
    sensor.globals?.(board),
    `void setup() {\n${indent(setup)}\n}`,
    `void loop() {\n${indent(typeof sensor.read==='function'?sensor.read(board):sensor.read)}\n  delay(${interval});\n}`
  ].filter(Boolean).join('\n\n')+'\n'
  return {data,sketch}
}
