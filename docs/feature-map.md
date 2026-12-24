# VibeASO im Browser

| Bereich | Feature | Ort | Bedienung | Abnahme |
| --- | --- | --- | --- | --- |
| Zugang | Sitzung | /login | Passwort eingeben, später in der Seitenleiste abmelden | Ohne Sitzung führen alle Arbeitsseiten zum Login. API und Exporte verweigern den Zugriff auch nach Abmeldung. |
| Arbeitsbereich | Apps, Stores und Länder | / | App hinzufügen, App Store oder Google Play und Land wählen, nach Name oder ID suchen, Treffer auswählen | Land, Store und App stehen im Auswahlfeld, der Store auch neben dem App-Namen. Wechsel trennt Store-Messungen. |
| Aktualisierung | Abruf und Zeitplan | alle Arbeitsseiten | Aktualisieren oder täglichen Abruf einschalten | Status wechselt beim Abruf. Zeitplan bleibt nach Neuladen erhalten. Fehler überschreiben keine Messungen. |
| Suche | Keywords | /keywords | Einzelne oder mehrere Begriffe, Vorschlag oder CSV speichern | Duplikate werden je App und Land zusammengefasst. Filter und CSV-Download funktionieren. |
| Suche | Ränge und Treffer | /keywords | Aktualisieren, Keyword öffnen, Messung auswählen | Position, Zeitpunkt und damalige Ergebnisse erscheinen. Fehlt die eigene App, steht dort „Nicht unter den ersten …“ mit der Trefferzahl der Messung. Verlauf ist exportierbar. |
| Bewertungen | Verlauf und Rezensionen | /bewertungen | Aktualisieren, nach Sternen filtern, CSV laden | Durchschnitt und Anzahl bleiben getrennt. Rezensionen beider Stores erscheinen mit Datum und Sternen. |
| Quellen | Tageswerte | /quellen | JSON importieren, erneut importieren | Je Quelle erscheinen Zeitraum und Tageswerte. Derselbe Import ändert beim zweiten Mal nichts. |
| Oberfläche | Darstellung | alle Arbeitsseiten | Farbschema und Navigation umschalten | Bei 390 und 1440 Pixeln scrollt die Seite nicht horizontal. |
| Agents | Lesezugriff | /api/apps, /api/dashboard | Mit gültiger Sitzung abrufen | App-Liste und Dashboard einer App kommen als JSON. Ohne Sitzung antwortet der Server mit 401. |
| Agents | CLI | web/scripts/vibeaso.mjs | `--help` zeigt alle Befehle, `--json` liefert JSON | Erfassen, Keywords, Abruf, Ränge, Wettbewerber und Export funktionieren für beide Stores. Fehler enden mit Exitcode ungleich 0. |
