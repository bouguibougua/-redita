# Prompts — illustrations et modèles 3D des légendes

Rédigé le 30 novembre 2026 pour la liste de 20 légendes de l’époque ; la liste officielle compte 16 légendes depuis le 2 décembre 2026 (voir « État actuel »).
Les prompts sont en anglais, la langue que les générateurs comprennent le mieux. Seules les capacités restent à définir : ces prompts décrivent l’apparence.

## Mode d’emploi

**Illustration** — même série que les images actuelles (révision 2 de `assets/mythology/generation.json`) :
- joindre `assets/mythology/u-mazzeru.webp` comme **référence de style** (le prompt le précise : style seulement, pas le sujet) ;
- format paysage 3:2, 1536×1024, enregistré en `assets/mythology/<identifiant>.webp`.
- Les légendes qui ont déjà une illustration reprennent leur prompt d’origine, à utiliser seulement pour la refaire.

**Modèle 3D** — prompt « texte → modèle » (Tripo), dans le style des modèles déjà en jeu (Lupu, Fullettu) :
- personnage en **pose A** (bras écartés du corps) pour l’animation, sans socle ni décor ;
- les objets tenus en main se génèrent **à part** (ligne « Accessoire ») puis s’attachent dans Blender, comme la lanterne du Fullettu ;
- les lueurs, flammes, halos et particules se font en **effets dans le jeu**, pas dans le modèle ;
- prompt négatif commun à coller dans le champ « negative prompt » :

```text
photorealistic, realistic skin pores, multiple characters, extra limbs, fused fingers, base, pedestal, ground plane, background scene, text, logo, watermark, blood, gore
```

Variante plus fiable : coller d’abord le prompt 3D dans le générateur d’images (vue de face, fond gris uni), puis donner cette image à Tripo en « image → modèle ».

**Coût** : environ 40 crédits Tripo par modèle (dernière génération, le chantier). Les 14 modèles manquants coûteraient donc environ 560 crédits ; solde connu : 960 crédits au 15 novembre. Rien n’est lancé sans votre accord.

## État actuel

**Mise à jour du 2 décembre 2026 (revue avec l’enseignant).** La liste officielle compte désormais 16 légendes, quatre par
catégorie. U Stregu et A Stregha Bianca sont archivées (`archives/legendes-archivees.js`) ; La Roche au Moine et
U Cristu Neru ne sont plus prévues. Leurs prompts restent plus bas, pour mémoire. Le Serponchju a son modèle
(`assets/models/serponchju.glb`, fourni par le concepteur).

| Catégorie | Légende | Illustration | Modèle 3D |
|---|---|---|---|
| Attaque | Lion de Roccapina | oui (image tirée de la vidéo fournie) | `lion-roccapina.glb` |
| Attaque | U Surpatore | oui | `surpatore_vampire.glb` |
| Attaque | U Lupu Mannaru | oui | `lupu_mannaru.glb` |
| Attaque | A Squadra d’Arozza | oui | à faire |
| Défense | U Mazzeru | oui | `mazzeru.glb` |
| Défense | L’Orcu | oui | `orcu.glb` |
| Défense | A Mumma | oui | à faire |
| Défense | I Lacramanti | oui | pas nécessaire (brouillard, aucune figurine) |
| Enchantement | A Stregha | oui | à faire |
| Enchantement | U Diavule | oui | `diavule.glb` |
| Enchantement | Œil de Sainte-Lucie | oui | à faire |
| Enchantement | A Signadora | oui (`i-signadori.webp`, fournie par le concepteur) | pas nécessaire (purification, aucune figurine) |
| Ressources et utilitaire | A Fata | oui | à faire |
| Ressources et utilitaire | U Magu | oui | à faire |
| Ressources et utilitaire | U Fullettu | oui | `fullettu.glb` |
| Ressources et utilitaire | Anima in pena | oui | à faire |
| Événement mythologique | U Serponchju | non | `serponchju.glb` |
| Archivée | U Stregu | oui | — |
| Archivée | A Stregha Bianca | oui | — |

