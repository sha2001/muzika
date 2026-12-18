# Muzika

Application web pour apprendre le solfège, en français. Elle propose pour l'instant douze exercices.

## Exercices

### Lecture de notes

Une portée affiche une série de notes ; il faut identifier chacune en cliquant la bonne touche d'un clavier de piano d'une octave.

- Clé de sol, clé de fa ou clé d'ut (1re, 3e ou 4e ligne), avec des notes sur deux lignes supplémentaires au-dessus et en dessous de la portée. La clé d'ut place le Do du milieu du piano sur la ligne qu'elle désigne ; l'indice rappelle la note repère de chaque clé.
- Armure au choix (de 7 bémols à 7 dièses) ou aléatoire.
- De 1 à 8 mesures en 4/4 ; la portée passe à la ligne toutes les 2 mesures.
- Altérations accidentelles (dièse, bémol, bécarre), activables ou non. Leur fréquence baisse quand l'armure est chargée.
- Le clavier d'une octave compte une réponse juste quelle que soit l'octave de la note ; Do♯ et Ré♭ sont la même touche.
- Chaque touche joue le son de la note. Une fois trouvée, la note prend son nom sous la portée : en vert du premier coup, en orange après une erreur.
- Quand la réponse dépend de l'armure ou d'un signe écrit plus tôt dans la mesure, un message explique pourquoi ; après deux erreurs, un indice est donné.

### Armures

Une portée n'affiche que la clé et une armure ; il faut cliquer les notes qu'elle altère.

- Dièses, bémols ou les deux ; clé de sol ou de fa.
- Option « Dans l'ordre de l'armure » (Fa Do Sol Ré La Mi Si pour les dièses, l'inverse pour les bémols).
- Les altérations trouvées passent en vert sur la portée ; la tonalité majeure et mineure relative est donnée à la fin.
- Un aide-mémoire rappelle l'ordre des altérations et comment trouver la tonalité.

### Intervalles

Deux notes s'affichent sur la portée ; il faut nommer l'intervalle (seconde à octave), puis sa qualité.

- Présentation mélodique ascendante, mélodique descendante, harmonique (notes ensemble), ou un mélange.
- Trois niveaux : le nom seulement ; le nom et la qualité (majeure, mineure, juste, et le triton Fa–Si) ; avec altérations, qui ajoute des intervalles augmentés et diminués.
- La qualité ne se demande qu'une fois le nom trouvé, et seules les qualités possibles sont proposées (une quinte est juste, diminuée ou augmentée, jamais majeure).
- Séries de 10 intervalles. Le bouton « Écouter » joue l'intervalle, qui est aussi joué une fois trouvé, avec son nombre de tons.
- Une fois l'intervalle trouvé, une explication pas à pas montre comment l'obtenir : les noms de notes à compter (avec les tons et demi-tons entre eux), l'intervalle sans altération, l'effet de chaque altération, puis comment construire cet intervalle au-dessus de la note grave.
- Un aide-mémoire donne la méthode pour compter et un tableau des tons par intervalle.

### Gammes

La portée montre une gamme de la tonique à l'octave ; chaque note porte déjà son nom, il faut choisir son altération (♭, aucune, ♯).

- Gammes majeures, mineures naturelles, harmoniques, mélodiques (forme ascendante), ou toutes.
- Tonalités jusqu'à 2, 4 ou 7 altérations à l'armure ; les mineures qui demanderaient un double dièse sont écartées.
- La structure de la gamme (1 ton, ½ ton, 1 ton ½) peut s'afficher entre les degrés.
- En cas d'erreur, le message rappelle l'écart attendu avec la note précédente, puis l'écart sans altération.
- À la fin, un bilan relie la gamme à son armure et explique les degrés haussés des mineures harmonique et mélodique. La gamme peut être écoutée.
- Séries de 5 gammes.

### Accords

Un accord s'affiche, notes superposées ; il faut trouver sa fondamentale, son type, puis, en option, sa position.

- Familles : majeurs et mineurs ; accords de trois sons (avec diminués et augmentés) ; accords de septième (7e de dominante, 7e majeure, 7e mineure, demi-diminué, 7e diminuée) ; ou tous.
- Option « Renversements » : état fondamental, 1er, 2e et 3e renversements.
- Les accords qui demanderaient une double altération, ou Mi♯, Si♯, Do♭, Fa♭, sont écartés.
- Le bouton « Écouter » joue l'accord en arpège puis plaqué.
- Une fois l'accord trouvé, une explication montre l'empilement en tierces, la qualité de chaque tierce, la quinte et la septième, la note à la basse avec le chiffrage, et comment construire l'accord.
- Séries de 10 accords.

### Rythmes

Deux exercices, au choix :

- **Compléter la mesure** : une figure de la mesure est remplacée par un « ? » ; il faut choisir la note ou le silence qui manque. L'explication additionne les durées et le comptage s'affiche sous les figures.
- **Taper le rythme** : deux mesures s'affichent. Après une mesure de décompte au métronome, on tape chaque note (clic, toucher ou barre d'espace). Chaque note passe en vert si elle est à temps, en orange si elle est un peu trop tôt ou trop tard, en rouge si elle est manquée ; les frappes en trop sont comptées. « Écouter » joue le rythme avant d'essayer.
- Mesures à 2/4, 3/4, 4/4 ou mélangées ; trois niveaux (rondes, blanches et noires ; puis croches et blanches pointées ; puis doubles croches, noires et croches pointées) ; tempo 60, 80 ou 100 ; comptage affiché ou non.
- Les figures longues commencent sur un temps (une blanche sur le 1er ou le 3e temps en 4/4) et il n'y a pas de silence pointé.

