# Nina & Buddy — Pet Studio 3D

Progetto sperimentale con **Nina** (gattina) e **Buddy** (cagnolino) in 3D: demo web interattiva, modelli Blender di lavoro e file originali di riferimento.

> ⚠️ Nessun file in questa repository è un risultato 3D professionale validato. È un prototipo di studio su materiali, rig e movimento.

## Avvio rapido della demo

Da terminale, nella root del progetto:

```bash
python -m http.server 8000 --directory demo
```

Poi apri nel browser: **http://localhost:8000/**

La demo richiede un browser con **WebGL**. Usa le librerie incluse in `demo/vendor/` — **non serve internet/CDN**.

Nella demo puoi:
- **Nina**: ruotare/zoomare con il mouse, cambiare animazione dal menu, attivare/disattivare l'effetto pelo
- **Buddy**: provare la mandibola, mostrare lo scheletro, cambiare azione (movimenti trasferiti da Nina in prova)

## Struttura del progetto

| Cartella / File | Contenuto |
|---|---|
| `demo/` | Pagina web, modelli 3D della demo (`assets/*.glb`) e librerie Three.js locali (`vendor/`) |
| `lavoro/` | Script Python di costruzione sperimentale e versioni Blender generate (`.blend`) |
| `originali/` | File originali forniti: `Nina.blend`, `Nina.glb`, `Buddy.zip`, `nina-3d-export.zip`, immagini e video di riferimento |
| `LEGGIMI.txt` | Note originali del progetto, limitazioni e istruzioni di avvio |

## Limitazioni note

- **Buddy**: rig a 36 ossa di cui 5 facciali sperimentali — non è un rig facciale completo. Le azioni da Nina sono un trasferimento dal vivo delle rotazioni, non clip salvate nel GLB; mancano traslazioni, mimica, foot locking e revisione anatomica. Le zampe sono vincolate al piano avanti/indietro nella posa di riposo: non è garantita una camminata corretta.
- **Nina**: bocca interna e lingua nascoste per evitare distacchi, non riparate. Il pelo è un effetto grafico provvisorio, non un nuovo groom esportato.
- Gli script in `lavoro/` sono storici e usano percorsi assoluti `/home/user`: vanno adattati prima di rieseguirli.
- I file GLB e Blender sono copie di lavoro.

## Avvertenze

- Verificare i diritti dei riferimenti e le licenze delle librerie prima di qualsiasi distribuzione.
- **Non pubblicare materiali privati senza autorizzazione.**

## Licenza

Questo progetto è rilasciato con **licenza open source MIT** (vedi file [`LICENSE`](LICENSE)): puoi usarlo, copiarlo, modificarlo e distribuirlo liberamente, anche commercialmente, mantenendo il copyright e questa nota di licenza.

Le librerie di terze parti incluse in `demo/vendor/` (Three.js e addons) restano soggette alle rispettive licenze open source.
