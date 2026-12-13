# Pitwall – Web-Ansicht

Zum Ansehen der Daten am Rechner: Übersicht, Tankbuch, Kosten, Wartung, Fristen und Dokumente. Bearbeitet wird in der
App. Die Seite liest direkt aus deinem eigenen Supabase-Projekt (Einrichtung im Pitwall-Projekt unter
`supabase/README.md`); Projekt-Adresse und öffentlicher Schlüssel werden bei der Anmeldung eingegeben und bleiben
im Browser, nicht im Code. Die Seite selbst enthält keine Daten und keine Schlüssel.

Technik: TypeScript + Vite, einzige Bibliothek `@supabase/supabase-js`. Schriften Sora und Inter liegen unter
`public/fonts` (SIL OFL).

```
npm install
npm run dev      # Entwicklungsserver auf http://localhost:5173
npm test         # Berechnungen, dieselben Testfälle wie in der App (Node 22.18 oder neuer)
npm run build    # Typprüfung und fertige Seite in dist/
```

Die Berechnungen in `src/calc/` (Verbrauch voll bis voll, Fälligkeiten, Kosten) sind aus der App nachgebaut. Wer dort
eine Regel ändert, ändert sie hier mit.
