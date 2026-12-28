
Shifts ist ein kollaboratives Schichtplanungstool, das auf größtmögliche Zugänglichkeit ausgelegt ist. Die Erfahrung zeigt, dass die Organisation größerer Gruppen dann am besten gelingt, wenn alle Beteiligten die Daten eigenständig bearbeiten können. Beispiele für dieses Prinzip sind etwa Etherpad oder webbasierte Tabellenkalkulations-Tools.

**Für Nutzende** Du willst nur eine Erklärung haben, wie du dich in Schichten eintragen kannst? Dann springe direkt zu [für Nutzende](#für-nutzende).

## Einführung

### Hintergrund und Ziele

Das Programm wurde entwickelt, weil bisherige Schichtplanungstools den Anforderungen größerer und komplexer organisierter kollektiver Veranstaltungen nicht gerecht wurden.

- Für Personen, die eine Schicht übernehmen möchten, soll das Tool _so einfach wie möglich zu bedienen_ sein. Je niedriger die Einstiegshürden, desto wahrscheinlicher ist es, dass Interessierte sich tatsächlich in eine oder mehrere Schichten eintragen. Shifts benötigt von Helfenden lediglich einen Namen – keine E-Mail-Adresse, kein Login.
- Kollaborative und kollektive Organisationsprozesse sollen vollständig abgebildet werden können. Die Applikation macht _bewusst möglichst wenig Vorgaben_ darüber, wie die Schichtplanung und -vergabe konkret gestaltet wird.
- Die Applikation soll auch auf Smartphones intuitiv und komfortabel bedienbar sein.
- Die Verwaltung _vieler Schichten_ soll problemlos möglich sein, ohne dass die Übersichtlichkeit und Kompaktheit der Darstellung darunter leidet.
- Organisator:innen (Admins) sollen durch umfangreiche Filter-, Export- und Berichtsfunktionen optimal unterstützt werden. Das Anlegen und Bearbeiten von Schichten soll dabei effizient und schnell von der Hand gehen.
- Ein Übergang auf papierbasierte Verwaltung ist jederzeit möglich. Bei vielen Veranstaltungen hat es sich bewährt, während des Events auf eine papierbasierte Schichtverwaltung umzusteigen. Shifts stellt den Schichtplan hierfür nicht nur als druckbaren Plan, sondern auch als Posterversion zur Verfügung.


### Features

- Personen tragen sich mit einem Namen, Nickname oder Pseudonym in eine Schicht ein. Eine E-Mail-Adresse oder ein Login werden nicht benötigt. Einmal verwendete Namen werden beim Eintragen in weitere Schichten automatisch vorgeschlagen.
- Jede Person kann sich selbst oder andere Personen jederzeit wieder austragen. Dies erleichtert die flexible Verwaltung von Schichten erheblich.
- Schichten sind in Schichttypen (z. B. Bar, Küche) gruppiert. Jeder Schichttyp kann mit einem Beschreibungstext versehen werden, der die jeweilige Aufgabe erläutert. Markdown wird hierfür unterstützt.
- Schichten
    - Verfügen über eine definierte Startzeit und Dauer.
    - Die Anzahl der benötigten Helfenden kann festgelegt werden. Daneben ist es möglich, Schichten mit unbegrenzter Teilnehmendenzahl zu erstellen. Dies kann für »All Hands on Deck«-Situationen wie den Abbau hilfreich sein.
    - Mit 0 Helfenden wird die Schicht zum Platzhalter: Sie steht ausgegraut im Plan, zum Beispiel für eine Anlieferung oder eine Umbaupause. Niemand kann sich eintragen oder eingeteilt werden, und sie zählt weder in Statistik noch Belegungsfilter.
    - Wie Schichttypen können auch einzelne Schichten mit einem Beschreibungstext (optional in Markdown) versehen werden. So lassen sich etwa die in dieser Zeit auftretenden Acts oder Bands kommunizieren.
- Filter: Der Schichtplan kann umfangreich gefiltert werden. Gezielt können bestimmte Schichttypen ein- und ausgeblendet oder nach dem Belegungsstatus der Schichten gefiltert werden. Auch eine Filterung nach Namen einzelner Helfer:innen ist möglich.
- Internationalisierung: Die Applikation ist aktuell auf Deutsch und Englisch verfügbar.
- Tagesgrenze: Viele Veranstaltungen dauern bis tief in die Nacht. Häufig werden dabei die frühen Morgenstunden organisatorisch noch dem vorherigen Tag zugeordnet. Shifts ermöglicht es, die Tagesgrenze für jeden Schichtplan individuell zu definieren.
- Adminzugang: Beim Erstellen eines Schichtplans wird automatisch ein Adminpasswort vergeben. Mit diesem können folgende Funktionen genutzt werden:
    - Anlegen, Bearbeiten und Duplizieren von Schichten und Schichttypen.
    - Ändern der Sortierung von Schichttypen.
    - Anpassen von Beschreibungstext, Titel, Tagesgrenze und weiteren Einstellungen des Schichtplans.
    - Export: Die Daten des Schichtplans können in verschiedenen Formaten exportiert werden, wobei optional die aktuelle Filterkonfiguration berücksichtigt werden kann. Weitere Informationen zu den Exportformaten finden sich unten.
- Koordination: Eine Seite für Admins, die bei schwierigen Entscheidungen hilft: wer eine beliebte Schicht bekommt (Erfahrung, Fairness, Konflikte) und wie eine Gruppe mit Arbeitsauftrag gerecht verteilt wird. Mit gereihten Vorschlägen samt Begründung, Auto-Verteilung mit Vorschau und Rückgängig, Personenfeldern, Anwesenheit und Arbeitszeitregeln. Im Lab probierst du Einteilungen aus und speicherst sie als benannte Varianten. Die Koordination lässt sich pro Plan ein- und ausschalten; neue Pläne haben sie zunächst aus.
- Programm: Vorträge, Acts und andere Programmpunkte verwalten oder importieren und sehen, wofür noch eine Schicht fehlt (Tab »Programm« der Koordination, auch ohne eingeschaltete Koordination). Die Listenansichten, der Zeitstrahl und das Fenster einer Schicht zeigen es allen.
- Kollaborativer Planungsmodus: Ein optimierter Modus für die Schichtplanung in Teams und Crews. Weitere Informationen dazu finden sich weiter unten.
- Export: Nach Eingabe des Adminpassworts stehen verschiedene Exportformate zur Verfügung. Dateien (JSON, CSV, Textliste der offenen Schichten) und druckfertige PDFs (Poster, Aushang für offene Schichten, Schichtliste, persönlicher Plan, Personenliste, Matrix Bereich × Tag, Besetzungs-Heatmap, Zeitstrahl-Übersicht). Die PDFs entstehen im Browser, in Deutsch oder Englisch. Weitere Informationen finden sich unten.


### Kollaborativer Planungsmodus

Bei Veranstaltungen lassen sich zwei grundsätzlich verschiedene Arten von Schichten unterscheiden. Viele Schichttypen können ohne größere Absprache von nahezu allen Beteiligten übernommen werden. Diese erfordern in der Regel kaum Vorbereitungen oder Koordination. Ein klassisches Beispiel hierfür ist etwa der Abwasch. Dem stehen Schichten gegenüber, die von organisierten Teams oder Crews übernommen werden. Diese erfordern häufig Vorbereitung und Abstimmung. Shifts möchte beiden Gruppen gerecht werden und bietet deshalb für Crews einen optionalen kollaborativen Planungsmodus an. Dieser kann in den Einstellungen des Schichtplans aktiviert werden.

Der kollaborative Planungsmodus unterscheidet sich vom normalen Modus, bei dem es darum geht, alle Schichten möglichst zügig nach dem First-Come-First-Served-Prinzip zu besetzen. Der kollaborative Modus basiert hingegen auf einem zweistufigen Prozess:

1. Alle Personen können zunächst Interesse an einer Schicht bekunden. Schichten können in diesem Modus bewusst »überbucht« werden. Auf diese Weise werden die Bedürfnisse und Wünsche aller Crewmitglieder transparent gemacht.
2. Auf Grundlage der bekundeten Interessen kann das Team nun entscheiden, welche Schichten konkret wie besetzt werden. Wer ausgewählt wird, wird als eingeteilt markiert, die übrigen als nicht berücksichtigt (sie werden nicht gelöscht, siehe »Koordination«). Finalisierte Schichten können vom Admin fixiert bzw. gesperrt werden. Danach sind sie für reguläre Nutzer:innen nicht mehr veränderbar. Fixierte Schichten werden farblich hervorgehoben.

Dadurch ist für alle Beteiligten jederzeit ersichtlich, welche Schichten definitiv zugeteilt sind. Da Personen sich nicht mehr eigenständig aus fixierten Schichten austragen können, werden sie motiviert, sich bei notwendigen Änderungen an ihre Crewkoordination zu wenden. Ob ein Plan kollaborativ ist, steht im Info-Fenster: Tippe oder klicke auf das (i) neben dem Plantitel.


## Für Nutzende

Du brauchst nur den Link zum Schichtplan, den Du von den Organisator:innen bekommst. Ein Konto ist nicht nötig, zum Eintragen reicht ein Name.

**Infos und Links:** Neben dem Plantitel steht ein (i), wenn die Organisator:innen etwas hinterlegt haben. Es öffnet das Info-Fenster mit dem vollständigen Titel, den Daten, den Links zur Veranstaltung (zum Beispiel Lageplan oder Helfer:innen-Chat), der Beschreibung, dem Hinweis zur kollaborativen Planung und der Zahl der Personen, die gerade zusehen. Sind Links hinterlegt, hat das (i) einen farbigen Rahmen. Links öffnen sich in einem neuen Tab, der Schichtplan bleibt offen. Auf großen Bildschirmen stehen die Links zusätzlich direkt neben den Daten.

**Mehr (⋮):** Auf dem Smartphone findest Du Sprache, Hell/Dunkel, Hilfe und die Anmeldung für Organisator:innen im Menü »Mehr« oben rechts.

### Ein- und Austragen in Schichten

**Eintragen:** In der Liste und der chronologischen Ansicht tippst Du bei der Schicht auf »Teilnehmen«. In der Zeittafel und im Zeitstrahl tippst Du auf die Schicht und dann im Fenster auf »Eintragen«. Gib Deinen Namen ein (höchstens 20 Zeichen) und bestätige mit »Teilnehmen«. Ein Spitzname genügt. Beim nächsten Mal ist Dein zuletzt benutzter Name vorausgefüllt, hinter einem Login-Proxy immer Dein Anmeldename. In einer Schicht kann ein Name nur einmal vorkommen. Fragt der Plan weitere Angaben ab, folgt nach dem Namen der Schritt »Deine Angaben«; Pflichtfelder sind mit * markiert.

Ist die Schicht inzwischen voll, warnt Dich der Dialog. Wähle dann eine andere Schicht. Im kollaborativen Planungsmodus kannst Du Dich auch in volle Schichten eintragen: Das ist dann ein Wunsch, die Einteilung folgt später.

**Austragen:** Klicke in der Schicht (in Zeittafel und Zeitstrahl: im Fenster der Schicht) auf das ✕ neben dem Namen und bestätige. Weil es keinen Login gibt, kann jede Person jeden Namen entfernen. Trage deshalb nur Dich selbst aus.

**Fixierte Schichten:** Eine Schicht mit Schloss ist fixiert. Dort kannst Du Dich weder ein- noch austragen. Wende Dich bei Änderungen an die Organisator:innen.

**Kommentar:** In den Listenansichten lassen sich Schichten mit Kommentar über den Pfeil aufklappen. In Zeittafel und Zeitstrahl steht der ganze Kommentar im Fenster der Schicht.

**Link:** Manche Schichten haben einen Link, etwa zu einer Anleitung oder einer Karte. Dann gibt es dort einen Knopf, der die Seite in einem neuen Tab öffnet. Er heißt »Link öffnen« oder trägt die Beschriftung, die die Organisator:innen gewählt haben.

**Deine Schichten:** Schichten, in die Du eingetragen bist, haben in allen vier Ansichten links einen dicken Rand in der Hauptfarbe, Dein Name ist fett. Weil es keinen Login gibt, gilt der Name, den Du zuletzt in diesem Browser eingetragen hast (Groß- und Kleinschreibung zählt nicht). Trägst Du also jemand anderen ein, sind danach dessen Schichten markiert. Läuft die Instanz hinter einem Login-Proxy, gilt immer Dein Anmeldename.

**Mein Plan:** Sobald jemand im Plan eingetragen ist, gibt es in der Leiste über den Schichten den Knopf »Meine Schichten als PDF«. Er öffnet ein kleines Fenster: Dort wählst Du Deinen Namen (vorbelegt mit dem Namen, nach dem sich auch die Markierung Deiner Schichten richtet), siehst Deine Schichten und die Stundenzahl und lädst Deine Schichten als A5-Blatt zum Mitnehmen herunter. Auf dem Handy gibt es zusätzlich »PDF teilen«: Im Menü des Handys kannst Du das Blatt speichern, drucken oder verschicken.

### Ansichten

In der Werkzeugleiste über dem Plan wechselst Du mit den Symbolen zwischen vier Ansichten; die aktive Ansicht trägt zusätzlich ihren Namen.

- **Gruppierte Liste:** Die Schichten stehen je Schichttyp zusammen, darunter nach Tag.
- **Zeitstrahl:** Alle Tage liegen auf einer durchgehenden Zeitachse, jeder Schichttyp hat eine Zeile. Ein Balken ist eine Schicht, seine Länge die Dauer, „2/3“ steht für besetzte von benötigten Plätzen, auch bei kurzen Balken (dort steht die Zahl als Bruch übereinander). Der Füllstand ist auch ohne Farbe zu erkennen: Ein gestrichelter Rand heißt noch leer, ein Streifen am unteren Rand zeigt mit seiner Länge den Anteil der besetzten Plätze, ein „+“ neben der Zahl eine Überbelegung. Schloss und Warnsymbol zeigen fixierte Schichten und Kollisionen. Deine Schichten tragen zusätzlich zum Rand links ein Personensymbol. Auf dem Desktop skalierst Du die Zeitachse mit „−“ und „+“ über dem Zeitstrahl (auch Strg/Cmd + Mausrad, Tasten + und −); die Prozentangabe in der Mitte setzt sie auf 100 % zurück (Taste 0). „Kompakt“ macht die Zeilen niedriger. Auf dem Smartphone wechselt der Pfeil-Schalter rechts neben den Tagen zwischen Detailansicht und Übersicht: In der Übersicht passen mehr Stunden auf den Bildschirm, die Balken sind schmaler und zeigen dann die Startzeit statt der Uhrzeitspanne. Je breiter ein Balken ist, desto mehr zeigt er: Namen und Uhrzeit erscheinen bei großer Breite. Eine rote Linie markiert die aktuelle Zeit. Über die Tage oben springst Du zu einem Tag, der aktuelle ist hervorgehoben. Leere Stunden sind zu einem schmalen Band zusammengefasst (anklicken zum Aufklappen). Tippe auf einen Balken: Direkt daneben öffnet sich ein kleines Fenster, in dem Du alle Namen siehst und Dich eintragen oder austragen kannst. Admins bearbeiten, duplizieren, fixieren und löschen dort die Schicht. Ein Klick daneben oder Esc schließt es. Auf dem Smartphone erscheint es am unteren Bildrand. In der Zeittafel funktionieren die Schichtkarten genauso: Sie zeigen Zeit, Besetzung und Namen, alles Weitere steht im Fenster.
- **Chronologisch:** Alle Schichten aller Typen stehen nach Startzeit sortiert untereinander, mit einem Tageskopf je Tag. Der Schichttyp steht in jeder Zeile. Eintragen, Austragen und die Admin-Aktionen funktionieren wie in der Gruppierten Liste.
- **Programm:** Sind Programmpunkte eingetragen (etwa Vorträge oder Acts), steht in den beiden Listenansichten an jeder Schicht mit Programm die Zahl ihrer Programmpunkte neben einem Ticket. Antippen der Zahl (oder des Pfeils) zeigt die Liste, ein Tippen auf einen Punkt seine Details. Der Zeitstrahl zeigt die Programmpunkte in der Titelzeile ihrer Schichttypen als dünne Maßlinien mit Titel, auch für Schichttypen und zu Zeiten ohne Schichten. Überlappende Punkte teilen sich eine Linie mit »+n«. Ein Tippen auf die Linie öffnet Datum, Uhrzeit, Dauer, Schichttypen, Beschreibung und Links, bei mehreren zuerst eine Liste. Mit dem Schalter »Programm« (auf dem Smartphone der Ticket-Knopf) blendest Du die Linien auf diesem Gerät aus. In der Zeittafel ist das Programm zunächst ausgeblendet. Der Schalter »Programm« (auf dem Smartphone der Ticket-Knopf) zeigt es als senkrechte Linien am linken Rand der Spalten; auch Tage und Zeiten, an denen nur Programm liegt, erscheinen dann. Am Desktop öffnet ein Klick auf eine Linie die Details, auf dem Smartphone stehen sie im Fenster der Schicht. Beide Ansichten merken sich ihre Einstellung getrennt. Das Fenster einer Schicht, in Zeitstrahl und Zeittafel, listet, was während der Schicht läuft, auch bei ausgeblendeten Linien; ein Tippen auf eine Zeile zeigt die Details, der Pfeil führt zurück zur Schicht. Admins bearbeiten und löschen dort den Programmpunkt. Im Fenster einer Linie sehen sie außerdem, wenn keine Schicht ihn abdeckt, und legen eine an.
- **Übergaben:** Überlappen sich zwei Schichten eines Typs nur kurz (höchstens 20 Minuten und weniger als die Hälfte der kürzeren), stehen sie in Zeittafel und Zeitstrahl direkt hintereinander statt nebeneinander. Die Marke »⇄ 15′« auf der Naht nennt die gemeinsame Zeit; die frühere Schicht endet dort nur optisch. Wer in beiden eingetragen ist, bekommt keine Überschneidungs-Warnung. Zwischen verschiedenen Typen gibt es keine Übergaben: Dort zählt jede Überschneidung. Das lässt sich in den Einstellungen des Plans abschalten.
- **Zeittafel:** Alle Schichten maßstabsgetreu als Raster. Läuft die Veranstaltung gerade, öffnet sie bei der aktuellen Zeit; der Zeitstrahl beginnt dann eine Stunde davor.

### Zeittafel

In der Zeittafel werden leere Abschnitte eines Tages (vier Stunden oder mehr ohne Schicht) zu einem gestrichelten Band wie "5 Std. ohne Schichten (01:00–06:00)" zusammengeklappt. Ein Klick auf das Band zeigt die leere Zeit, ein weiterer Klick blendet sie wieder aus. Überall sonst ist die Zeit maßstabsgetreu. Aktive Filter zählen mit: Wenn Du auf einen Bereich filterst, sind mehr Abschnitte leer und werden zusammengeklappt.

Über die Tage oben springst Du zu einem Tag, der aktuelle ist hervorgehoben; die Tagesbeschriftung bleibt beim Scrollen am linken Rand. Eine rote Linie markiert die aktuelle Zeit. Jeder Schichttyp hat eine eigene Farbkante an der Kopfzeile. Auf dem Smartphone passen zwei Spalten nebeneinander und rasten beim Wischen ein; »Kompakt« verkürzt das Zeitraster, damit mehr auf den Bildschirm passt (am Desktop der Schalter oben rechts, am Smartphone der Pfeil-Knopf rechts neben den Tagen, dann sind es etwa drei Spalten), Dein Browser merkt sich die Wahl. Admins: Das Menü (drei Punkte) in der Spaltenkopfzeile legt eine Schicht dieses Typs an oder bearbeitet den Typ, und mit dem Schalter »Schichten per Klick anlegen« (oben rechts, nur am Desktop, standardmäßig aus) legt ein Klick in eine leere Stelle einer Spalte dort zu dieser Uhrzeit eine Schicht dieses Typs an.

### Filtern

Über dem Plan grenzt Du die Schichten ein. Die Filter gelten in allen Ansichten und lassen sich kombinieren. Wählst Du in einem Filter nichts aus, schränkt er nicht ein:

- **Schichttypen:** ein oder mehrere Typen.
- **Tage:** ein oder mehrere Tage.
- **Status:** ein oder mehrere Zustände aus Komplett leer, Kritisch (unter 50 % besetzt), Nicht voll besetzt, Voll besetzt und Überbucht. Eine Schicht wird gezeigt, wenn sie einen der gewählten Zustände hat.
- **Suche:** zeigt nur Schichten, in denen der Name vorkommt. Ein Teil des Namens genügt.

Die Filter öffnest Du über den Knopf »Filter« in der Werkzeugleiste: Auf größeren Bildschirmen erscheint ein Panel, auf dem Smartphone ein Fenster vom unteren Rand. Aktive Filter erscheinen als Chips unter der Werkzeugleiste; »Alle zurücksetzen« entfernt sie. Eine Zahl am Knopf »Filter« zeigt, wie viele Filter aktiv sind.

### Live-Aktualisierung

Änderungen anderer Personen erscheinen im geöffneten Schichtplan automatisch, ohne dass du die Seite neu laden musst. Das gilt für Ein- und Austragungen, neue, geänderte und gelöschte Schichten und Schichttypen, Änderungen an den Plan-Einstellungen, das Sperren von Schichten und das Löschen des Plans. Meist dauert es weniger als eine Sekunde, bis die Änderung sichtbar ist.

- **Verbindungswarnung:** Solange die Verbindung besteht, erscheint kein Hinweis. Bricht sie ab, erscheint eine Warnung. Die Seite versucht dann, die Verbindung selbst wiederherzustellen. Bis dahin siehst du Änderungen anderer erst nach dem Neuladen der Seite.
- **Zähler:** Die Kopfzeile des Plans zeigt außerdem, wie viele Personen den Plan gerade ansehen, etwa »3 Personen sehen gerade zu«. Gezählt werden die geöffneten Tabs dieses Plans. Personen werden dabei weder erkannt noch angezeigt.
- **Geänderte Schichten:** Schichten, die sich gerade verändert haben, werden kurz hervorgehoben, damit du die Änderung schnell findest.
- **Offene Dialoge:** Wenn du gerade eine Schicht ein- oder austragen möchtest und die Schicht inzwischen voll oder gelöscht ist, warnt dich der Dialog. Er bleibt geöffnet, du entscheidest also selbst, wie es weitergeht.
- **Statistik:** Auch die Statistik aktualisiert sich live.

Die Live-Aktualisierung kann von den Betreiber:innen der Instanz abgeschaltet werden. Dann siehst du Änderungen erst nach dem Neuladen der Seite.

## Für Admins

Organisator:innen verwalten den Plan mit dem Adminpasswort, das beim Anlegen vergeben wird. Solange Du nicht angemeldet bist, zeigt die Werkzeugleiste ein Schloss (auf dem Smartphone: »Als Organisator:in anmelden« im Menü »Mehr« ⋮); ein Klick darauf öffnet den Admin-Login. Der Browser merkt sich die Anmeldung, bis Du Dich mit »Logout« abmeldest. Danach erscheinen »Neue Schicht« in der Werkzeugleiste und das Menü »Verwaltung« mit neuen Schichttypen, Sortierung, Einstellungen, Export, Koordination (falls eingeschaltet), Statistik und Logout. Admins können außerdem Eintragungen in fixierten Schichten ändern.

**Angaben einer Person:** Ist die Koordination eingeschaltet, klickst Du als Admin auf einen Namen und siehst, was zu der Person hinterlegt ist (Anwesenheit, Soll-Stunden, Vorliebe, Personenfelder) und wie viele Stunden fixiert und wie viele insgesamt eingetragen sind (offene Wünsche zählen nur bei den eingetragenen). Eine kleine Tabelle zeigt, wie viele Schichten fixiert, an diesem Tag offen und insgesamt offen sind, für den Schichttyp der angeklickten Schicht und für alle Typen. »Person bearbeiten« öffnet die Person in der Koordination; mit »Zurück« im Browser kommst Du wieder zum Plan. In Zeitstrahl und Zeittafel öffnest Du dafür zuerst die Schicht; der Pfeil führt zurück, ausgetragen wird dort mit dem Kreuz neben dem Namen.

**Protokoll (nur hinter einem Login-Proxy):** Läuft die Instanz hinter einem Login-Proxy, sehen Admins, wer eine Person eingetragen, ausgetragen oder eingeteilt, wer eine Schicht fixiert, wer ihre Zeit geändert und wer die Koordination übernommen hat. Du öffnest es pro Schicht mit dem Uhr-Knopf im Fenster der Schicht (in Liste und Chronologie: »Protokoll« im ⋮-Menü der Schicht) oder für den ganzen Plan mit »Protokoll« im Menü »Verwaltung«. Dort suchst Du nach einem Namen, filterst nach der Art der Änderung und blendest alles aus, was Leute für sich selbst getan haben. In Zeitplan und Liste zeigt der Mauszeiger auf einem Namen, wer die Person eingetragen hat. Das sehen nur Admins. Die Benutzernamen sind personenbezogene Daten und werden nach der Frist gelöscht, die die Betreiber:innen eingestellt haben.

### Neuer Plan anlegen

Den Plan legst Du über »Neuer Schichtplan erstellen« am Seitenende an. Du brauchst:

- einen Titel und optional eine Beschreibung (Markdown wird unterstützt). Bei einem zweisprachigen Plan füllst Du beides auf Deutsch und Englisch aus.
- Start- und Enddatum.
- die Zeitzone der Veranstaltung. Vorbelegt ist die Zeitzone der Instanz. Nach dem Anlegen lässt sie sich nicht mehr ändern.

Danach zeigt die Seite die Adresse des Plans und das Adminpasswort. **Speichere beides sofort** (»Drucken« druckt die Seite). Ohne Adresse und Passwort kommst Du nicht mehr an den Plan. Die Adresse gibst Du allen weiter, die sich eintragen sollen, das Passwort nur an Organisator:innen. Wer die Adresse kennt, kann den Plan sehen und sich eintragen.

### Schichttypen und Schichten anlegen und bearbeiten

Alle Zeiten sind Ortszeit der Veranstaltung und werden auf allen Geräten gleich angezeigt.

**Schichttyp anlegen:** Wähle im Menü »Verwaltung« den Eintrag »Neuer Schichttyp«. Pflicht ist nur der Titel. Beschreibung (Markdown) und Ort sind optional und erscheinen im Kopf des Typs. In zweisprachigen Plänen füllst Du alles auf Deutsch und Englisch aus. Mit »Schichttypen sortieren« im selben Menü legst Du die Reihenfolge fest. Im Kopf jedes Typs bearbeitest und löschst Du ihn oder legst eine neue Schicht an. Löschst Du einen Typ, verschwinden auch seine Schichten und deren Eintragungen.

**Schicht anlegen:** Klicke in der Werkzeugleiste oder im Typ auf »Neue Schicht«. Du legst fest:

- Schichttyp, Startzeit und Länge. Für die Länge gibst Du entweder die Endzeit oder die Dauer in Minuten an, das andere Feld rechnet sich mit. Eine Endzeit vor oder gleich der Startzeit liegt am Folgetag (Hinweis »+1 Tag« neben der Endzeit). Verschiebst Du danach den Start, bleibt der zuletzt eingegebene Wert stehen. Schichten über mehr als 24 Stunden stellst Du über die Dauer ein. Das Feld »Tag (relativ zum Start)« setzt das Datum der Startzeit, 1 ist der erste Tag des Plans.
- Benötigte Helfende, oder »Unbegrenzte Helfende« für Schichten ohne Obergrenze.
- Kommentar (optional, Markdown), zum Beispiel für Acts oder Hinweise.
- Link (optional): eine Adresse, die mit http:// oder https:// beginnt, und eine Beschriftung. Die Beschriftung braucht einen Link, und in zweisprachigen Plänen füllst Du sie auf Deutsch und Englisch aus oder lässt beide Felder leer.

Viele Schichten legst Du schneller als Text an, siehe [Mehrere Schichten auf einmal anlegen](#mehrere-schichten-auf-einmal-anlegen). Bestehende Schichten passt Du gesammelt mit [Schichten ändern](#schichten-ändern) an.

**Bearbeiten, Duplizieren, Löschen:** Diese Aktionen stehen bei jeder Schicht: in der Liste und der chronologischen Ansicht als »Bearbeiten« und im Menü der Schicht. Beim Duplizieren übernimmt der Dialog die Werte der Schicht und setzt die Startzeit um die Dauer weiter. Das Löschen einer Schicht entfernt auch ihre Eintragungen.

**Zeiten im Zeitstrahl ändern:** Am Desktop (mit Maus oder Stift) klickst Du über den Tagen des Zeitstrahls auf »Zeiten ändern«. Dann verschiebst Du eine Schicht, indem Du ihren Balken ziehst. Ziehst Du an einem der beiden Enden, änderst Du Beginn oder Ende. Die Zeiten rasten in Schritten von 15 Minuten ein, außerdem an den Kanten anderer Schichten derselben Zeile und an Programmpunkten; mit gedrückter Alt-Taste in Schritten von 5 Minuten ohne dieses Einrasten. Esc bricht das Ziehen ab. Ein Klick ohne Ziehen öffnet wie gewohnt das Fenster der Schicht.

**Neue Schicht:** Solange der Modus an ist, ziehst Du auf einer freien Stelle einer Zeile den Zeitraum auf; ein Klick ergibt eine Stunde. Es öffnet sich das Fenster für eine neue Schicht, in dem Bereich, Beginn und Dauer schon eingetragen sind. Die neue Schicht wird beim Speichern in diesem Fenster sofort angelegt; »Abbrechen« über dem Zeitstrahl nimmt sie nicht zurück.

Die neuen Zeiten sind zunächst nur ein Entwurf, den Du allein im Zeitstrahl siehst. »Speichern« übernimmt alle auf einmal und beendet das Bearbeiten; sind Personen eingetragen, zeigt Shifts vorher die Änderungen, und die Eingetragenen bleiben eingetragen. »Abbrechen« verwirft den Entwurf. Strg/Cmd + Z nimmt den letzten Schritt zurück. Ändert oder löscht inzwischen jemand anderes eine dieser Schichten, verfällt Deine Änderung daran und Shifts nennt sie.

Mit der Tastatur: Pfeil links und rechts verschieben den ausgewählten Balken um 15 Minuten, mit Umschalttaste ändern sie das Ende. Gespeichert wird kurz nach dem letzten Tastendruck; Esc verwirft, was noch nicht gespeichert ist.

Im kollaborativen Planungsmodus kannst Du Schichten außerdem fixieren und wieder entsperren. Sperren und Entsperren findest Du im Menü der Schicht.

### Mehrere Schichten auf einmal anlegen

Im Dialog für eine neue Schicht öffnet der Button »Mehrere Schichten anlegen« ein Textfeld: Du schreibst eine Zeile pro Regel, eine Vorschau zeigt sofort die Schichten, die daraus entstehen. Eine Zeile ist so aufgebaut, nötig sind nur Tage und Zeiten:

```
Tage  Zeiten  Helfende  @Schichttyp | Kommentar

1-3 10-14, 14-18 2 @Bar | Hintereingang
```

Das Beispiel legt an den ersten drei Tagen je eine Schicht von 10 bis 14 und von 14 bis 18 Uhr an, für zwei Helfende an der Bar.

| Du schreibst | Ergebnis |
|---|---|
| `1`, `1-3`, `1,3` | Tage, gezählt ab Planbeginn |
| `23.5.`, `23.5.-25.5.`, `2026-05-23` | Datumsangaben |
| `10-14`, `10:30-12`, `10 bis 14` | von, bis |
| `22:00-02:00` | über Mitternacht |
| `10:30+3:25`, `14+4h`, `9+90m`, `9+1h30` | Beginn plus Dauer |
| `10:00 +4h x3` | drei Schichten nacheinander: 10, 14 und 18 Uhr |
| `10:00 +4h x3 overlap 15m` | dasselbe mit 15 Minuten Übergabe: 10:00, 13:45 und 17:30 Uhr |
| `16:00 +2h until 21:00` | Schichten bis 21 Uhr, die letzte nur eine Stunde |
| `10-12, 14-16` | mehrere Zeiten mit Komma |
| `10-14 3` | drei Helfende |
| `10-14 -1` | unbegrenzt viele Helfende |
| `10-14 0` | Platzhalter ohne Anmeldung |
| `10-14 @Bar @Einlass` | je eine Schicht für beide Schichttypen |

**Tage ohne Leerzeichen:** Die Tage sind das erste Wort der Zeile, also `1,3` und nicht `1, 3`.

**Nachtschichten:** Bei Tagnummern gehört eine Zeit vor der Tagesgrenze zur Nacht nach diesem Tag. Liegt die Tagesgrenze bei 04:00, ist `1 02:00-04:00` die Nacht vom ersten auf den zweiten Tag. Ein Datum ist immer der Kalendertag.

**Helfende und Schichttyp** wählst Du in den Feldern über dem Text. Eine Zahl oder `@Name` in der Zeile ändert sie für diese Zeile. Den Namen schreibst Du ohne Leerzeichen (`@InfoDesk`), Gross- und Kleinschreibung ist egal, in zweisprachigen Plänen gehen beide Sprachen. Beim Tippen schlägt Shifts Typen vor (Tab oder antippen).

**Vorgaben und Notizen:** Eine Zeile in eckigen Klammern gilt für alle folgenden Zeilen, `[]` hebt sie auf. Zeilen mit `#` am Anfang werden ignoriert. Alles nach `|` ist der Kommentar der Schicht.

```
# Bar, immer zu zweit
[2 @Bar]
1-3 16:00 +3h x3 overlap 15m
# Abbau, alle helfen mit
[]
3 14-18 -1 | Treffpunkt Bühne
```

Fehler werden im Text unterstrichen und darunter erklärt. Solange eine Zeile fehlerhaft ist, wird nichts angelegt. Schichten, die es schon gibt, sind mit »vorhanden« markiert, Du kannst sie trotzdem anlegen. Der Text bleibt in diesem Browser gespeichert, bis die Schichten angelegt sind. Bis zu 100 Schichten auf einmal.

### Schichten ändern

Mit »Schichten ändern« passt Du mehrere Schichten unterschiedlich an und speicherst alles auf einmal. Du findest es im Menü »Verwaltung«. Die Planansicht wechselt dann in die chronologische Liste, und jede Schicht bekommt ein eigenes Änderungsfeld. Darin steht, was sich an *dieser* Schicht ändern soll. Was Du nicht schreibst, bleibt, ein leeres Feld ändert nichts. Unter dem Feld siehst Du sofort das Ergebnis oder was nicht geht.

| Du schreibst | Ergebnis |
|---|---|
| `+30m`, `-1h`, `+1h30`, `+1d` | Schicht verschieben |
| `Ende +15m`, `Beginn -30m` | nur Ende oder Beginn verschieben |
| `Beginn 9:30`, `Ende 14` | Beginn oder Ende auf eine Uhrzeit setzen |
| `10-14`, `10 bis 14`, `22:00-02:00` | neue Zeit von, bis |
| `4h`, `90m`, `3h30` | neue Dauer |
| `3` | drei Helfende |
| `-1` | unbegrenzt viele Helfende |
| `0` | Platzhalter ohne Anmeldung, nur wenn niemand eingetragen ist |
| `+1p`, `-1p` | eine Person mehr oder weniger |
| `@Bar` | Schichttyp wechseln |
| `\| Eingang Tor 3` | Kommentar ersetzen |
| `\|+ Eingang Tor 3` | Absatz an den Kommentar anhängen |
| `\|` | Kommentar entfernen |

Du kannst mehrere Angaben kombinieren, zum Beispiel `+30m 3 @Bar | Hintereingang`. Der Kommentar steht am Ende. In zweisprachigen Plänen gilt der Text für beide Sprachen. Zeiten und Zahlen brauchen eine Einheit, sobald ein Vorzeichen davorsteht: `+1p` für Personen, `+1h` für eine Stunde. `+1p` und `-1p` ändern nur Schichten mit fester Zahl ab 1.

**Auswählen:** Es gelten die normalen Filter des Plans (Schichttyp, Tag, Status, Name) und die Tagesreiter. Änderungen an Schichten, die ein Filter gerade ausblendet, bleiben erhalten. Die Leiste unten zählt sie mit. Läuft die Veranstaltung, öffnet sich die Liste bei der ersten noch nicht beendeten Schicht. Mit »Nur geänderte« siehst Du vor dem Speichern nur die Zeilen mit Änderung.

**Tastatur:** Enter oder Pfeil nach unten springt ins Feld der nächsten Schicht, Pfeil nach oben zurück. Tab übernimmt einen vorgeschlagenen Schichttyp. Strg/Cmd + Enter speichert. Esc leert das Feld, ein zweites Esc beendet das Ändern (mit Rückfrage, wenn es Änderungen gibt).

**Schnellknöpfe:** Solange ein Feld ausgewählt ist, fügen Knöpfe wie `+15m`, `+30m`, `-15m`, `+1h`, `+1p`, `-1p` und `|+` den Baustein ins Feld ein. Auf dem Handy musst Du so seltener die Tastatur umschalten.

**Löschen:** Der Mülleimer an einer Zeile markiert die Schicht zum Löschen. Gelöscht wird erst beim Speichern, zusammen mit ihren Eintragungen.

**Speichern:** Solange eine Änderung nicht geht, kannst Du nicht speichern. Die Zeilen sind markiert. Sind eingetragene Personen betroffen oder wird gelöscht, zeigt Shifts vorher eine Zusammenfassung mit den Warnungen, zum Beispiel bei Überbuchung oder Doppelbuchung. Eingetragene bleiben eingetragen, außer bei gelöschten Schichten. Pro Speichern sind höchstens 100 Schichten möglich. Die Änderungen werden alle zusammen übernommen oder gar nicht; Löschungen folgen danach in einem zweiten Schritt.

**Rückgängig:** Nach dem Speichern bleibt der Modus offen. »Rückgängig« stellt die alten Werte wieder her, bis Du die nächste Änderung eintippst. Schichten, die inzwischen jemand anderes geändert hat, bleiben unangetastet und werden genannt. Gelöschte Schichten lassen sich nicht wiederherstellen. Mit »Fertig« kehrst Du zur vorherigen Ansicht zurück.

Nicht gespeicherte Eingaben bleiben in diesem Browser erhalten, auch wenn Du die Seite neu lädst. Ändert jemand anderes inzwischen eine Schicht, in deren Feld etwas steht, zeigt die Zeile einen Hinweis, und Deine Änderung gilt für den neuen Stand.

### Einstellungen
Die Einstellungen öffnest Du über »Verwaltung« → »Einstellungen«. Der Dialog hat drei Tabs: **Plan**, **Links** und **Optionen**. »Speichern« übernimmt die Änderungen aller Tabs auf einmal. Hat ein Feld einen Fehler, springt der Dialog zum ersten Tab mit Fehler und markiert ihn mit einem Warnzeichen.

**Tab »Plan«**

- **Titel und Beschreibung** des Plans.
- **Start- und Enddatum.** Eine Schicht muss an einem Tag innerhalb dieses Zeitraums beginnen.
- **Tagesgrenze:** Schichten vor dieser Uhrzeit gehören zum Vortag. Bei 04:00 zählt eine Schicht um 02:00 zum Vortag. Standard ist 00:00.

**Tab »Links«**

Links für das Info-Fenster: bis zu acht, jeweils mit Beschriftung (in zweisprachigen Plänen auf Deutsch und Englisch) und einer Adresse, die mit http://, https://, mailto: oder tel: beginnt. »Link hinzufügen« hängt eine Zeile an, mit den Pfeilen änderst Du die Reihenfolge, mit dem Kreuz entfernst Du eine Zeile. Gespeichert wird erst mit »Speichern«. Die Teilnehmenden sehen nur die Beschriftung.

**Tab »Optionen«**

- **Zweisprachiger Schichtplan:** Titel, Beschreibungen, Orte und Kommentare gibt es dann auf Deutsch und Englisch. Beim Einschalten füllst Du die deutschen Felder nach (auch die deutschen Beschriftungen der Links).
- **Kollaborative Planung:** schaltet den kollaborativen Planungsmodus ein (siehe oben).
- **Nicht berücksichtigte Teilnahmen ausblenden:** Teilnehmende sehen dann nur, wer eingeteilt oder angemeldet ist.
- **Veranstaltungstag anzeigen:** Die Planansichten zeigen vor jedem Datum den Tag der Veranstaltung, z. B. »Tag 3 · Samstag, 20. Dezember«. Tag 1 ist das Startdatum des Plans.
- **Übergaben hintereinander darstellen:** Zeittafel und Zeitstrahl zeigen kurze Übergaben hintereinander (siehe »Übergaben«). Ausgeschaltet stehen die beiden Schichten nebeneinander. Die Einstellung ändert nur die Darstellung: Eine Übergabe zählt weiterhin nicht als Überschneidung.
- **Koordination verwenden:** schaltet die Koordination ein (siehe »Koordination«).
- **Schichtplan löschen:** ganz unten, siehe unten.

Die Zeitzone lässt sich nicht ändern.

**Plan löschen:** »Schichtplan löschen« entfernt den Plan mit allen Schichten und Eintragungen endgültig. Zur Bestätigung gibst Du das Adminpasswort ein. Exportiere vorher eine Sicherung (JSON).

### Statistiken

Die Statistik öffnest du über »Verwaltung« → »Statistik«. Sie öffnet im selben Tab, mit »Zum Schichtplan« kommst du zurück. Alle Zahlen berechnet die Ansicht direkt im Browser aus den Plandaten.

Die Statistik hat vier Tabs:

- **Überblick**: Kennzahlen (Besetzungsgrad mit besetzten von allen Plätzen, offene Plätze, Personen, geplante von allen benötigten Einsatzstunden, geleistete Stunden), die Besetzung pro Tag und pro Bereich als Balken sowie eine Heatmap über den Tag. Sie zeigt, wie viele Plätze zu welcher Stunde besetzt sind; fehlen Plätze, steht die höchste Zahl gleichzeitig fehlender Plätze in der Zelle (z. B. »−2«). Überbuchte Stunden sind orange mit Doppelrand und zeigen die höchste Zahl zusätzlicher Anmeldungen (z. B. »+1«). Mit »Zeilen: Tage | Bereiche« schaltest du um: Bei »Bereiche« ist jede Zeile ein Bereich, gezeigt wird ein Tag, den du mit ‹ › wechselst. Ein Klick auf einen Balken setzt den Filter auf diesen Tag bzw. Bereich, ein Klick auf eine Heatmap-Zelle öffnet den Schichtplan an dieser Stelle. Eine Liste aller offenen Plätze bekommst du im Schichtplan mit dem Statusfilter »Nicht voll besetzt«.
- **Personen**: eine Tabelle aller Teilnehmenden mit Schichten, Stunden, Tagen, Bereichen, Nachtstunden und dem stärksten Tag. Die Spalten lassen sich sortieren, die Tabelle durchsuchen und auf Personen mit Warnungen oder mit nur einer Schicht eingrenzen. Eine Zeile aufklappen zeigt alle Schichten der Person und den Link »Im Plan zeigen«. Warnungen gibt es für:
    - Überschneidung: zwei Schichten derselben Person überlappen sich. Eine Übergabe (siehe Zeittafel und Zeitstrahl) zählt nicht.
    - Ruhezeit: weniger als 8 Stunden zwischen dem Ende einer Schicht und dem Beginn der nächsten.
    - Belastung: mehr als 10 Stunden an einem Tag.

    Hat der Plan eine Mindestpause oder ein Tagesmaximum (im Tab »Einrichtung« der Koordination), ersetzen diese Werte die 8 und 10 Stunden. Stunden zählen nur Einsätze, nicht offene Wünsche in beliebten Schichten; nicht berücksichtigte Anmeldungen zählen gar nicht.

    Namen, die sich nur durch Groß- und Kleinschreibung, Leerzeichen oder Akzente unterscheiden, zählen als dieselbe Person. Ähnliche Namen, die sich in Satzzeichen oder Akzenten unterscheiden, bekommen einen Hinweis, dass sie vielleicht dieselbe Person sind. Als Admin kannst du die Tabelle als CSV-Datei herunterladen.
- **Verlauf**: die Anmeldekurve über die Zeit, mit dem Bedarf als Linie. Wenn in den letzten 7 Tagen genug Anmeldungen eingegangen sind, zeigt die Kurve außerdem, wann der Plan bei diesem Tempo voll wäre. Darunter steht die Verteilung der Stunden auf die Personen.
- **Rückblick**: die Zahlen für Dank, Ansprache oder Social-Media-Post: Personen, Stunden, Schichten und Anmeldungen, umgerechnet in Tage rund um die Uhr und Arbeitstage, dazu Highlights wie die meisten Schichten, Frühaufsteher:in, Nachtstunden, das Dream-Team (die meisten Schichten zusammen), die erste Anmeldung, die am schnellsten volle Schicht und Last-Minute-Anmeldungen. Mit »Als Text kopieren« kopierst du alles, auch die Namen, als Text und passt ihn danach an.

Die Filter für Bereich und Tag gelten für alle Tabs. Sie stehen in der Adresse der Seite, du kannst eine gefilterte Ansicht also direkt teilen oder neu laden.

Unbegrenzte Schichten zählen nicht zum Bedarf, nicht zu den offenen Plätzen und nicht zum Besetzungsgrad. Die Stunden ihrer Teilnehmenden zählen aber mit. Überbesetzte Schichten werden beim Besetzungsgrad höchstens mit 100 % gerechnet.

### Koordination

Die Koordinationsseite öffnest Du über »Verwaltung« → »Koordination« (nur für Admins). Sie hilft bei zwei Arten schwieriger Entscheidungen: beliebte Schichten, für die sich mehr Personen interessieren als Plätze da sind, und eine bekannte Gruppe, die eine Mindeststundenzahl leisten muss. Die Seite hat fünf Tabs: »Verteilen«, »Personen«, »Programm«, »Lab« und »Einrichtung«. Alle Zahlen berechnet die Seite im Browser.

**Ein- und Ausschalten.** Die Koordination lässt sich für jeden Plan einzeln ein- und ausschalten. Du findest den Schalter »Koordination verwenden« in den Einstellungen des Plans. Neue Pläne sind zunächst ausgeschaltet. Eingeschaltet erscheint der Eintrag »Koordination« im Menü »Verwaltung«. Ausgeschaltet verschwinden Link und Abschnitte, und beim Eintragen werden keine Personenfelder und keine Anwesenheit mehr abgefragt. Ausschalten löscht nichts: Angaben, Anmeldestatus, Beliebtheit und Belastungsfaktoren bleiben gespeichert. Öffnest Du die Koordinationsseite, während die Koordination ausgeschaltet ist, siehst Du einen Hinweis mit dem Knopf »Koordination einschalten«. Der Tab »Programm« bleibt auch ohne Koordination nutzbar; Du erreichst ihn dann über »Verwaltung« → »Programm«. Pläne, die schon Koordinationsdaten enthalten, sind nach dem Update eingeschaltet.

**Status der Anmeldung.** Jede Anmeldung hat einen Status: *angemeldet*, *eingeteilt* oder *nicht berücksichtigt*. In einer beliebten Schicht (mehr Interessierte als Plätze, siehe »Beliebt und sehr beliebt« unten, oder die Beliebtheit ist manuell gesetzt), die nicht gesperrt ist, ist eine Anmeldung ein offener Wunsch. In allen anderen Schichten zählt sie sofort als Einsatz, außer sie gehört zu einem Doppelwunsch (siehe unten). Nicht berücksichtigte Personen bleiben gespeichert, weil sie für die Fairness zählen. Im Schichtplan sind sie standardmäßig ausgeblendet; der Filter »Nicht berücksichtigte anzeigen« zeigt sie. Nur Admins können sie entfernen, und die Person kann sich für diese Schicht nicht erneut eintragen (sie wird gebeten, sich an die Koordination zu wenden). In den Einstellungen des Plans legst Du fest, ob Teilnehmende nicht berücksichtigte Anmeldungen überhaupt sehen; standardmäßig sehen sie sie nicht.

**Beliebt und sehr beliebt.** Eine Schicht ist beliebt, wenn mehr Personen Interesse bekunden, als Plätze da sind. Ist das Interesse mindestens doppelt so groß wie die Zahl der Plätze, gilt sie als sehr beliebt. Beliebte Schichten zeigen ein ★, sehr beliebte ein ★★. Die Beliebtheit stellst Du im Tab »Einrichtung« je Bereich ein oder in der einzelnen Schicht: »Automatisch« (beliebt, sobald überbucht), »Beliebt«, »Sehr beliebt« oder »Nicht beliebt«. Die Gerechtigkeit rechnet mit der Summe der erhaltenen beliebten Schichten: ★ zählt 1, ★★ zählt 2. Abgelehnte Wünsche zählen einfach.

**Doppelwünsche.** Wer sich für zwei Schichten eingetragen hat, die sich zeitlich überschneiden (mehr als nur eine Übergabe), hat in beiden einen offenen Wunsch und steht in beiden als Kandidat:in. Das gilt auch, wenn die Schichten nicht beliebt sind, und nur für Anmeldungen, die die Personen selbst vorgenommen haben. Ist die Person in einer dieser Schichten eingeteilt, steht sie in der anderen unter »Nicht verfügbar« mit dem Grund »gleichzeitig in …« und kann per »Umbuchen« dorthin verschoben werden. Ihr Wunsch dort bleibt offen. Eine abgelehnte Anmeldung zählt nicht als abgelehnter Wunsch, wenn die Person in einer überschneidenden Schicht eingeteilt ist. Sind beide Schichten gesperrt oder hat die Koordination beide Anmeldungen eingeteilt, bleibt es bei einer Überschneidung, die als Warnung erscheint. Die Planansicht und die Statistik behandeln Doppelwünsche wie bisher.

**Verteilen.** Wähle eine Schicht, links in der Liste oder in einer der zeitlichen Ansichten (siehe unten). Die mittlere Spalte reiht die Kandidat:innen und nennt für jede Position den Grund. Bei Eingeteilten und Kandidat:innen stehen rechts die fixierten und die insgesamt eingetragenen Stunden, etwa »4 / 8 h«; die Soll-Stunden siehst Du, wenn Du mit der Maus darauf zeigst. Daneben steht die Zahl der Schichten: oben für den Typ der gewählten Schicht, unten für alle, jeweils fixiert, an diesem Tag offen und insgesamt offen. Die Reihung folgt diesen Regeln, in dieser Reihenfolge:

1. Braucht die Schicht erfahrene Personen und ist der Bedarf noch offen, kommen Personen mit der nötigen Stufe zuerst.
2. Wird eine Person in einer parallelen Schicht als erfahrene Person gebraucht (siehe »Engpass-Hinweis« unten), steht sie weiter unten.
3. Wer eine Regel verletzen würde (Pause zwischen Schichten, Höchststunden pro Tag, mehr als 125 % der Soll-Stunden), steht weiter unten.
4. Bei beliebten Schichten kommen Personen zuerst, die bisher weniger beliebte Schichten bekommen haben (★ zählt 1, ★★ zählt 2); danach die mit mehr abgelehnten Wünschen oder mehr Einteilungen ohne Wunsch.
5. Personen, die sich für die Schicht nicht interessiert haben (Quelle »Alle Personen«), kommen danach in der Reihenfolge, wie selten sie ohne Wunsch eingeteilt wurden. Danach zählt die geringste relative Last: Stunden mal Belastungsfaktor, im Verhältnis zum Soll.
6. Wer lieber am Stück arbeitet und eine direkt anschließende Schicht hat, kommt zuerst.
7. Den Rest entscheidet das Los (siehe »Gleichstand und Los« unten).

**Gleichstand und Los.** Reicht ein Gleichstand über die Grenze der freien Plätze, zeigt die Liste einen Block »Gleichstand: 5 Personen für 2 Plätze« mit dem Knopf »Los ziehen«. Die Personen dieses Blocks stehen alphabetisch und ohne Rangnummer, denn ohne Los gibt es in einem Gleichstand keine Reihenfolge. Erst das Los entscheidet, wer zum Zug kommt; die Gewinner:innen erscheinen im Vorschlag mit dem Grund »per Los«. Das Los gilt, bis Du die Seite neu lädst, und wird nicht gespeichert. Mit »Neu losen« im Block ziehst Du neu. Solange nicht gelost ist, übernimmt »Vorschlag übernehmen« nur die klaren Plätze, und neben dem Knopf steht ein Hinweis, wie viele Plätze noch per Gleichstand offen sind. Liegt ein Gleichstand ganz innerhalb der Vorschlagsplätze oder ganz außerhalb, erscheint kein Block. Wer manuell einteilt, verkleinert den Gleichstand.

Wer die Schicht nicht übernehmen kann, steht unter »Nicht verfügbar« mit Grund: gleichzeitig in einer anderen Schicht (mit der Aktion »Umbuchen«), nicht anwesend oder bereits abgelehnt. »Vorschlag übernehmen« teilt die ersten freien Plätze ein, »Übrige ablehnen« lehnt alle übrigen ab (auf Wunsch mit Sperren der Schicht). Mit der Quelle »Alle Personen« kannst Du auch Personen einteilen, die sich nicht eingetragen haben.

**Gleichzeitig.** Über der Kandidatenliste zeigt die Leiste »Gleichzeitig« alle Schichten, die sich zeitlich mit der gewählten überschneiden. Jeder Chip nennt Uhrzeit, Typ und Belegung. Ist für eine dieser Schichten ein Erfahrungsbedarf offen, steht dort zusätzlich »Erfahrene x/y«. Ein Klick auf einen Chip wählt diese Schicht. Gibt es keine parallelen Schichten, entfällt die Leiste.

**Engpass-Hinweis.** Eine erfahrene Person ist in einer parallelen Schicht unverzichtbar, wenn diese Schicht ohne sie ihren Erfahrungsbedarf nicht mehr erfüllen könnte. Dann steht bei ihr ein Hinweis »⚠ Wird in {Schicht} gebraucht«. Der Hinweis ist nur ein Hinweis: Du kannst die Person trotzdem einteilen. Der eigene Erfahrungsbedarf der gewählten Schicht hat Vorrang. Die Auto-Verteilung füllt zuerst Schichten, denen erfahrene Personen fehlen, und nimmt Personen mit diesem Hinweis nur, wenn sonst niemand frei ist. Die Vorschau nennt solche Fälle unter »Hinweise«.

**Die Auto-Verteilung** füllt die Schichten des aktuellen Filters Schritt für Schritt und zeigt immer zuerst eine Vorschau. Sie ändert nie bestehende Einteilungen oder Ablehnungen, bucht niemanden um und behandelt alle Regeln als hart: Eine Schicht bleibt lieber unterbesetzt, als eine Regel zu verletzen. Offene Plätze erscheinen mit Grund. Bei Gleichstand entscheidet ein frisch gezogenes Los; der Dialog sagt das, und die Vorschau zählt die Einteilungen, die per Los entstanden sind. Nach dem Übernehmen nimmt »Rückgängig« die Änderung zurück, solange die Seite offen bleibt.

**Ansichten.** Die Liste ist die Standardansicht. Auf dem Desktop (ab etwa 1024 Pixel Breite) kommen über den Umschalter »Liste | Zeitleiste | Personen« zwei zeitliche Ansichten dazu. Auf dem Smartphone bleibt es bei der Liste. Beide zeigen jeweils einen Tag; mit ‹ › wechselst Du den Tag. Ebenfalls auf dem Desktop kannst Du die Größe der Bereiche an den Griffen dazwischen ziehen (oder mit den Pfeiltasten ändern). Dein Browser merkt sich die Größen, ein Doppelklick oder Enter auf einem Griff setzt die Größe zurück.

- **Zeitleiste:** Jede Zeile ist ein Bereich, jeder Balken eine Schicht mit ihrer Belegung. ⚠ zeigt offenen Erfahrungsbedarf, ★ Beliebtheit, 🔒 eine Sperre, ein »+« eine Überbelegung. Sich überschneidende Schichten desselben Bereichs liegen untereinander. Ein Klick auf einen Balken wählt die Schicht.
- **Personen:** Jede Zeile ist eine Person. Volle Balken sind ihre Einsätze, gestrichelte Balken offene Wünsche, graue Flächen Zeiten außerhalb ihrer Anwesenheit. Die Spalte der gewählten Schicht ist markiert. Mit »Nur frei während der gewählten Schicht« siehst Du nur Personen, die in dieser Zeit frei sind; ihr »+« trägt sie direkt in die Schicht ein. Ein Klick auf einen Namen markiert die Person. Diese Ansicht ist nicht der Tab »Personen«, sondern eine Ansicht im Tab »Verteilen«. Überschneiden sich zwei Einsätze einer Person, sind beide mit ⚠ markiert; gleichzeitige Balken liegen untereinander. Das Suchfeld »Person suchen« in der Filterleiste filtert diese Ansicht und die Personenspalte. Enter hebt bei genau einem Treffer die Person hervor, Esc leert das Feld. Aus der Kandidat:innen-, der Eingeteilten- und der Personenspalte führt das Sprung-Symbol (ab 1024 Pixel Breite) direkt zu dieser Person in der Personen-Ansicht.

**Personen.** Eine Tabelle aller Personen mit Stunden und Soll, der Differenz zwischen beiden, Warnungen, Anwesenheit und den Personenfeldern. Spalten, die überall leer wären (Last, durchschnittlicher Belastungsfaktor, ★, ✗), entfallen. Ein Klick auf eine Spaltenüberschrift sortiert danach, ein zweiter kehrt die Reihenfolge um; auf dem Smartphone wählst Du die Sortierung über der Liste. Das Suchfeld und die Schnellfilter »Warnungen«, »Unter Soll« und »Angaben fehlen« grenzen die Liste ein. Ein ausgegrautes Soll ist der Standard des Plans. Fehlt eine Pflichtangabe, steht »fehlt« in ihrer Spalte. Die Erfahrungsstufe lässt sich direkt in der Zeile per Auswahl setzen (auf dem Smartphone im Dialogfenster der Person). Du kannst Personen anlegen und importieren.

**Eine Person bearbeiten.** Ein Klick auf eine Zeile öffnet das Dialogfenster der Person. Dort benennst Du sie um (auch zwei Schreibweisen zusammenführen) und bearbeitest ihre Angaben. Mit den Pfeilen oben blätterst Du zur vorherigen oder nächsten Person in der aktuellen Sortierung und Filterung der Liste; Änderungen werden dabei gespeichert.

**Mehrere Personen auf einmal ändern.** Setze das Häkchen vor den Zeilen; Umschalt-Klick wählt einen ganzen Bereich, das Häkchen in der Kopfzeile alle angezeigten. Die Auswahl bleibt beim Suchen und Filtern bestehen, und die Seite nennt, wie viele ausgewählte Personen ausgeblendet sind. Dann kannst Du für alle die Erfahrungsstufe, die Soll-Stunden (leer = Standard des Plans) oder eine Angabe setzen und das mit »Rückgängig« im Hinweis zurücknehmen, der einige Sekunden lang erscheint. »Personendaten löschen« entfernt nach einer Bestätigung Anwesenheit, Soll und Angaben; Namen und Einträge in Schichten bleiben, und das lässt sich nicht rückgängig machen.

**Lab.** Im Tab »Lab« probierst Du Einteilungen aus, ohne den Plan zu verändern. Der Tab ist ab 1024 Pixel Breite nutzbar; auf kleineren Bildschirmen zeigt er nur einen Hinweis. Gezeigt wird der Tag der gewählten Schicht, sonst der erste Tag; mit ‹ › wechselst Du den Tag.

- **Raster:** Jede Zeile ist ein Schichttyp, jeder Kasten eine Schicht mit allen Namen. Einsätze sind volle Chips, Wünsche gestrichelt. ★ zeigt die Beliebtheit, ⚠ eine Doppelbelegung. Eine Person verschiebst Du per Ziehen auf eine andere Schicht oder mit der Tastatur: Enter auf dem Chip nimmt sie auf, Enter auf »Hierher« legt sie ab, Esc bricht ab. Bei einem Wunsch macht ✓ einen Einsatz daraus, ✕ entfernt die Person oder lehnt den Wunsch ab. Entf auf dem Chip wirkt wie ✕.
- **Seitenfeld:** Es zeigt Stunden und Last jeder Person, jeweils live und mit Lab, dazu ihre Angaben pro Tag. Mit dem Suchfeld und der Sortierung findest Du Personen schnell. Mit »Person hinzufügen« legst Du eine neue Person an. Sie wird aber erst gespeichert, wenn Du sie einteilst; ohne Einteilung geht sie beim Neuladen verloren.
- **Änderungen und Rückgängig:** Die Liste »Änderungen« zeigt jeden Schritt, einzelne Schritte nimmst Du dort zurück. ↶ oder Strg/Cmd+Z macht den letzten Schritt rückgängig, solange der Fokus im Lab ist.
- **Varianten:** Mit »Speichern« sicherst Du den Stand als benannte Variante auf dem Server. Ohne geladene Variante fragt das Lab nach dem Namen. Im Menü »…« benennst Du eine Variante um, löschst sie oder speicherst den Stand als neue Variante. Pro Plan sind bis zu 50 Varianten möglich. Im Auswahlfeld »Variante« wechselst Du zwischen ihnen. Eine Variante ist eine Liste von Änderungen, keine Momentaufnahme: Sie wird auf den jeweils aktuellen Stand angewendet, neue Anmeldungen anderer Personen sind also schon enthalten. Ungespeicherte Änderungen gehen beim Neuladen verloren; der Browser warnt beim Verlassen der Seite.
- **Übernehmen:** »Übernehmen« öffnet eine Zusammenfassung mit Einteilungen, Ablehnungen und Entfernungen. Entstehen dabei Doppelbelegungen, nennt der Dialog die Personen, blockiert aber nicht. Erst danach ändert sich der Plan, und der Hinweis bietet »Rückgängig« an, solange die Seite offen ist. Gesperrte Schichten bleiben im Lab bedienbar, das Lab entsperrt aber nichts.

**Personen importieren.** »Personen importieren« liest eine CSV-Datei (auch aus Excel) oder eingefügten Text; eine Liste mit einem Namen pro Zeile genügt. Bei mehreren Spalten ist die erste Zeile die Überschrift. Spalten werden nach ihrer Überschrift zugeordnet, Du kannst das je Spalte ändern, und »Vorlage herunterladen« liefert die passende Kopfzeile. Auswahlfelder erwarten den Namen der Option, Ja/Nein-Felder `ja` oder `nein`, Zeiten `23.05.2026 10:00`. Bei vorhandenen Personen überschreiben gefüllte Zellen den Wert, auch eigene Angaben der Person; leere Zellen ändern nichts. Die Vorschau zeigt, was passiert. Solange eine Zeile fehlerhaft ist, wird nichts importiert. Höchstens 500 Personen auf einmal, Namen höchstens 20 Zeichen. Felder und Optionen legst Du vorher unter »Einrichtung« an.

**Programm.** Hier trägst Du ein, was beim Event passiert, zum Beispiel Vorträge oder Acts, und siehst, wofür noch eine Schicht fehlt. Ein Programmpunkt hat einen Titel, einen Beginn, eine Dauer und beliebig viele Schichttypen, dazu optional eine Beschreibung und bis zu zwei Links mit eigener Beschriftung (leer heißt »Link öffnen«, bei zwei Links »Link 1« und »Link 2«). Er gehört zu einer Schicht, wenn deren Schichttyp eingetragen ist und sich die Zeiten überschneiden. Wo das Programm im Schichtplan erscheint, steht unter »Ansichten«.

Die Liste ist nach Tagen gruppiert. Du kannst nach Titel suchen, nach Schichttyp filtern und mit »Ohne Schicht« alles zeigen, was noch offen ist: »ohne Schicht«, eine »Lücke«, die keine Schicht abdeckt, oder »kein Schichttyp«. »Schicht anlegen« öffnet den Schichtdialog mit Schichttyp, Beginn und Dauer der Lücke (auf dem Smartphone im Dialog des Programmpunkts).

»Programmpunkt hinzufügen« öffnet ein Dialogfenster; mit »Hinzufügen und nächster« trägst Du mehrere nacheinander ein. Ein Klick auf eine Zeile öffnet den Programmpunkt, mit den Pfeilen blätterst Du durch die Liste, und Änderungen werden dabei gespeichert. Mit den Häkchen (auch für einen ganzen Tag) verschiebst Du mehrere Punkte um einige Minuten, setzt, ergänzt oder entfernst ihre Schichttypen oder löschst sie. Das lässt sich mit »Rückgängig« zurücknehmen.

**Programm importieren.** »Programm importieren« liest eine CSV-Datei oder eingefügten Text. Bei einer Tabelle ordnest Du die Spalten zu (ID, Tag, Beginn, Ende oder Dauer, Titel, Schichttypen, bis zu zwei Links mit Beschriftung, Beschreibung); »Vorlage herunterladen« liefert die Kopfzeile. Ohne Tabelle gilt eine Zeile pro Programmpunkt, zum Beispiel `1 14:00-14:45 Keynote @Bühne` oder `23.5. 15:00+90m Panel @Bühne @Technik`; eine Zeile wie `[@Bühne]` gilt für die folgenden. Schichttypen müssen vorher im Plan angelegt sein. Die Vorschau zeigt, was neu ist, was geändert wird und wo eine Schicht fehlt. Beim erneuten Import werden Punkte über die ID wiedererkannt, sonst über Titel und Beginn. Punkte, die in der Liste fehlen, werden nur gelöscht, wenn Du das Häkchen dafür setzt; enthält die Liste IDs, trifft das nur Punkte mit ID. Höchstens 500 Programmpunkte auf einmal.

**Einrichtung.** Hier legst Du die Regeln des Plans fest. Die Abschnitte stehen in dieser Reihenfolge: Personenfelder, Erfahrung, Bereiche, Anwesenheit, Arbeitszeit.

- **Personenfelder** (Auswahl, Zahl, Ja/Nein, Text), die Teilnehmende oder die Koordination ausfüllen. Bei Feldern der Koordination wählst Du, ob Teilnehmende den Wert sehen: »Koordination, für Teilnehmende sichtbar« oder »Nur Koordination«. Sichtbare Werte stehen unter »Meine Schichten als PDF« und beim Eintragen, ändern lassen sie sich dort nicht. Sie werden sofort gespeichert.
- **Erfahrung:** Wähle das Auswahlfeld, das als Erfahrung gilt. Die Reihenfolge der Optionen ist die Stufe, die niedrigste zuerst (z. B. »Neu < Erfahren < Profi«). Die Stufe gilt global für jede Person, nicht pro Bereich: Wer an der Technik Profi ist, ist an der Bar nicht automatisch Profi. Du setzt sie deshalb einmal pro Person, im Tab »Personen« oder im Dialogfenster der Person. Im Schichtplan sehen Admins vor jedem Namen (Listen und Schicht-Popover) die Stufe als kleinen Kreis: leerer Ring = niedrigste, voll = höchste Stufe.
- **Bereiche:** Eine Tabelle mit allen Schichttypen und den Werten, die für ihre Schichten gelten:

  | Spalte | Bedeutung |
  |---|---|
  | Faktor | Belastungsfaktor: wie stark eine Stunde in diesem Bereich zählt (Standard 1). |
  | Beliebtheit | »Automatisch« (beliebt, sobald die Schicht überbucht ist; sehr beliebt ab doppelt so vielen Interessierten wie Plätzen), »Beliebt«, »Sehr beliebt« oder »Nicht beliebt«. |
  | Erfahrungsbedarf | Wie viele Personen mindestens ab einer Stufe eingeteilt sein müssen, je Stufe ein Feld. Jede Person zählt nur einmal: »1 ab Erfahren« und »1 ab Profi« verlangt zwei Personen, eine davon Profi. Die Spalte erscheint nur, wenn ein Erfahrungsfeld gewählt ist. |

  Jede Zeile speichert, sobald Du das Feld verlässt. Die Werte gelten für alle Schichten des Bereichs; einzelne Schichten stellst Du im Schicht-Dialog abweichend ein. Beim Erfahrungsbedarf gilt für leere Felder dort der Wert des Schichttyps, 0 schaltet eine Stufe ab.
- **Anwesenheit und Arbeitszeit:** Frage die Anwesenheit (von/bis) ab und setze die Arbeitszeitregeln: Soll-Stunden pro Person, Mindestpause und Höchststunden pro Tag. Diese Angaben speichert »Speichern«.

Datenschutz: Angaben, die Teilnehmende selbst machen, kann jede Person lesen, die den Namen kennt, weil es keinen Login gibt. Das gilt auch für Felder, die »für Teilnehmende sichtbar« sind. Felder mit »Nur Koordination« sehen nur Admins.


## Export

Über den Eintrag „Export“ im Menü „Verwaltung“ erzeugst Du Dateien und druckfertige PDFs. Dafür brauchst Du das Adminpasswort. Links wählst Du das Format, nach Zweck gruppiert; rechts stehen Beschreibung und Einstellungen (Sprache, QR-Code usw.). Das zuletzt benutzte Format und seine Einstellungen bleiben im Browser vorgewählt. Sind in der Planansicht Filter aktiv, kannst Du „Nur gefilterte Schichten exportieren“ einschalten, dann gelten diese Filter. Die PDFs entstehen direkt in Deinem Browser und lassen sich in Deutsch oder Englisch erzeugen (Voreinstellung: die Sprache der Seite). Sie sind für Schwarzweißdruck gedacht: Farben verstärken nur, nichts hängt allein an einer Farbe. Auf jeder Seite stehen unten der Dokumenttyp mit Veranstaltungstitel, die Seitenzahl und der Zeitpunkt des Exports.

### JSON

Alle Daten des Schichtplans als JSON-Datei, zum Weiterverarbeiten oder als Sicherung.

### CSV

Alle Schichten als Tabelle mit Schichttyp, Zeiten und Teilnehmenden, für Tabellenkalkulationen.

### Chat-Text (offene Schichten, TXT)

Eine Übersicht der Schichten mit freien Plätzen als Text, praktisch zum Teilen in einem Chat.

### Poster (PDF)

Ein DIN-A4-Blatt quer pro Schichttyp und Tag, nach Schichttypen sortiert. Die bereits Eingetragenen sind vorgedruckt, für weitere Namen gibt es Schreibzeilen. Gesperrte Plätze sind schraffiert. Hänge die Blätter als Matrix auf: Schichttypen als Spalten, Tage als Zeilen; die Position steht klein auf jedem Blatt. So kannst Du während des Events auf Papier umsteigen. Optional druckst Du einen QR-Code mit, der zum Plan führt (Voreinstellung: aus; wer das Poster sieht, kann den Plan öffnen).

[![Beispiel-Poster: Tabelle mit Zeitfenstern als Zeilen und Spalten für Namen, einige Plätze schraffiert](/images/export-poster-de.png)](/images/export-poster-de.png)

### Aushang (offene Schichten, PDF)

Eine A4-Seite hoch für Aushang oder Chat: alle Schichten mit freien Plätzen nach Tagen gegliedert, mit den bereits Eingetragenen und einem QR-Code zum Plan (Voreinstellung: an). Volle, gesperrte und unbegrenzte Schichten fehlen.

[![Beispiel-Aushang: Schichten mit freien Plätzen nach Tagen gegliedert, mit QR-Code](/images/export-open-de.png)](/images/export-open-de.png)

### Schichtliste (PDF)

Alle Schichten chronologisch als Tabelle mit Zeit, Bereich, Besetzung, Namen und Kommentar. Mit „Gruppierung“ wählst Du, ob nach Zeit (Tag für Tag) oder nach Schichttyp (danach nach Tag) gruppiert wird.

[![Beispiel-Schichtliste: Tabelle mit Zeit, Bereich, Besetzung, Namen und Kommentar](/images/export-shift-list-de.png)](/images/export-shift-list-de.png)

### Persönlicher Plan (PDF)

Eine oder mehrere A5-Seiten pro Person mit den eigenen Schichten: ein Zeitstrahl pro Tag und darunter eine Liste mit Ort und Kommentar. Offene Wünsche sind gestrichelt. Neben jeder Schicht steht, was aus dem Programm währenddessen läuft (Beginn, Ende, Titel und Dauer). Andere Namen stehen nicht darauf. Wähle eine einzelne Person oder „Alle Personen“ (eine Seite je Person), optional mit QR-Code zum Plan.

[![Beispiel eines persönlichen Plans: Zeitstrahl pro Tag und darunter eine Liste der eigenen Schichten](/images/export-personal-plan-de.png)](/images/export-personal-plan-de.png)

Teilnehmende ohne Adminpasswort können ihren eigenen Plan selbst laden: Der Knopf „Meine Schichten als PDF“ in der Leiste über den Schichten öffnet ein Fenster, in dem Du Deinen Namen wählst und den Plan herunterlädst. Der Plan wird nur über den Spitznamen abgerufen, es gibt dafür keinen weiteren Schutz.

### Koordination: Personenliste (PDF)

Eine Zeile pro Person mit Erfahrung, Soll- und Ist-Stunden, Last, Anwesenheit, Personenfeldern, Warnungen und Wünschen. Sie ist die „zweite Bildschirmseite“ für die Koordination und enthält Namen, gib sie also nicht aus der Hand. Du wählst Papier (A4 oder A3 quer, A3 bietet Platz für mehr Personenfelder), Sortierung (nach Name oder Last) und ob Personenfelder gedruckt werden. Die Liste umfasst immer alle Personen, Filter gelten hier nicht.

[![Beispiel-Personenliste: eine Zeile pro Person mit Soll- und Ist-Stunden und Warnungen](/images/export-person-list-de.png)](/images/export-person-list-de.png)

### Koordination: Matrix Bereich × Tag (PDF)

Eine Übersicht, wo es klemmt: Schichttypen als Zeilen, Tage als Spalten. Jede Zelle zeigt belegte und benötigte Plätze mit Balken, Anzahl der Schichten, offene Plätze, fehlende Erfahrene und beliebte Schichten (Stern). Eine Spalte „Anforderungen“ nennt Beliebtheit und Mindesterfahrung je Typ, aber nur, wenn sie vom Normalfall abweichen; der Belastungsfaktor steht unter dem Namen des Typs. Eine Zeile und eine Spalte „Gesamt“ summieren je Tag und je Typ. Ohne Namen, nur bei eingeschalteter Koordination. Bei vielen Tagen wähle A3 oder lass die Tage gleichmäßig auf mehrere Blöcke untereinander verteilen (die Spalte „Gesamt“ steht in jedem Block). Das Papier (A4 oder A3) merkt sich der Dialog für jedes Format getrennt. Filter gelten hier nicht.

[![Beispiel-Matrix: Schichttypen als Zeilen, Tage als Spalten, in jeder Zelle belegte und benötigte Plätze mit Balken](/images/export-matrix-de.png)](/images/export-matrix-de.png)

### Koordination: Besetzungs-Heatmap (PDF)

Wann ist wo wie viel besetzt? Je Tag eine Übersicht: Schichttypen als Zeilen, Uhrzeiten als Spalten (Stunden-, bei halben oder Viertelstunden feineres Raster). Jede Zelle zeigt Eingetragene und Bedarf aller Schichten des Typs, die dann laufen: leer (roter Rahmen), teilweise (Blautöne mit Anzeige am linken Rand), voll (dunkel), überbucht (orange mit Doppelrahmen, die Zahl bleibt „Eingetragene/Bedarf“), beliebig viele (∞) und gesperrte Schichten (Schloss). Ist in einer Zelle eine Schicht überbucht, eine andere aber nicht voll, siehst Du die Zelle als teilweise besetzt, die Zahl zählt nur besetzte Plätze, und ein kleines orangenes Quadrat unten rechts zeigt die Überbuchung. Platzhalter (0 Plätze) zählen nicht mit; läuft nur ein Platzhalter, ist die Zelle grau und ohne Zahl. Schichten nach Mitternacht zählen bis zur Tagesgrenze des Plans zum Vortag. Ohne Namen, nur bei eingeschalteter Koordination; Papier A4 oder A3 quer. Filter gelten hier nicht.

[![Beispiel-Heatmap: Schichttypen als Zeilen, Uhrzeiten als Spalten, Zellen mit Besetzung und Bedarf](/images/export-heatmap-de.png)](/images/export-heatmap-de.png)

### Zeitstrahl-Übersicht (PDF)

Der Tag als Zeitstrahl: je Tag ein Block mit Schichttypen als Zeilen und der Uhrzeit waagerecht. Jede Schicht ist ein Balken mit Zeit und Besetzung (z. B. „2/3“), die Füllung zeigt den besetzten Anteil; niemand eingetragen (roter, dicker Rahmen), überbucht (Doppelrahmen und +), beliebig viele (gestrichelt, ∞) und gesperrte Schichten (Schloss) sind markiert. Überlappende Schichten eines Typs stehen untereinander. Sind Programmpunkte eingetragen, stehen sie mit Beginn und Titel über den Balken ihres Schichttyps, auch dort, wo noch keine Schicht angelegt ist; Punkte ohne Schichttyp fehlen. Sehr kurze Balken zeigen nur die Zahl oder gar keinen Text. Optional druckst Du die eingetragenen Namen in die Balken mit. Die Zeitachse ist wahlweise je Tag eigen (Standard) oder für alle Tage gleich (frühester Beginn bis spätestes Ende des ganzen Plans), damit sich Tage vergleichen lassen. Das Format braucht keine Koordination und ersetzt die frühere Zeittafel; Papier A4 oder A3 quer, Filter gelten hier nicht.

[![Beispiel-Zeitstrahl: Schichten als Balken auf der Uhrzeit-Achse, nach Schichttypen in Zeilen](/images/export-timeline-de.png)](/images/export-timeline-de.png)

## API für Entwickler:innen

Alle Funktionen des Frontends stehen auch als API zur Verfügung. Die Referenz (auf Englisch) findet sich unter [api-docs](/api-docs).