### Dictée musicale

On entend une courte mélodie en noires (2, 3 ou 4 mesures) ; la première note est écrite, il faut trouver les suivantes une à une au clavier. Chaque note trouvée s'écrit sur la portée, à sa place.

- Boutons d'écoute : « Tonalité » (l'accord de la tonique), « Mélodie », et « Dernière note trouvée + suivante » pour réécouter seulement le passage à trouver.
- Tonalités : Do majeur ; majeures jusqu'à 2 ♯ ou ♭ ; majeures et mineures jusqu'à 2 ou 3 ♯ ou ♭. En mineur, la sensible est haussée (mineur harmonique), avec le signe écrit une fois par mesure.
- Mouvement : notes voisines, avec des tierces, ou avec des sauts de quarte, de quinte et d'octave. Les mélodies commencent sur la tonique, la tierce ou la quinte, finissent sur la tonique, et évitent le triton et la seconde augmentée.
- Indices progressifs : réécouter, puis le sens et la taille du mouvement, puis le degré de la note.
- À la fin, un récapitulatif donne chaque note avec son degré et les mouvements entre les notes. Séries de 5 dictées.

### Tonalités relatives

Deux exercices, au choix :

- **Trouver la relative** : « Quelle est la relative mineure de Ré majeur ? ». On choisit la tonique (Do à Si), puis son altération. L'explication rappelle l'armure commune, le chemin d'une tonique à l'autre (trois notes, une tierce mineure) et montre les deux toniques sur la portée avec l'armure ; on entend l'accord de chaque tonique.
- **Majeur ou mineur ?** : une mélodie est écrite avec une armure ; il faut dire si elle est dans la tonalité majeure ou dans sa relative mineure. Les indices : la note finale (la tonique, en vert) et, en mineur, la sensible haussée par un signe accidentel (en orange).
- Options : armures jusqu'à 2, 4 ou 7 altérations ; sens de la question (majeure → mineure, mineure → majeure, les deux) ; clé pour les mélodies.
- L'aide-mémoire donne les deux tonalités de chaque armure. Séries de 10 questions.

### Tonalités voisines

Les cinq tonalités voisines d'une tonalité : la relative, les tonalités de la dominante et de la sous-dominante (un ♯ ou un ♭ de plus ou de moins), et leurs relatives. Trois exercices :

- **Trouver les voisines** : parmi dix tonalités proposées (armures proches et homonyme, piège classique), cliquer les cinq voisines. Chaque erreur dit combien d'altérations séparent les deux armures.
- **Quelle relation ?** : deux tonalités et leurs armures ; nommer la relation (relative, dominante, sous-dominante, relative de la dominante ou de la sous-dominante) ou répondre « Pas voisine ».
- **Vers quelle voisine module la mélodie ?** : une mélodie de 3 mesures commence dans une tonalité puis module ; elle est écrite avec l'armure de départ, donc les notes qui changent portent un signe. Il faut reconnaître la tonalité d'arrivée.
- Options : majeures seules ou majeures et mineures ; armures jusqu'à 2 ou 4 ♯ ou ♭ ; clé de sol ou de fa pour les mélodies.
- La partie qui module contient toujours les notes qui changent d'une gamme à l'autre et finit sur la nouvelle tonique. En mineur, la sensible est haussée.
- L'explication montre la carte des six tonalités (départ et voisines, rangées par armure et par mode). Pour une modulation, elle nomme les notes qui changent, montre les signes en orange et la tonique finale en vert. Séries de 10 questions.