Il manque 4 illustrations et 14 modèles 3D.

## Attaque

### 1. Lion de Roccapina

Identifiant : `lion-roccapina` · illustration : oui (image tirée de la vidéo fournie) · modèle 3D : `lion-roccapina.glb` (déjà en jeu)

L’illustration actuelle vient de la vidéo : ce prompt sert seulement si vous voulez une version dans le style de la série.

**Illustration**

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: LE LION DE ROCCAPINA: majestic legendary lion in proud three-quarter profile facing right, heavy windswept mane shaped like weathered Corsican granite, calm powerful stare, low sea-cliff silhouette and pale moon; golden ochre, warm sand and black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Majestic legendary lion, powerful build, heavy mane made of chunky stylized locks like weathered Corsican granite, faint stone cracks on the shoulders. Full body, standing on all four legs in a neutral stance, head forward, tail relaxed, side profile clearly readable. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, golden ochre fur, darker brown mane, granite-grey accents. One single character, no base, no ground, no background, no text.
```

### 2. U Surpatore

Identifiant : `u-surpatore` · illustration : oui · modèle 3D : `surpatore_vampire.glb` (déjà en jeu)

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: U SURPATORE: sinister lean vampire in side profile, pointed ear and fangs, one clawed hand reaching right, ragged cloak, crimson moon; crimson red and black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Lean sinister Corsican vampire, pale grey skin, pointed ears, small fangs, long clawed fingers, ragged hooded cloak with a tattered hem and a crimson inner lining. Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, crimson red and near-black. One single character, no base, no ground, no background, no text.
```

### 3. U Lupu Mannaru

Identifiant : `u-lupu-mannaru` · illustration : oui · modèle 3D : `lupu_mannaru.glb` (déjà en jeu)

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: U LUPU MANNARU: large dark werewolf with muzzle raised howling right, pointed ears, heavy shoulders, broad simplified tufts of fur, blue full moon; blue and black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Large werewolf, heavy shoulders, digitigrade legs, sharp claws, spiky stylized fur tufts, rope belt with a torn cloth loincloth, wrapped wrists and ankles, open snarling muzzle. Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, deep blue fur, faded brown cloth, near-black. One single character, no base, no ground, no background, no text.
```

### 4. I Lacramanti

Identifiant : `i-lacrimenti` · illustration : oui · modèle 3D : à faire

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: I LACRAMANTI: spectral slender green woman in side profile facing right, lowered head, long hair flowing into simple streams of luminous tears and mist; turquoise emerald and black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Spectral weeping woman, slender, head slightly lowered, long hair flowing into luminous streams of tears, simple long tattered dress. Full body, floating upright facing the camera, arms held slightly away from the body, lower body fading into a soft wisp instead of feet. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, turquoise emerald and black, faint inner glow on the tears. One single character, no base, no ground, no background, no text.
```

### 5. A Squadra d’Arozza

Identifiant : `squadra-arozza` · illustration : oui · modèle 3D : à faire

