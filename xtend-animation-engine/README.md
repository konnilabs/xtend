# XTend Animation Engine

## Deutsch

Die Animation Engine berechnet einen Wert aus Keyframes und einer Position.
Für Kapitel, mehrere Spuren und Scrollen gibt es [XTend Motion](../xtend-motion/README.md).
Beide Pakete sind lokale, private ESM-Pakete. Die Installationsanleitung steht im Motion-README.
Für zeitgesteuerte RMT-Transitions gelten weiterhin die Bestands-API und ihre eigenen Dauerregeln.

## English

The Animation Engine samples a numeric track at an absolute position.
Use [XTend Motion](../xtend-motion/README.md) to coordinate chapters, multiple tracks or scrolling.
Both are local private ESM packages. See the Motion README for installation.
Timed RMT transitions keep their existing API and duration rules.

## Beispiel / Example

```js
import { bindAnimation, createAnimationSampler, createStyleOutput } from '@ccslabs/xtend-animation-engine';

const turn = createAnimationSampler([{ offset: 0, value: 0 }, { offset: 1, value: 180 }]);
console.log(turn.sample(0.55)); // 99° (within floating-point tolerance)
const binding = bindAnimation(turn, createStyleOutput(document.querySelector('#dial'), 'rotate'));
binding.setProgress(1);
binding.setProgress(0.55);
binding.release();
```

| Vertrag / Contract | Deutsch | English |
| --- | --- | --- |
| Keyframes | Mindestens zwei endliche Zahlenpaare, streng aufsteigende Offsets von 0 bis 1. | At least two finite pairs, offsets strictly increasing from 0 to 1. |
| Fortschritt / Progress | Endliche Werte werden auf 0 bis 1 begrenzt. Ungültige Eingaben werfen vor dem Schreiben. | Finite positions clamp to 0 through 1. Invalid inputs throw before writing. |
| `{ easing }` | Pro Segment gilt `linear` als Standard. `ease-in-out` verwendet Smoothstep. Eine Zahlenfolge von 0 bis 1 wird gleichmäßig abgetastet und darf überschwingen. | Per segment, use the default `linear`, cubic smoothstep via `ease-in-out`, or uniformly spaced samples starting at 0 and ending at 1. Intermediate values may overshoot. |
| Output | Eigene Zahlensenke mit `write(value)` und optionalem `release()`. Endpunkte und Pausen beenden die Bindung nicht. | Supply a numeric sink with `write(value)` and optional `release()`. Endpoints and pauses keep the binding alive. |
| DOM | `opacity` (0…1), `rotate` (Grad), `scale` (Faktor), `translateX` oder `translateY` (Pixel). Beide Achsen belegen dieselbe CSS-Eigenschaft. | `opacity` (0…1), `rotate` (degrees), `scale` (factor), `translateX` or `translateY` (pixels). Both axes share one CSS property. |
| Cleanup | `release()` ist idempotent und stellt nur den noch eigenen Inline-Wert wieder her. | `release()` is idempotent and restores the previous inline value only while it is still owned. |
