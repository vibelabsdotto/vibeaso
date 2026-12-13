# VibeASO im Browser

| Bereich | Feature | Ort | Bedienung | Abnahme |
| --- | --- | --- | --- | --- |
| Zugang | Sitzung | /login | Passwort eingeben, später in der Seitenleiste abmelden | Ohne Sitzung führen alle Arbeitsseiten zum Login. API und Exporte verweigern den Zugriff auch nach Abmeldung. |
| Arbeitsbereich | Apps und Länder | / | App hinzufügen, Land wählen, nach Name oder ID suchen, Treffer auswählen | App und Land stehen im Auswahlfeld. Wechsel trennt Store-Messungen. |
| Aktualisierung | Abruf und Zeitplan | alle Arbeitsseiten | Aktualisieren oder täglichen Abruf einschalten | Status wechselt beim Abruf. Zeitplan bleibt nach Neuladen erhalten. Fehler überschreiben keine Messungen. |
| Suche | Keywords | /keywords | Einzelne oder mehrere Begriffe, Vorschlag oder CSV speichern | Duplikate werden je App und Land zusammengefasst. Filter und CSV-Download funktionieren. |
| Suche | Ränge und Treffer | /keywords | Aktualisieren, Keyword öffnen, Messung auswählen | Position, Zeitpunkt und damalige Ergebnisse erscheinen. Ohne Treffer bleibt der Rang leer. Verlauf ist exportierbar. |
| Bewertungen | Verlauf und Rezensionen | /bewertungen | Aktualisieren, nach Sternen filtern, CSV laden | Durchschnitt und Anzahl bleiben getrennt. RSS-Rezensionen erscheinen mit Datum und Sternen. |
| Quellen | Tageswerte | /quellen | JSON importieren, erneut importieren | Je Quelle erscheinen Zeitraum und Tageswerte. Derselbe Import ändert beim zweiten Mal nichts. |
| Oberfläche | Darstellung | alle Arbeitsseiten | Farbschema und Navigation umschalten | Bei 390 und 1440 Pixeln scrollt die Seite nicht horizontal. |