Une seule silhouette, répétée en jeu pour former la procession. Capuche arrondie exprès : une cagoule pointue évoquerait d’autres images.

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: A SQUADRA D'AROZZA: solemn procession of dark hooded figures, faces hidden, each holding a tall candle, nearest figure large in foreground; dark cyan turquoise, black and tiny amber flames. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. One hooded penitent of a silent night procession, long plain dark robe, deep ROUNDED hood (not pointed) hiding the face in pure darkness, rope belt, empty open hands (the candle is a separate prop). Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, dark cyan turquoise robe, black, tiny amber candle flame. One single character, no base, no ground, no background, no text.
```

**Accessoire (à part)**

```text
Stylized dark-fantasy game prop: tall church candle with a small amber flame, simple shapes. Hand-painted stylized textures, single object, no base, no background, no text.
```

## Défense

### 6. U Mazzeru

Identifiant : `u-mazzeru` · illustration : oui · modèle 3D : `mazzeru.glb` (déjà en jeu)

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. Game illustration for Eredità, U MAZZERU. Match a SIMPLE GRAPHIC dark fantasy illustration sheet: a hooded faceless hunter with bow and arrow quiver, torso shown, facing slightly right, enormous flat crimson moon behind, tiny distant bats. Black silhouette and only 3-5 broad red tonal values, angular brush-shaped shadow planes and crisp graphic contours, restrained rough painted edges. The hood interior is solid black, the cloak has only a few broad simplified folds. Readable like a screen-printed fantasy illustration at thumbnail size. Almost-black burgundy backdrop, crimson rim accents, minimal dark forest silhouettes low in background. This should look like a stylized illustrated emblem, NOT a realistically rendered person: no skin texture, no fabric weave, no intricate armor, no complex castle, no photorealistic lighting, no 3D render, no fine decorative details. Landscape 3:2, one character large and centered, complete rectangular artwork without frame, without trapezoid crop, without text or UI. Preserve the sombre red/black hooded archer identity of the user's mythology sheet.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Hooded faceless hunter-archer, pure black hood interior, long dark cloak with a few broad folds, leather quiver of arrows on the back, empty open hands (the bow is a separate prop). Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, crimson red and near-black. One single character, no base, no ground, no background, no text.
```

**Accessoire (à part)**

```text
Stylized dark-fantasy game prop: simple wooden longbow with a leather grip, and one arrow. Hand-painted stylized textures, single object, no base, no background, no text.
```

### 7. L’Orcu

Identifiant : `l-orcu` · illustration : oui · modèle 3D : `orcu.glb` (déjà en jeu)

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: L'ORCU: huge muscular tusked ogre with bald head, heavy brow, slightly hunched, wearing plain dark leather shoulder straps; bronze ochre and black, a few rocky mountain silhouettes. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Huge muscular tusked ogre, bald head, heavy brow, slightly hunched, dark leather shoulder straps, simple cloth loincloth, very big hands. Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, bronze ochre skin, dark leather, black. One single character, no base, no ground, no background, no text.
```

### 8. A Mumma

Identifiant : `a-mumma` · illustration : oui · modèle 3D : à faire

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: A MUMMA: solemn veiled dark-haired woman angled right under a simple dark shawl, hands close to her chest, muted grey mauve full moon; charcoal, muted mauve grey and black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Solemn veiled woman, dark shawl covering her head and shoulders, long plain dress, face half hidden in shadow. Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, charcoal, muted mauve grey and black. One single character, no base, no ground, no background, no text.
```

### 9. La Roche au Moine

Identifiant : `roche-au-moine` · illustration : non (nouvelle) · modèle 3D : à faire

Identifiant de fichier proposé : roche-au-moine.

**Illustration**

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: LA ROCHE AU MOINE: ancient bald warrior petrified into Corsican granite and awakened, standing guard facing right, stern carved face, simple monk-like robe of stone with a few broad cracked folds, both hands resting on one single broad sword planted point-down, a few stone chips falling, distant coastal rock silhouettes; pinkish-grey granite, rust-orange lichen and black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Ancient bald warrior made of Corsican granite and brought back to life, massive stocky build, stern carved face, simple stone robe with broad cracked folds, rough stone surface with cracks and rust-orange lichen patches, empty open hands (the sword is a separate prop). Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, pinkish-grey granite, rust-orange lichen, dark cracks. One single character, no base, no ground, no background, no text.
```

**Accessoire (à part)**

```text
Stylized dark-fantasy game prop: one single broad straight sword carved in granite, simple shapes. Hand-painted stylized textures, single object, no base, no background, no text.
```

### 10. U Cristu Neru

Identifiant : `u-cristu-neru` · illustration : non (nouvelle) · modèle 3D : à faire

Objet sacré réel (Bastia) : représentation respectueuse, sans sang ni combat. Le halo, les quatre flammes et la lumière dorée se font en effets dans le jeu, pas dans le modèle. Identifiant proposé : u-cristu-neru.

**Illustration**

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: U CRISTU NERU: a black wooden crucifix with the serene carved figure of Christ, floating upright in a soft golden halo, four small luminous flames around the cross, no blood, reverent and peaceful mood, low sea horizon line; black wood, warm gold light and near-black navy. One large centered subject with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark.
```