### Cadences

Une phrase de quatre accords (I, un accord d'approche, puis la cadence) en accords serrés de trois sons, sur deux mesures. Il faut reconnaître la cadence formée par les deux derniers accords : parfaite (V – I à l'état fondamental), imparfaite (V⁶ – I ou V – I⁶), demi-cadence (… – V), plagale (IV – I) ou rompue (V – VI).

- **Lire la cadence** : la phrase est écrite sur la portée ; en option, on nomme d'abord le degré des deux derniers accords (I, II, IV, V, VI).
- **Écouter la cadence** : la phrase est jouée (avec une basse) ; la portée n'apparaît qu'après la réponse.
- Tonalités : Do majeur ; majeures jusqu'à 2 ♯ ou ♭ ; majeures et mineures jusqu'à 2 ou 4 ♯ ou ♭. En mineur, l'accord de V contient la sensible haussée et le II (diminué) n'est pas utilisé.
- Les accords s'enchaînent en bougeant le moins possible, sauf quand la cadence impose l'état fondamental ou un renversement.
- Choix des cadences : parfaite, demi-cadence et plagale, ou les cinq.
- L'explication donne les degrés et les notes de chaque accord, la position des accords de la cadence, sa règle et son effet (conclusive ou suspensive). Séries de 10 phrases.

### Modes

Les sept modes de la gamme majeure : ionien, dorien, phrygien, lydien, mixolydien, éolien, locrien. Trois exercices :

