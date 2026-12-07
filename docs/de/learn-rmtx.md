# RMTX lernen

RMTX ist der bevorzugte Einstieg für neue deklarative XTend-Anwendungen in 0.9.1. Du schreibst `.rmtx` mit einer TSX-kompatiblen Grammatik und qualifizierten `RMT.Program`-Operatoren. RMT Model besitzt den fachlichen Zustand, Actions verarbeiten Nutzerabsichten und Maraca verbindet die Anwendung mit Kernel, Fabric und nativen Komponenten.

## Den passenden Weg wählen

Wähle RMTX, wenn du Views und Orchestrierung gemeinsam deklarieren möchtest. Die Grammatik ist kein ausführbares React-Template: geschlossene Operatoren und Ausdrucksregeln werden vor dem Build geprüft. React und Vue bleiben explizite XTensions hinter einer Providergrenze. HTML-/JavaScript-Anwendungen können weiterhin [XTend Classic](./xtend-classic.md) verwenden.

## Lernfolge

1. Erzeuge eine kleine Anwendung im [Quick Start](./rmtx-quick-start.md).
2. Verbinde State, Actions und native Events im [Authoring Guide](./rmtx-authoring.md).
3. Prüfe Operatoren und Profile in der [Sprachreferenz](./rmtx-reference.md).
4. Nutze den [nativen Komponentenkatalog](./rmtx-native-components.md).
5. Verbinde bestehende Quellen über [gemischte Projekte](./rmtx-projects.md).
6. Ergänze bei Bedarf [SSR und Resume](./rmtx-ssr-resume.md).

## Im Browser ausprobieren

Der [Playground](./learn-rmt-playground.md) beginnt mit RMTX-Profil 8 und einer nativen CSR-Vorschau. Die Beispiele zeigen Text, Actions, bedingte Views und typisierte Repeat-Keys. Die Vorschau besitzt einen eigenen Root und wird beim Verlassen freigegeben. Frameworkprovider und eigene Dateisystemimporte gehören in ein lokales Projekt.

## Bestehende Classic-Anwendungen

[RMT Classic lernen](./learn-rmt.md) erklärt weiterhin `.rmt`. Bestehende Classic-Artikel, technische `vnext-*`-Exporte und Compiler-Wirekennungen behalten ihre Bedeutung. Ein neues RMTX-Frontend verlangt keine pauschale Migration funktionierender Classic-Quellen.
