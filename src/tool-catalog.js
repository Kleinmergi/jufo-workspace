export const categories = {
  simulation: 'Simulation & Teilchen',
  image: 'Bildanalyse & Mikroskopie',
  statistics: 'Messdaten & Statistik',
  ml: 'KI & Machine Learning',
  motion: 'Video, Audio & Signale',
  astronomy: 'Astronomie & FITS',
  electronics: 'Sensoren & Elektronik',
  earth: 'Karten, Umwelt & Klima',
  chemistry: 'Chemie & Moleküle',
  programming: 'Notebooks & Programmierung',
  engineering: 'CAD & Ingenieurwesen',
  research: 'Literatur & offene Daten'
}

export const modes = { native:'Im Workspace', web:'Browser', app:'App / Download', code:'Code / Bibliothek' }
export const nativeTools = [
  { id:'simulation', name:'Simulationslabor', category:'simulation', mode:'native', description:'Setze Körper, Planeten, Populationen und Reaktionswege ein und verändere ihre Parameter. Die Engines rechnen und zeichnen direkt im Browser.', keywords:'szene matter js astronomy engine biologische chemische physik simulation' },
  { id:'simulation-code', name:'Freier JavaScript-Editor', category:'simulation', mode:'native', description:'Programmiere eigene Gleichungen, Zufallsexperimente und Datenanalysen mit ODEX, Simple Statistics und seedrandom.', keywords:'programmieren differentialgleichung regression seed monte carlo schrittweite statistik' },
  { id:'partikel', name:'Partikelsimulation', category:'simulation', mode:'native', description:'Simuliere Brownsche Bewegung in 2D. Vergleiche die mittlere quadratische Verschiebung mit 4Dt und exportiere die Messreihe.', keywords:'diffusion brownsche bewegung zufallsbewegung partikel teilchen random walk msd csv' },
  { id:'bildanalyse', name:'Bildanalyse', category:'image', mode:'native', description:'Miss Helligkeit und Flächenanteile in Fotos. Wähle einen Bildausschnitt, prüfe einen Schwellenwert und exportiere das Histogramm.', keywords:'pixel jpg png intensität helligkeit foto roi maske helligkeitsprofil mikroskopie rgb csv' },
  { id:'sql', name:'SQL-Datenbanken', category:'statistics', mode:'native', module:'sql', description:'Lege im Projekt Tabellen an, verbinde sie mit JOINs und speichere Abfrageergebnisse als Messreihe.', keywords:'sqlite datenbank join abfrage sql relational' },
  { id:'dataset', name:'Messdaten & Diagramme', category:'statistics', mode:'native', module:'dataset', description:'Erfasse und vergleiche eure Messreihen mit Diagrammen, Modellanpassungen und Fehlerbalken.', keywords:'messdaten auswerten csv statistik regression' },
  { id:'sensor-dashboard', name:'Sensor-Dashboard', category:'electronics', mode:'native', module:'sensorDashboard', description:'Verbinde USB-Serial oder Messreihen mit Rechen- und Anzeigeknoten. Stelle Live-Werte dar und sende bei Bedarf Befehle.', keywords:'phyphox live dashboard sensoren knoten node usb esp32 arduino' },
  { id:'sensor', name:'Sensorlabor', category:'electronics', mode:'native', module:'sensor', description:'Baue und dokumentiere Schaltungen, teste Sensoren und simuliere Arduino-Sketches im Projekt.', keywords:'steckbrett sensor mikrocontroller uno schaltplan arduino' },
  { id:'ide', name:'Code-IDE', category:'programming', mode:'native', module:'ide', description:'Verwalte Code-Dateien, die zu eurem Projekt gehören.', keywords:'programmieren editor projekt dateien sketch arduino' }
]