- **Reconnaître le mode (lecture)** : une gamme de la tonique à l'octave est écrite (sans armure, avec ses altérations) ; il faut nommer son mode.
- **Reconnaître le mode (écoute)** : la gamme est jouée en montant puis en descendant, suivie de l'accord de la tonique ; la portée n'apparaît qu'après la réponse.
- **Trouver la gamme mère** : « Ré dorien utilise les notes de quelle gamme majeure ? ». On choisit la tonique, puis son altération.
- Options : les quatre modes les plus courants (ionien, dorien, mixolydien, éolien) ou les sept ; toniques sur les notes de Do majeur, toujours Do, ou toutes (gamme mère jusqu'à 4 ♯ ou ♭) ; clé de sol ou de fa.
- Indices : la tierce (le mode sonne majeur ou mineur), puis la note qui change par rapport à la gamme majeure ou mineure de même tonique ; pour la gamme mère, le degré de départ du mode et le chemin le plus court vers sa tonique.
- L'explication montre les tons et demi-tons, la note caractéristique (en orange) et la gamme mère avec son armure. Séries de 10 questions.

### Transpositions

Une mélodie de 2 mesures est écrite dans une tonalité ; il faut la transposer d'un intervalle donné (« une quarte juste plus haut »).

- **D'abord la nouvelle tonalité** : on transpose la tonique (nom, puis altération). La seconde portée apparaît alors avec la nouvelle armure.
- **Puis chaque note** : la note de l'original est en bleu ; on donne le nom puis l'altération de la note transposée, qui s'écrit sur la seconde portée.
- Options : clé de sol ou de fa ; tonalités de départ (Do majeur, majeures jusqu'à 2 ♯ ou ♭, majeures et mineures jusqu'à 2 ♯ ou ♭) ; intervalles (secondes et tierces, quartes et quintes justes, ou tous de la 2de mineure à la 5te juste) ; sens (plus haut, plus bas, les deux) ; armure d'arrivée jusqu'à 2, 4 ou 6 ♯ ou ♭.
- Les mélodies transposées restent sur la portée (au plus une ligne supplémentaire) et sans double altération. En mineur, la sensible haussée se retrouve dans la transposition, avec le signe qu'il faut dans la nouvelle armure (un dièse peut devenir un bécarre).
- Indices : compter les notes de l'intervalle, puis penser en degrés ; pour l'altération, l'armure d'arrivée ou le signe de l'original.
- L'explication donne le chemin de la tonique, le changement d'armure, un tableau note par note avec les degrés et les signes transposés. Séries de 5 mélodies.

## Règles de solfège appliquées

- L'armure altère toutes les notes de ce nom, à toutes les octaves.
- Une altération accidentelle vaut pour la même note, à la même octave, jusqu'à la fin de la mesure, et remplace l'armure.
- Un bécarre annule l'armure ou une altération écrite plus tôt dans la mesure.
- Mi♯, Si♯, Do♭ et Fa♭ ne sont jamais écrits en altération accidentelle ; ils n'apparaissent que lorsque l'armure les impose.

## Démarrer

Il faut [Node.js](https://nodejs.org/) 22.12 ou plus récent (24 ou 26 conviennent aussi).

```bash
npm install
npm run dev
```

L'application s'ouvre sur http://localhost:5173 : la lecture de notes sur `/`, les armures sur `/armures.html`, les intervalles sur `/intervalles.html`, les gammes sur `/gammes.html`, les accords sur `/accords.html`, les rythmes sur `/rythmes.html`, la dictée sur `/dictee.html`, les tonalités relatives sur `/relatives.html`, les tonalités voisines sur `/voisines.html`, les cadences sur `/cadences.html`, les modes sur `/modes.html`, les transpositions sur `/transpositions.html`.

Autres commandes :

| Commande | Rôle |
|---|---|
| `npm test` | Lance les tests unitaires (Vitest) |
| `npm run build` | Vérifie les types et construit le site dans `dist/` |
| `npm run preview` | Sert le site construit |

Le fichier `.npmrc` du projet force le registre public `registry.npmjs.org`, pour que `package-lock.json` ne dépende d'aucun registre privé.

## Organisation du code

| Fichier | Contenu |
|---|---|
| `index.html`, `src/main.ts` | Page de lecture de notes |
| `armures.html`, `src/armures.ts` | Page des armures |
| `intervalles.html`, `src/intervalles.ts` | Page des intervalles |
| `gammes.html`, `src/gammes.ts` | Page des gammes |
| `accords.html`, `src/accords.ts` | Page des accords |
| `rythmes.html`, `src/rythmes.ts` | Page des rythmes |
| `dictee.html`, `src/dictee.ts` | Page de la dictée musicale |
| `relatives.html`, `src/relatives.ts` | Page des tonalités relatives |
| `voisines.html`, `src/voisines.ts` | Page des tonalités voisines |
| `cadences.html`, `src/cadences.ts` | Page des cadences |
| `modes.html`, `src/modes.ts` | Page des modes |
| `transpositions.html`, `src/transpositions.ts` | Page des transpositions |
| `src/music.ts` | Logique musicale : armures, règle des altérations, génération des exercices |
| `src/keyquiz.ts` | Vérification des réponses de l'exercice sur les armures |
| `src/intervals.ts` | Intervalles : calcul, noms français, génération des exercices |
| `src/scales.ts` | Gammes : construction, toniques par armure, génération des exercices |
| `src/chords.ts` | Accords : construction, renversements, noms et chiffrages |
| `src/rhythms.ts` | Rythmes : figures, génération des mesures, comptage, évaluation des frappes |
| `src/melody.ts` | Dictée : génération des mélodies tonales |
| `src/relativekeys.ts` | Tonalités relatives : noms, chemin entre les toniques, questions |
| `src/neighbors.ts` | Tonalités voisines : relations, propositions, paires, mélodies qui modulent |
| `src/progressions.ts` | Cadences : phrases de quatre accords, renversements, enchaînement |
| `src/modal.ts` | Modes : construction, gamme mère, note caractéristique, questions |
| `src/transpose.ts` | Transpositions : transposer une note ou une tonalité, réécrire dans la nouvelle armure, questions |
| `src/staff.ts` | Dessin des portées avec VexFlow |
| `src/keyboard.ts` | Clavier de piano d'une octave |
| `src/audio.ts` | Son de piano synthétisé et clics de métronome (Web Audio API) |
| `src/style.css` | Styles communs aux pages |
| `src/*.test.ts` | Tests de la logique musicale |

La logique musicale (`music.ts`, `keyquiz.ts`, `intervals.ts`, `scales.ts`, `chords.ts`, `rhythms.ts`, `melody.ts`, `relativekeys.ts`, `neighbors.ts`, `progressions.ts`, `modal.ts`, `transpose.ts`) ne dépend pas du navigateur : c'est elle que couvrent les tests.

## Technologies

- [Vite](https://vite.dev/) et TypeScript, sans framework.
- [VexFlow](https://www.vexflow.com/) pour la notation musicale. La police Bravura est incluse dans le build : l'application fonctionne sans accès réseau.
- Web Audio API pour le son.