**Modèle 3D**

```text
Stylized dark-fantasy game prop for a Corsican mythology strategy game. Devotional black wooden crucifix with the serene carved figure of Christ, slightly weathered dark wood, simple elegant proportions, subtle gold highlights on the edges, no blood. Single object, upright, front-facing, clean simple shapes, hand-painted stylized textures, black wood and soft gold. No base, no ground, no background, no text.
```

## Enchantement

### 11. A Stregha

Identifiant : `a-stregha` · illustration : oui · modèle 3D : à faire

La petite flamme verte de l’illustration se fait en effet dans le jeu.

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. Create ONE individual game illustration for Eredità. Reference image is STYLE ONLY: match its simple graphic dark fantasy, large shadow silhouettes, angular broad brush-shaped tonal planes, restrained painted edges, extremely limited tonal palette. Replace the archer with A STREGA: black-haired witch in side profile looking right, windblown hair, one raised hand holding a small green flame; jade emerald and near-black, simple mist curls. A large readable torso portrait, elegant silhouette, simplified features, only a few broad clothing folds. Sparse near-black background, small silhouette hints only. Keep the reference's graphic simplification, no realistic skin, hair strands or fabric texture, no complex scenery, no intricate detailing, no 3D render. Landscape 3:2 full rectangular scene, character centered with room for head and hand, no frame, no text, no UI, no watermark. Original sheet identity and colors, stronger silhouettes rather than detailed realism.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Black-haired witch, long windblown hair, slender, long dark dress with a few broad folds, sharp elegant profile. Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, jade emerald and near-black. One single character, no base, no ground, no background, no text.
```

### 12. U Diavule

Identifiant : `u-diavulu` · illustration : oui · modèle 3D : `diavule.glb` (déjà en jeu)

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: U DIAVULE: imposing demon facing right with great curved ram horns, muscular torso and folded bat wings, red full moon, minimal castle silhouette; blood red and black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Imposing demon with great curved ram horns, muscular torso, large folded bat wings, clawed hands, hoofed legs. Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, blood red and black. One single character, no base, no ground, no background, no text.
```

### 13. A Stregha Bianca

Identifiant : `a-stregha-bianca` · illustration : oui · modèle 3D : à faire

L’étoile de l’illustration se fait en effet dans le jeu.

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: A STREGA BIANCA: serene long white-haired woman in flowing plain white gown, body and face angled right, small bright star beside her; pearl white, muted silver and near-black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Serene woman with very long white hair, flowing plain white gown, calm gentle face. Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, pearl white, muted silver and near-black accents. One single character, no base, no ground, no background, no text.
```

### 14. Œil de Sainte-Lucie

Identifiant : `oeil-sainte-lucie` · illustration : oui · modèle 3D : à faire

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: ŒIL DE SAINTE-LUCIE: one cream-gold round spiral seashell operculum, simple strong spiral, floating over almost-black navy background, a restrained gold radial glow and one tiny star above. No character. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game prop for a Corsican mythology strategy game. Œil de Sainte-Lucie: one round seashell operculum, a slightly domed disc with a strong embossed spiral on the front and a smooth flat back. Single object, upright, front-facing, clean simple shapes, hand-painted stylized textures, cream ivory with a soft gold and pale orange spiral, polished. No base, no ground, no background, no text.
```

