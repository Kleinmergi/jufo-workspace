// LDR (Fotowiderstand) · Arduino Uno R3

// Den Anschlussplan im Sensorlabor vor dem Aufbau prüfen.

void setup() {
  Serial.begin(115200);
  Serial.println(F("zeit_ms;helligkeit_roh"));
}

void loop() {
  Serial.print(millis());
  Serial.print(';');
  Serial.println(analogRead(A0));
  delay(1000);
}