// Format per category: name | access | official entry point | task | search terms | optional source repository.
const entries = {
simulation: `
PhET · Ideales Gas|web|https://phet.colorado.edu/de/simulations/gas-properties|Untersuche Druck, Temperatur und Volumen mit einem Teilchenmodell.|teilchensimulation gaskinetik stöße
PhET · Teilchenzustände|web|https://phet.colorado.edu/de/simulations/states-of-matter|Vergleiche Bewegung und Anordnung der Teilchen beim Erwärmen und Abkühlen.|aggregatzustände phase
PhET · Reversible Reaktionen|web|https://phet.colorado.edu/de/simulations/reversible-reactions|Erkunde Aktivierungsenergie und chemisches Gleichgewicht im Teilchenmodell.|reaktion kinetik energie
NetLogo Web|web|https://www.netlogoweb.org/launch|Starte oder verändere agentenbasierte Modelle zu Ausbreitung, Populationen und Schwärmen.|agenten schwarm räuber beute|https://github.com/NetLogo/Tortoise
The Physics Aviary|web|https://www.thephysicsaviary.com/|Starte virtuelle Physiklabore und erfasse Werte für eigene Diagramme.|mechanik elektrik labor physik
myPhysicsLab|web|https://www.myphysicslab.com/|Untersuche Pendel, Kollisionen und gekoppelte mechanische Systeme.|chaos schwingung doppelpendel|https://github.com/myphysicslab/myphysicslab
oPhysics|web|https://ophysics.com/|Erkunde Mechanik, Elektrizität, Optik und Wellen mit interaktiven Simulationen.|brechung interferenz mechanik
Algodoo|app|https://www.algodoo.com/|Baue ein Experiment mit starren Körpern, Federn und Gelenken in 2D.|sandbox physik reibung kollision
LAMMPS|code|https://www.lammps.org/|Simuliere die Molekulardynamik von Stoffen und Materialmodellen.|md materialwissenschaft potential|https://github.com/lammps/lammps
HOOMD-blue|code|https://hoomd-blue.readthedocs.io/|Modelliere Teilchen, Kolloide und weiche Materie mit Python.|md kolloide simulation|https://github.com/glotzerlab/hoomd-blue
REBOUND|code|https://rebound.readthedocs.io/|Rechne Bahnen und gegenseitige Gravitation für N-Körper-Systeme.|planeten n-body gravitation|https://github.com/hannorein/rebound
SimPy|code|https://simpy.readthedocs.io/|Simuliere Warteschlangen, Ressourcen und Abläufe mit diskreten Ereignissen.|ereignisse warteschlange modell
Energy2D|app|https://energy.concord.org/energy2d/|Vergleiche Wärmeleitung und Strömung in zweidimensionalen Aufbauten.|wärme konvektion temperatur wärmebild
`,
image: `
Fiji / ImageJ|app|https://imagej.net/software/fiji/|Miss Bildgrößen, segmentiere Objekte und zähle Partikel mit Analyze Particles.|partikel zählen bildstapel mikroskopie schwellenwert tiff|https://github.com/fiji/fiji
ImageJ.JS|web|https://ij.imjoy.io/|Öffne ImageJ im Browser für Bildmessung, Histogramme und Filter.|partikel zählen pixel tiff mikroskopie|https://github.com/imjoy-team/imagej.js
ilastik|app|https://www.ilastik.org/|Markiere Beispielregionen und trainiere eine interaktive Pixelklassifikation.|segmentierung segmentieren maske bild klassifizieren|https://github.com/ilastik/ilastik
CellProfiler|app|https://cellprofiler.org/|Analysiere Bildserien mit wiederverwendbaren Workflows für Objekte und Messgrößen.|stapel mikroskopie objektzählung|https://github.com/CellProfiler/CellProfiler
napari|app|https://napari.org/|Sichte mehrdimensionale Bilddaten, annotiere Regionen und inspiziere Bildstapel.|3d bildstapel fluorescence tiff|https://github.com/napari/napari
QuPath|app|https://qupath.github.io/|Erkunde hochauflösende Mikroskopiepräparate und vermesse Regionen.|mikroskopie annotation bildregion|https://github.com/qupath/qupath
Icy|app|https://icy.bioimageanalysis.org/|Untersuche Mikroskopiebilder mit Plugins für Segmentierung und Tracking.|mikroskopie bildstapel
scikit-image|code|https://scikit-image.org/|Filtere, segmentiere und vermesse Bilder mit Python.|regionprops kantenerkennung schwellenwert|https://github.com/scikit-image/scikit-image
OpenCV|code|https://opencv.org/|Erkenne Konturen, verfolge Objekte und kalibriere Kameras mit Code.|computer vision kamera tracking kontur|https://github.com/opencv/opencv
CVAT|web|https://www.cvat.ai/|Beschrifte Bild- und Videoobjekte für eigene Trainingsdatensätze. Der Onlinedienst benötigt ein Konto.|annotation bounding box labeling|https://github.com/cvat-ai/cvat
ExifTool|code|https://exiftool.org/|Lies Belichtungszeit, ISO, Aufnahmezeit und andere Bildmetadaten aus.|exif metadata fotografieren|https://github.com/exiftool/exiftool
OME Bio-Formats|code|https://www.openmicroscopy.org/bio-formats/|Öffne proprietäre Mikroskopieformate und übernimm Metadaten in Fiji oder Java.|czi lif nd2 ome tiff|https://github.com/ome/bioformats
`,
statistics: `
CODAP|web|https://codap.concord.org/app/|Ziehe Messspalten in Diagramme und erkunde Zusammenhänge interaktiv.|csv streudiagramm auswertung schule|https://github.com/concord-consortium/codap
GeoGebra · Grafikrechner|web|https://www.geogebra.org/graphing|Zeichne Funktionen und vergleiche Modelle mit Messpunkten.|fit funktion regression
WebPlotDigitizer|web|https://automeris.io/|Digitalisiere Datenpunkte aus Bildern veröffentlichter Diagramme.|plot diagramm digitalisieren csv|https://github.com/automeris-io/WebPlotDigitizer
jamovi|app|https://www.jamovi.org/|Berechne deskriptive Statistik, Korrelationen und Gruppenvergleiche.|t-test anova statistik boxplot|https://github.com/jamovi/jamovi
JASP|app|https://jasp-stats.org/|Führe klassische und bayessche statistische Analysen mit Oberfläche aus.|t-test bayes anova regression|https://github.com/jasp-stats/jasp-desktop
LibreOffice Calc|app|https://www.libreoffice.org/discover/calc/|Bereinige Tabellen und baue Formeln, Pivot-Tabellen und Diagramme.|xlsx ods csv dezimalkomma
OpenRefine|app|https://openrefine.org/|Bereinige uneinheitliche Schreibweisen, Duplikate und Kategorien in Tabellen.|daten putzen csv vereinheitlichen|https://github.com/OpenRefine/OpenRefine
Veusz|app|https://veusz.github.io/|Erstelle wissenschaftliche Grafiken mit Fehlerbalken und mehreren Achsen.|diagramm export svg vektor|https://github.com/veusz/veusz
R|code|https://www.r-project.org/|Analysiere Messdaten mit statistischen Modellen und reproduzierbaren Skripten.|regression statistik rstudio
pandas|code|https://pandas.pydata.org/|Importiere, gruppiere und kombiniere Tabellen in Python.|csv excel zeitreihe aggregation|https://github.com/pandas-dev/pandas
SciPy|code|https://scipy.org/|Passe Modelle an, filtere Signale und berechne statistische Tests.|curve fit fft signal scipy optimize|https://github.com/scipy/scipy
Matplotlib|code|https://matplotlib.org/|Erstelle reproduzierbare Diagramme, Fehlerbalken und Histogramme in Python.|plot datenvisualisierung grafik|https://github.com/matplotlib/matplotlib
Plotly Python|code|https://plotly.com/python/|Erstelle interaktive Diagramme mit Zoom, Hoverwerten und 3D-Ansichten.|dashboard plot zeitreihe plotly express|https://github.com/plotly/plotly.py
statsmodels|code|https://www.statsmodels.org/|Schätze und prüfe Regressions- oder Zeitreihenmodelle in Python.|regression konfidenzintervall ols|https://github.com/statsmodels/statsmodels
`,
ml: `
Orange Data Mining|app|https://orangedatamining.com/download/|Verbinde Bausteine für CSV-Import, Datenvisualisierung, Klassifikation und Modellvergleich.|no-code confusion matrix clustering baum modell trainieren|https://github.com/biolab/orange3
TensorFlow|code|https://www.tensorflow.org/install|Trainiere und verwende neuronale Netze mit Python und Keras.|deep learning bildklassifikation keras ki|https://github.com/tensorflow/tensorflow
TensorFlow.js · Demos|web|https://www.tensorflow.org/js/demos|Probiere JavaScript-Modelle für Bilder und weitere Daten im Browser aus.|tfjs ki browser kamera ml|https://github.com/tensorflow/tfjs
TensorFlow Playground|web|https://playground.tensorflow.org/|Beobachte, wie ein neuronales Netz zweidimensionale Beispieldaten klassifiziert.|neuronales netz entscheidungsgrenze einstieg|https://github.com/tensorflow/playground
Teachable Machine|web|https://teachablemachine.withgoogle.com/|Trainiere einfache Klassifikatoren für Bilder, Audio und Körperhaltungen mit eigenen Beispielen.|no-code ki ohne programmieren video audio|https://github.com/googlecreativelab/teachablemachine-community
KNIME Analytics Platform|app|https://www.knime.com/knime-analytics-platform|Baue visuelle Analysepipelines für Datenaufbereitung und Modellbewertung.|no-code workflow klassifizieren csv|https://github.com/knime
Weka|app|https://ml.cms.waikato.ac.nz/weka/|Vergleiche Klassifikatoren, Cluster und Attributauswahl per Oberfläche.|decision tree arff modelle vergleichen|https://github.com/Waikato/weka-trunk
scikit-learn|code|https://scikit-learn.org/|Trainiere und evaluiere Modelle für Klassifikation, Regression und Clustering.|random forest testdaten kreuzvalidierung ki|https://github.com/scikit-learn/scikit-learn
PyTorch|code|https://pytorch.org/|Entwickle und trainiere neuronale Netze in Python.|deep learning tensors gpu ki|https://github.com/pytorch/pytorch
Hugging Face Spaces|web|https://huggingface.co/spaces|Probiere veröffentlichte ML-Demos aus. Datenverarbeitung und Kontopflicht hängen von der jeweiligen Demo ab.|ki demos bild text audio
XGBoost|code|https://xgboost.readthedocs.io/|Trainiere Gradient-Boosting-Modelle für strukturierte Messdaten.|tabellen regression entscheidungsbäume|https://github.com/dmlc/xgboost
`,
motion: `
Tracker Video Analysis|app|https://physlets.org/tracker/|Kalibriere Versuchsvideos und verfolge Position und Geschwindigkeit über die Zeit.|bewegungsanalyse video wurf trajektorie csv|https://github.com/OpenSourcePhysics/tracker
Kinovea|app|https://www.kinovea.org/|Miss Winkel, Strecken und Zeiten in Videos. Vor allem für Windows geeignet.|sport bewegungsanalyse video tracking
Audacity|app|https://www.audacityteam.org/|Zeichne Audio auf, markiere Zeitbereiche und ermittle Frequenzen per Spektrumanalyse.|fft ton schall frequenz wav|https://github.com/audacity/audacity
Sonic Visualiser|app|https://www.sonicvisualiser.org/|Untersuche Audio mit Spektrogrammen und annotiere Ereignisse.|schall akustik frequenz spektrum|https://github.com/sonic-visualiser/sonic-visualiser
Praat|app|https://www.fon.hum.uva.nl/praat/|Untersuche Sprachaufnahmen mit Formanten, Tonhöhe und Spektrogramm.|sprache stimme phonetik|https://github.com/praat/praat
FFmpeg|code|https://ffmpeg.org/|Extrahiere Einzelbilder oder Audiospuren und konvertiere Aufnahmen in passende Formate.|video mp4 wav zeitstempel|https://github.com/FFmpeg/FFmpeg
librosa|code|https://librosa.org/|Berechne Audio-Merkmale und Zeit-Frequenz-Darstellungen in Python.|fft mel spectrogram sound mfcc|https://github.com/librosa/librosa
trackpy|code|https://soft-matter.github.io/trackpy/|Verfolge viele Partikel über Bildserien und berechne ihre Verschiebungen.|partikel zählen tracking diffusion trajektorie|https://github.com/soft-matter/trackpy
`,
astronomy: `
NASA FViewer|web|https://heasarc.gsfc.nasa.gov/Tools/fviewer/|Öffne und erkunde astronomische FITS-Bilder und Tabellen im Browser.|fits öffnen header bild
Siril|app|https://siril.org/|Kalibriere, registriere und stacke eigene Astroaufnahmen.|fits stacking dark flat bias lichtverschmutzung|https://gitlab.com/free-astro/siril
AstroImageJ|app|https://astroimagej.com/|Miss Sternhelligkeiten per Aperturphotometrie und erstelle Lichtkurven.|fits photometrie exoplaneten sternhelligkeit|https://github.com/AstroImageJ/astroimagej
SAOImage DS9|app|https://sites.google.com/cfa.harvard.edu/saoimageds9|Sieh FITS-Bilder mit verschiedenen Skalierungen an und markiere Messregionen.|fits öffnen roi wcs pixel|https://github.com/SAOImageDS9/SAOImageDS9
Aladin Lite|web|https://aladin.cds.unistra.fr/AladinLite/|Vergleiche Himmelspositionen mit professionellen Himmelsdurchmusterungen.|himmelsatlas survey koordinaten|https://github.com/cds-astro/aladin-lite
Stellarium Web|web|https://stellarium-web.org/|Prüfe Sternbilder, Planeten und die Orientierung am Himmel für eine Beobachtungszeit.|himmelskarte mond beobachtung|https://github.com/Stellarium/stellarium-web-engine
Astrometry.net|web|https://nova.astrometry.net/|Bestimme Himmelskoordinaten einer Aufnahme per Plate Solving. Bilder gehen an den Dienst.|platesolve bild astrofoto wcs upload|https://github.com/dstndstn/astrometry.net
Astropy|code|https://www.astropy.org/|Lies FITS, konvertiere Einheiten und rechne astronomische Koordinaten um.|fits öffnen python wcs header|https://github.com/astropy/astropy
Photutils|code|https://photutils.readthedocs.io/|Schätze den Bildhintergrund und miss Quellenhelligkeit in Astroaufnahmen.|himmelshelligkeit light pollution lichtverschmutzung hintergrund fits|https://github.com/astropy/photutils
AAVSO Light Curve Generator|web|https://www.aavso.org/LCGv2/|Vergleiche öffentlich gemeldete Helligkeitsmessungen veränderlicher Sterne.|lichtkurve variable stars photometrie
`,
electronics: `
phyphox|app|https://phyphox.org/|Erfasse Beschleunigung, Schall oder Magnetfelder mit Smartphone-Sensoren und exportiere Messwerte.|handy bluetooth sensorik csv beschleunigung|https://github.com/phyphox
Arduino Serial Plotter|app|https://docs.arduino.cc/software/ide-v2/tutorials/ide-v2-serial-plotter/|Zeichne serielle Messdaten als Live-Kurve in der Arduino IDE.|usb zeitreihe esp32 serial|https://github.com/arduino/arduino-ide
CircuitJS / Falstad|web|https://www.falstad.com/circuit/circuitjs.html|Teste Schaltungen und beobachte Spannungen und Ströme im Browser.|spice rc kondensator widerstand schaltplan|https://github.com/sharpie7/circuitjs1
Wokwi|web|https://wokwi.com/|Simuliere Arduino, ESP32 und digitale Sensoraufbauten im Browser.|mikrocontroller i2c esp32 arduino
KiCad|app|https://www.kicad.org/|Zeichne Schaltpläne, simuliere Netze und entwickle Leiterplatten.|pcb spice schaltung
ngspice|code|https://ngspice.sourceforge.io/|Berechne Arbeitspunkte, Frequenzgänge und Übergangsvorgänge aus Netzlisten.|spice ac dc transient elektronik
PulseView / sigrok|app|https://sigrok.org/wiki/PulseView|Sieh digitale Signale eines Logikanalysators und dekodiere Busprotokolle.|i2c spi uart logikanalysator
PlotJuggler|app|https://plotjuggler.io/|Vergleiche CSV-Zeitreihen oder live eingehende Telemetrie interaktiv.|sensor csv ros zeitreihe|https://github.com/facontidavide/PlotJuggler
micro:bit Data Logger|web|https://makecode.microbit.org/reference/datalogger|Programmiere eine Messwertaufzeichnung direkt auf dem micro:bit V2.|sensoren datenlogger microbit tabellen
`,
earth: `
QGIS|app|https://qgis.org/|Kombiniere Messorte, Geodaten und Raster in Karten und führe räumliche Analysen durch.|gis shapefile geojson geotiff karte|https://github.com/qgis/QGIS
NASA Worldview|web|https://worldview.earthdata.nasa.gov/|Vergleiche Satellitenbilder für Wolken, Vegetation und nächtliche Beleuchtung.|satellit viirs black marble lichtverschmutzung himmelshelligkeit|https://github.com/nasa-gibs/worldview
EOG VIIRS Nighttime Lights|web|https://eogdata.mines.edu/products/vnl/|Suche kalibrierte Nachtlicht-Raster. Einzelne Produkte erfordern einen Login.|nachtlicht viirs lichtverschmutzung geotiff
Copernicus Browser|web|https://browser.dataspace.copernicus.eu/|Erkunde Sentinel-Aufnahmen und vergleiche Flächen, Vegetation und Landnutzung.|satellitenbilder ndvi sentinel
DWD Climate Data Center|web|https://opendata.dwd.de/climate_environment/CDC/|Lade deutsche Stations- und Rasterdaten für Wetter- und Klimavergleiche.|wetter temperatur niederschlag wolken deutschland csv
Open-Meteo Historical Weather|web|https://open-meteo.com/en/docs/historical-weather-api|Rufe historische Wetter-Zeitreihen aus Reanalysedaten für Orte ab.|wetter wolken lichtverschmutzung temperatur api
GBIF|web|https://www.gbif.org/|Suche dokumentierte Artenbeobachtungen und vergleiche räumliche Verbreitungen.|biodiversität natur arten geodaten
iNaturalist|web|https://www.inaturalist.org/observations|Erkunde öffentlich geteilte Naturbeobachtungen auf Karten.|arten pflanzen tiere biodiversität|https://github.com/inaturalist/inaturalist
GDAL|code|https://gdal.org/|Wandle Raster- und Vektordaten um oder projiziere Geodaten neu.|geojson geotiff raster epsg|https://github.com/OSGeo/gdal
GeoPandas|code|https://geopandas.org/|Führe räumliche Abfragen und Kartenanalysen in Python aus.|gis kartendaten geojson python|https://github.com/geopandas/geopandas
uMap|web|https://umap.openstreetmap.fr/|Markiere Forschungsstandorte auf einer Karte und visualisiere GeoJSON oder GPX.|messorte gps standorte karte openstreetmap|https://github.com/umap-project/umap
`,
chemistry: `
PubChem|web|https://pubchem.ncbi.nlm.nih.gov/|Suche Stoffdaten, Strukturformeln und Quellen zu chemischen Verbindungen.|cas stoff eigenschaften chemie
NIST Chemistry WebBook|web|https://webbook.nist.gov/chemistry/|Suche Referenzspektren und thermochemische Messdaten.|ir massenspektrum spektren
MolView|web|https://molview.org/|Zeichne Strukturformeln und sieh Moleküle in 3D an.|molekül modell struktur|https://github.com/molview/molview
Avogadro|app|https://avogadro.cc/|Baue kleine Moleküle und untersuche Geometrie, Bindungslängen und Winkel.|3d molekül chemie pdb xyz|https://github.com/OpenChemistry/avogadrolibs
Open Babel|code|https://openbabel.org/|Konvertiere chemische Strukturdateien zwischen Formaten wie SDF und XYZ.|molekül format sdf xyz|https://github.com/openbabel/openbabel
Spectragryph|app|https://www.effemm2.de/spectragryph/|Öffne, normalisiere und vergleiche Spektren sowie Peakpositionen.|spektroskopie spektralanalyse ir raman uv-vis
PhET · Lösungen|web|https://phet.colorado.edu/de/simulations/concentration|Erkunde den Zusammenhang zwischen Stoffmenge, Volumen und Konzentration.|verdünnung molarität chemie
`,
programming: `
JupyterLite|web|https://jupyter.org/try-jupyter/lab/|Starte ein Python-Notebook im Browser. Teile der Python-Paketwelt stehen dort zur Verfügung.|notebook ipynb python offline wasm|https://github.com/jupyterlite/jupyterlite
JupyterLab|app|https://jupyter.org/install|Kombiniere Python-Code, Tabellen, Bilder und Erklärungen in Notebooks.|reproduzierbarkeit notebook python lokal|https://github.com/jupyterlab/jupyterlab
Google Colab|web|https://colab.research.google.com/|Führe Python-Notebooks in der Cloud aus. Zum Arbeiten ist ein Google-Konto erforderlich.|cloud gpu python notebook
Observable|web|https://observablehq.com/|Entwickle interaktive Datenvisualisierungen mit JavaScript-Notebooks.|js d3 daten interaktiv
Quarto|code|https://quarto.org/|Erzeuge reproduzierbare Forschungsberichte aus Text, Code und Ergebnissen.|berichte markdown pdf html literate programming|https://github.com/quarto-dev/quarto-cli
NumPy|code|https://numpy.org/|Rechne mit Arrays, Matrizen, Zufallszahlen und numerischen Daten.|python matrix zufall simulation|https://github.com/numpy/numpy
GNU Octave|app|https://octave.org/|Rechne numerisch mit Matrizen und erstelle Diagramme mit MATLAB-ähnlicher Syntax.|numerik lineare algebra numerische mathematik
Julia|code|https://julialang.org/|Programmiere numerische Berechnungen und Simulationen in Julia.|wissenschaftliches rechnen julia differentialgleichungen|https://github.com/JuliaLang/julia
`,
engineering: `
FreeCAD|app|https://www.freecad.org/|Konstruiere parametrische Teile und exportiere STEP- oder STL-Modelle.|cad 3d druck konstruktion|https://github.com/FreeCAD/FreeCAD
Onshape|web|https://www.onshape.com/|Konstruiere im Browser mit einem Konto. Prüfe die Sichtbarkeit von Dokumenten deines Tarifs.|cad browser 3d druck
OpenSCAD|app|https://openscad.org/|Beschreibe parametrische 3D-Druckteile mit Code.|cad stl modell skript|https://github.com/openscad/openscad
Gmsh|app|https://gmsh.info/|Erzeuge Netze für Finite-Elemente- und Strömungssimulationen.|mesh fem cfd netzgenerierung
OpenFOAM|code|https://openfoam.org/|Berechne Strömungen und Wärmetransport numerisch.|cfd strömung fluiddynamik
ParaView|app|https://www.paraview.org/|Visualisiere Simulationsergebnisse als Schnitte, Vektoren und Stromlinien.|vtk cfd fem mesh 3d|https://github.com/Kitware/ParaView
OpenModelica|app|https://openmodelica.org/|Modelliere gekoppelte technische Systeme mit Gleichungen und Blöcken.|modelica regelung dynamik systemsimulation|https://github.com/OpenModelica/OpenModelica
PrusaSlicer|app|https://www.prusa3d.com/page/prusaslicer_424/|Bereite STL/3MF-Modelle für den 3D-Druck vor und kontrolliere Werkzeugpfade.|3d druck gcode slicer|https://github.com/prusa3d/PrusaSlicer
`,
research: `
Zotero|app|https://www.zotero.org/|Sammle Quellen, importiere bibliografische Daten und erstelle Literaturverzeichnisse.|zitate doi literatur bibtex|https://github.com/zotero/zotero
JabRef|app|https://www.jabref.org/|Pflege BibTeX- oder BibLaTeX-Literaturverzeichnisse.|quellen latex bibtex|https://github.com/JabRef/jabref
OpenAlex|web|https://openalex.org/|Recherchiere Publikationen, Forschende und Zitationsbeziehungen.|literatur papers doi recherche
Crossref Metadata Search|web|https://search.crossref.org/|Suche bibliografische Angaben und vergleiche DOI-Einträge.|zitieren paper metadaten
BASE|web|https://www.base-search.net/|Finde wissenschaftliche Dokumente aus Hochschul- und Forschungsrepositorien.|literatur open access recherche
Zenodo|web|https://zenodo.org/|Suche offene Datensätze, Software und Publikationen mit DOI.|daten recherche zitieren|https://github.com/zenodo/zenodo
Open Science Framework|web|https://osf.io/|Recherchiere offene Forschungsprojekte, Materialien und Präregistrierungen.|osf forschung offene daten
Our World in Data|web|https://ourworldindata.org/|Finde aufbereitete Vergleichsdaten zu Umwelt, Energie und Gesellschaft.|csv indikator diagramme open data|https://github.com/owid/owid-grapher
GovData|web|https://www.govdata.de/|Suche nach offenen Verwaltungsdaten aus Deutschland.|deutschland kommune statistik open data
`
}

export const tools = [...nativeTools, ...Object.entries(entries).flatMap(([category, rows]) =>
  rows.trim().split('\n').map(line => {
    const [name, mode, url, description, keywords, repository] = line.split('|')
    return { id:url, name, category, mode, url, description, keywords, repository }
  })
)]

export const startingPoints = [
  { label:'Partikel simulieren', category:'simulation' },
  { label:'Partikel zählen', query:'partikel zählen' },
  { label:'FITS öffnen', query:'fits öffnen' },
  { label:'Messdaten auswerten', category:'statistics' },
  { label:'KI ohne Code', query:'no-code' }
]
