# Ohrwurm: Einrichtung

Ohrwurm ist eine Web-App, die du wie eine normale App auf den Homescreen legst. Du scannst eine QR-Karte, das Lied läuft über die Spotify-App auf deinem Handy, und Ohrwurm zeigt dabei weder Titel noch Interpret an. Mit „Auflösen“ siehst du Jahr, Titel, Interpret und Cover.

**Was du brauchst:**
- Spotify **Premium**. Ohne Premium lässt Spotify keine fremde App die Wiedergabe steuern.
- Einen kostenlosen **GitHub**-Account (zum Hosten der App)
- Die **Spotify-App** auf dem Handy

Die Einrichtung dauert etwa 15 Minuten und ist nur einmal nötig.

---

## Schritt 1: App online stellen (GitHub Pages)

1. Melde dich auf https://github.com an und klicke oben rechts auf **+ → New repository**.
2. Name: `ohrwurm`, Sichtbarkeit: **Public** → **Create repository**.
3. Klicke auf **uploading an existing file** und ziehe **alle Dateien aus diesem Ordner** hinein (nicht den Ordner selbst) → **Commit changes**.
4. Gehe auf **Settings → Pages**. Wähle unter „Branch“ `main` und `/ (root)` → **Save**.
5. Nach ein bis zwei Minuten ist die App erreichbar unter
   `https://DEIN-GITHUB-NAME.github.io/ohrwurm/`

Notiere dir diese Adresse genau so, mit `/` am Ende. Sie ist gleichzeitig deine **Redirect URI**.

## Schritt 2: Spotify-App anlegen

1. Öffne https://developer.spotify.com/dashboard und melde dich mit deinem Spotify-Konto an. Akzeptiere die Nutzungsbedingungen, falls Spotify danach fragt.
2. Klicke auf **Create app** und fülle aus:
   - App name: `Ohrwurm`
   - App description: `Familien-Musikquiz`
   - Redirect URI: `https://DEIN-GITHUB-NAME.github.io/ohrwurm/` (→ **Add**)
   - Bei „Which API/SDKs are you planning to use?“ **Web API** ankreuzen
3. Bestätige die Bedingungen und klicke auf **Save**.
4. Kopiere in der App unter **Settings** die **Client ID** (32 Zeichen).

Falls beim Login später „User not registered in the Developer Dashboard“ erscheint: Trage unter **Settings → User Management** deinen Namen und die E-Mail deines Spotify-Kontos ein.

## Schritt 3: Aufs Handy holen

1. Öffne `https://DEIN-GITHUB-NAME.github.io/ohrwurm/` auf dem Handy:
   - **iPhone:** in Safari → Teilen-Symbol → **Zum Home-Bildschirm**
   - **Android:** in Chrome → ⋮ → **Zum Startbildschirm hinzufügen** / **App installieren**
2. Starte Ohrwurm **über das neue Symbol auf dem Homescreen**.
3. Trag die Client ID ein → **Speichern** → **Mit Spotify verbinden** → zustimmen.
4. Erlaube den Kamerazugriff, sobald du das erste Mal scannst.

Mach die Einrichtung im Homescreen-Symbol und nicht im Browser-Tab, denn auf dem iPhone speichern die beiden ihre Daten getrennt.

## Schritt 4: Karten basteln

Jede Karte braucht vorne einen QR-Code mit dem Spotify-Link des Liedes. Auf die Rückseite kommen Jahr, Titel und Interpret.

So bekommst du den Link: In Spotify beim Lied auf **⋯ → Teilen → Link kopieren**. Ohrwurm erkennt Links wie
`https://open.spotify.com/track/…` und `spotify:track:…`.

**Achtung:** Am Handy kopiert Spotify manchmal Kurzlinks (`spotify.link/…`). Die funktionieren nicht. Kopiere den Link am besten in der Desktop-App oder im Webplayer (open.spotify.com).

Aus dem Link machst du dann mit einem beliebigen QR-Generator einen Code.

## Spielen

1. Öffne vor dem Spiel kurz die **Spotify-App**, damit sie „wach“ ist. Dann wechselst du zu Ohrwurm.
2. **Karte scannen** → Lied läuft, man sieht nur die drehende Schallplatte.
3. **Pause / Weiter** nach Bedarf, mit **Auflösen** kommt die Lösung.
4. In den Einstellungen (⚙︎) kannst du:
   - eine **zufällige Startstelle** einschalten (schwerer!)
   - die **Wiederholung** des Liedes ein- oder ausschalten
   - die **Nachfrage vor dem Auflösen** ein- oder ausschalten

**Gut zu wissen:** Ohrwurm zeigt nichts an. Auf dem **Sperrbildschirm** und in der Spotify-App selbst steht der Titel aber trotzdem. Halte das Handy also so, dass die Mitspielenden nicht draufschauen. Wenn das Lied in Schleife laufen soll, stellt Ohrwurm in Spotify die Wiederholung auf „aktuelles Lied“. Danach schaltest du sie in Spotify einfach wieder aus.

## Probleme?

| Meldung | Lösung |
|---|---|
| „Kein Spotify-Gerät gefunden“ / „Spotify-App schläft“ | Spotify-App öffnen, ein Lied kurz anspielen und pausieren, zurück zu Ohrwurm |
| „braucht Premium“ | Spotify verlangt Premium für die Steuerung |
| „INVALID_CLIENT: Invalid redirect URI“ | Die Redirect URI im Dashboard muss exakt der Adresse oben in der Einrichtung entsprechen (inkl. `/` am Ende) |
| Kamera geht nicht | Kamera für Safari/Chrome in den Handy-Einstellungen erlauben |
| Musik kommt aus der Box statt vom Handy | Funktioniert auch! Ohrwurm nimmt das gerade aktive Spotify-Gerät, z. B. eine Box über Spotify Connect |

Spotify erlaubt solchen privaten Apps höchstens 5 angemeldete Nutzer. Für ein Familienspiel reicht das, denn nur das Handy, auf dem gescannt wird, muss angemeldet sein.