### 15. Signadori

Identifiant : `signadori` · illustration : non (nouvelle) · modèle 3D : à faire

Choix provisoire : une femme âgée (signadora). Facile à changer pour un homme (signadore).

**Illustration**

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: SIGNADORI: elderly Corsican folk healer woman in profile facing right, black headscarf and shawl, wise gentle face, holding a shallow white plate of water where three drops of olive oil float like a small eye, her other hand raised in a blessing gesture, a sprig of olive leaves, faint protective light rising from the plate; olive green, warm amber of olive oil, ivory and near-black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Elderly Corsican folk healer woman, black headscarf and long black shawl over a plain dark dress, kind wise face, small sprig of olive leaves tucked in her belt, empty open hands (the plate is a separate prop). Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, black, ivory skin tones, olive green accents. One single character, no base, no ground, no background, no text.
```

**Accessoire (à part)**

```text
Stylized dark-fantasy game prop: shallow white ceramic plate with water and three golden drops of olive oil. Hand-painted stylized textures, single object, no base, no background, no text.
```

## Ressources et utilitaire

### 16. U Stregu

Identifiant : `u-stregu` · illustration : oui · modèle 3D : à faire

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. Create ONE individual game illustration for Eredità. Reference image is STYLE ONLY: match its simple graphic dark fantasy, large shadow silhouettes, angular broad brush-shaped tonal planes, restrained painted edges, extremely limited tonal palette. Replace the archer with U STREGU: elderly wizard, pointed broad hat and long beard, holding a staff with bright blue crystal and a few loose magic swirls; azure blue and near-black. A large readable torso portrait, elegant silhouette, simplified features, only a few broad clothing folds. Sparse near-black background, small silhouette hints only. Keep the reference's graphic simplification, no realistic skin, hair strands or fabric texture, no complex scenery, no intricate detailing, no 3D render. Landscape 3:2 full rectangular scene, character centered with room for head and hand, no frame, no text, no UI, no watermark. Original sheet identity and colors, stronger silhouettes rather than detailed realism.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Elderly wizard, broad pointed hat, long grey beard, long simple robe, empty open hands (the staff is a separate prop). Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, azure blue and near-black. One single character, no base, no ground, no background, no text.
```

**Accessoire (à part)**

```text
Stylized dark-fantasy game prop: wooden staff topped with a bright blue crystal. Hand-painted stylized textures, single object, no base, no background, no text.
```

### 17. A Fata

Identifiant : `a-fata` · illustration : oui · modèle 3D : à faire

Le petit papillon lumineux de l’illustration se fait en effet dans le jeu.

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. Create ONE individual game illustration for Eredità. Reference image is STYLE ONLY: match its simple graphic dark fantasy, large shadow silhouettes, angular broad brush-shaped tonal planes, restrained painted edges, extremely limited tonal palette. Replace the archer with A FATA: graceful fairy woman in profile facing right, sweeping long hair, large golden butterfly wings and one little glowing butterfly in front of her hand; honey gold and deep brown. A large readable torso portrait, elegant silhouette, simplified features, only a few broad clothing folds. Sparse near-black background, small silhouette hints only. Keep the reference's graphic simplification, no realistic skin, hair strands or fabric texture, no complex scenery, no intricate detailing, no 3D render. Landscape 3:2 full rectangular scene, character centered with room for head and hand, no frame, no text, no UI, no watermark. Original sheet identity and colors, stronger silhouettes rather than detailed realism.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Graceful fairy woman, long sweeping hair, simple flowing dress, large thin golden butterfly wings on her back, clearly separated from the body. Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, honey gold and deep brown. One single character, no base, no ground, no background, no text.
```

### 18. U Magu

Identifiant : `u-magu` · illustration : oui · modèle 3D : à faire

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: U MAGU: mysterious hooded mage with hidden black face and long staff holding a luminous violet orb, a few thin magic arcs around the orb; purple and black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Mysterious hooded mage, face hidden in black shadow, long robe, empty open hands (the staff is a separate prop). Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, purple and black. One single character, no base, no ground, no background, no text.
```

**Accessoire (à part)**

```text
Stylized dark-fantasy game prop: long wooden staff with a violet orb at the top. Hand-painted stylized textures, single object, no base, no background, no text.
```

### 19. U Fullettu

Identifiant : `u-fullettu` · illustration : oui · modèle 3D : `fullettu.glb` (déjà en jeu)

Un seul lutin, répété cinq fois en jeu.

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: U FULLETTU: exactly five small mischievous black goblins with oversized pointed ears and little gold eyes, clustered together, one holds a small lantern, blue moon behind; deep blue and black with tiny gold accents. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Small mischievous goblin, oversized pointed ears, small gold eyes, black skin, messy pale hair, torn short cape, rope belt, baggy trousers, wrapped shins, empty open hands (the lantern is a separate prop). Full body, standing in a relaxed A-pose facing the camera, arms held slightly away from the body, legs slightly apart. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, deep blue and black with tiny gold accents. One single character, no base, no ground, no background, no text.
```

**Accessoire (à part)**

```text
Stylized dark-fantasy game prop: small old iron lantern with a warm light. Hand-painted stylized textures, single object, no base, no background, no text.
```

### 20. Anima in pena

Identifiant : `anima-in-pena` · illustration : oui · modèle 3D : à faire

**Illustration** — prompt d’origine, déjà générée

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: ANIMA IN PENA: slender sorrowful green ghost floating above a few graveyard silhouettes, head tilted up, long hair and spectral cloth trailing into mist; ghostly emerald and black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark. Keep the original mythology-sheet character identity and palette, make it painted and graphic instead of realistic.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Slender sorrowful ghost, head tilted slightly up, long hair and spectral cloth trailing into mist, translucent look. Full body, floating upright facing the camera, arms held slightly away from the body, lower body fading into a soft wisp instead of feet. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, ghostly emerald and black. One single character, no base, no ground, no background, no text.
```

## Événement mythologique

### 21. U Serponchju

Identifiant : `u-serponchju` · illustration : non (nouveau) · modèle 3D : à faire

Pas une légende : n’entre pas dans les 20. La lueur dorée et les particules de disparition se font en effets dans le jeu.

**Illustration**

```text
Use case: stylized-concept. ONE individual game illustration for Eredità. Reference image is STYLE ONLY, not subject: simple graphic dark fantasy, large shadow silhouettes, broad angular brush-shaped tonal planes, restrained painted edges, extremely limited color values. New subject: U SERPONCHJU: small quick weasel-like creature with a slender body, bushy tail and bright eyes, balancing a shining golden plate flat on top of its head, caught mid-dash facing right, a few golden sparkles trailing behind, low maquis bush silhouettes; natural warm brown fur, bright gold, near-black. Large readable torso portrait or group with a clear silhouette. Minimal background shapes only. Simplified face and clothing, a few broad folds, no realistically rendered skin, no intricate clothing or fur, no highly detailed scenery, no 3D render. Keep the graphic contrast and thumbnail readability of the reference. Landscape 3:2 full rectangular artwork, centered subject with room for head and hands, no frame, no slanted crop, no text, no UI, no watermark.
```

**Modèle 3D**

```text
Stylized dark-fantasy game character for a Corsican mythology strategy game. Small weasel-like creature, slender low body, short legs, bushy tail, alert face with bright eyes, natural warm brown fur with a lighter belly, a round golden plate resting flat on top of its head. Full body, standing on all four legs in a neutral stance, head forward, tail relaxed, side profile clearly readable. Strong silhouette readable from far away, simplified chunky shapes, hand-painted stylized textures, warm brown, cream and bright gold. One single character, no base, no ground, no background, no text.
```
