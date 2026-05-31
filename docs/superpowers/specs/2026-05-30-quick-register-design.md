# Spec — Indexation rapide de fichiers existants (Quick Register)

**Date :** 2026-05-30  
**Statut :** Approuvé  
**PRD IDs :** L1 (organisation bibliothèque — phase Confiance)

---

## 1. Contexte & problème

L'utilisateur possède des PDFs déjà présents sur son disque (OneDrive syncé, dossiers locaux) qu'il veut voir apparaître dans la bibliothèque **sans déclencher le pipeline complet** (Docling/OCR, 25–80 s). Il souhaite :

- Les parcourir en mode PDF immédiatement
- Les retrouver dans la bibliothèque avec thumbnail
- Pouvoir l'ouvrir et le consulter immédiatement en mode PDF classique, sans aucun traitement préalable
- Pouvoir déclencher le traitement complet plus tard, depuis la carte bibliothèque

---

## 2. Décisions clés

| Question | Décision | Raison |
|----------|----------|--------|
| Copier le fichier ou référencer ? | **Référencer par chemin** (`source_path` dans result.json) | Évite la duplication pour les gros PDFs OneDrive |
| Scan dossier : récursif ou plat ? | **Plat** (niveau racine uniquement) | Évite d'indexer accidentellement tout un arbre OneDrive |
| Picker fichier | pywebview `create_file_dialog` + fallback champ texte | Intégration native app, gracieux en mode navigateur pur |
| Déclenchement traitement depuis bibliothèque | `POST /doc/{id}/process` — lit depuis `source_path`, pas de re-upload | Pas de transit navigateur pour de gros fichiers |

---

## 3. Backend

### 3.1 Nouveau endpoint `POST /register`

```
POST /register
Content-Type: application/json
Body: { "path": "<chemin absolu — fichier .pdf ou dossier>" }

Response 200:
{
  "registered": ["doc_id1", "doc_id2"],
  "skipped":    [{ "path": "...", "reason": "already_registered" }],
  "errors":     [{ "path": "...", "reason": "not_found" }]
}
```

**Logique :**
- Si `path` est un fichier `.pdf` → appel `_register_pdf(path)`
- Si `path` est un dossier → `glob("*.pdf")` (non récursif) → `_register_pdf()` pour chacun
- Si le `doc_id` existe déjà dans `BIBLIOTHEQUE/` → ajout à `skipped` (idempotent)
- Si le chemin n'existe pas / pas lisible → ajout à `errors`

### 3.2 Helper `_register_pdf(source_path: Path, doc_id: str, ddir: Path)`

1. `ddir.mkdir(parents=True, exist_ok=True)`
2. Ouvre le PDF avec pypdfium2 (sous `_PDFIUM_LOCK`)
3. Lit : `n_pages`, `pdf_title` (métadonnées PDF), dimensions page 1
4. Génère `thumbnail.png` (scale=0.35, même logique que l'endpoint `/thumbnail` existant)
5. Écrit `BIBLIOTHEQUE/{doc_id}/result.json` :

```json
{
  "doc_id": "rapport-ec2",
  "filename": "rapport-EC2.pdf",
  "source_path": "C:\\Users\\...\\OneDrive\\rapport-EC2.pdf",
  "extraction_mode": "registered",
  "pipeline_version": "registered",
  "needs_reprocess": true,
  "n_pages": 42,
  "pdf_title": "Rapport EC2 — Dalle sur sol",
  "outline": [],
  "figures": [],
  "tables": [],
  "pages": [
    { "number": 1, "width": 595.0, "height": 842.0 },
    ...
  ]
}
```

### 3.3 Nouveau endpoint `GET /register/preview`

```
GET /register/preview?path=C%3A%5C...%5COneDrive%5Cdocs
Response: { "pdf_count": 7, "pdfs": ["EC2.pdf", "EC3.pdf", ...] }
```

Permet au frontend d'afficher "3 PDFs" avant de confirmer l'indexation d'un dossier. Lecture seule, aucune écriture.

### 3.4 Nouveau endpoint `POST /doc/{doc_id}/process`

Déclenche le pipeline complet depuis la bibliothèque sans re-upload :

```python
@app.post("/doc/{doc_id}/process")
def reprocess_doc(doc_id: str, background_tasks: BackgroundTasks, fast_mode: bool = False):
    ddir = _doc_dir(doc_id)
    source = _resolve_source(doc_id)          # source.pdf OU source_path
    if source is None or not source.exists():
        raise HTTPException(404, "Source introuvable")
    # Supprime result.json + error.json (garde thumbnail.png pour éviter le flash)
    # Copie le fichier en source.pdf dans ddir si source != ddir/source.pdf
    # Lance run_pipeline_bg(doc_id, source, ddir, is_pdf=True, original_filename)
    ...
```

### 3.5 Fonction `_resolve_source(doc_id) → Path | None`

```python
def _resolve_source(doc_id: str) -> Path | None:
    ddir = _doc_dir(doc_id)
    # 1. source.pdf présent dans le dossier BIBLIOTHEQUE
    for pat in ("source.pdf", "source.*"):
        candidates = sorted(ddir.glob(pat))
        if candidates:
            return candidates[0]
    # 2. Fallback : source_path dans result.json
    rp = ddir / "result.json"
    if rp.exists():
        try:
            result = json.loads(rp.read_text(encoding="utf-8"))
            sp = result.get("source_path", "")
            if sp:
                return Path(sp)
        except Exception:
            pass
    return None
```

**Endpoints mis à jour pour utiliser `_resolve_source` :**
- `GET /doc/{id}/pdf`
- `GET /doc/{id}/thumbnail`
- `GET /doc/{id}/searchable-pdf`

---

## 4. Frontend

### 4.1 API bridge pywebview (`launcher.py`)

```python
class Api:
    def pick_files(self) -> list[str]:
        """Ouvre un picker multi-sélection PDF natif Windows/macOS/Linux."""
        import webview
        r = webview.windows[0].create_file_dialog(
            webview.OPEN_DIALOG,
            allow_multiple=True,
            file_types=('PDF Files (*.pdf)',)
        )
        return list(r) if r else []

    def pick_folder(self) -> str | None:
        """Ouvre un picker dossier natif."""
        import webview
        r = webview.windows[0].create_file_dialog(webview.FOLDER_DIALOG)
        return r[0] if r else None
```

Enregistré : `webview.start(boot, js_api=Api())` (remplace l'appel sans `js_api`).

**Fallback navigateur pur** (pas pywebview) : `window.pywebview` absent → les boutons "Parcourir" sont cachés, seul le champ texte manuel est visible.

### 4.2 Panneau "Indexer" dans `Library.tsx`

Bouton **"Indexer des fichiers"** dans la toolbar existante. Au clic : panneau inline collapsible en haut de la grille bibliothèque.

**Comportement du panneau :**
1. Ligne fichier : `[champ texte]` + `[Parcourir…]` → `pick_files()`
2. Ligne dossier : `[champ texte]` + `[Parcourir dossier…]` → `pick_folder()`
3. Liste des chemins ajoutés, avec prévisualisation pour les dossiers (`GET /register/preview`)
4. Bouton **"Indexer tout"** → `POST /register` pour chaque chemin
5. Feedback en ligne : spinner → "✓ 4 indexés / 1 ignoré (déjà présent)"

### 4.3 Badge et actions sur les cartes bibliothèque

Condition : `doc.extraction_mode === "registered"`

**Ajouts visuels sur la carte :**
- Badge `⚡ Non traité` (couleur orange secondaire du thème CSTB)
- Bouton **"Traiter"** → `POST /doc/{id}/process` → doc passe en état `processing` (polling existant)
- Bouton **"Ouvrir PDF"** → ouvre le viewer en mode PDF uniquement (Reader désactivé pour les docs registered)

**État normal (traité) :** aucun changement visuel, comportement actuel.

---

## 5. Types TypeScript

Ajout dans `types.ts` :

```ts
// Déjà présent, aucun changement nécessaire —
// extraction_mode: ExtractionMode | "unknown" | "registered"
// needs_reprocess: boolean
```

Ajout dans `api.ts` :

```ts
export async function registerPaths(paths: string[]): Promise<RegisterResult>
export async function previewFolder(path: string): Promise<{ pdf_count: number; pdfs: string[] }>
export async function reprocessDoc(docId: string, fastMode?: boolean): Promise<ProcessingStatus>
```

---

## 6. Flux de bout en bout

```
Utilisateur
  └─ clique "Indexer des fichiers"
       └─ ouvre le panneau inline
            ├─ clique "Parcourir…" → pywebview.api.pick_files() → ["C:\OneDrive\EC2.pdf"]
            ├─ colle "C:\OneDrive\Normes\" dans champ dossier
            │    └─ GET /register/preview?path=... → "7 PDFs"
            └─ clique "Indexer tout (8 fichiers)"
                 └─ POST /register × 2 (un par chemin)
                      └─ _register_pdf() × 8
                           ├─ génère thumbnail.png
                           └─ écrit result.json (extraction_mode: "registered")
                      └─ onRefresh() → GET /library → 8 nouvelles cartes avec badge ⚡

Utilisateur clique "Traiter" sur une carte
  └─ POST /doc/{id}/process
       └─ _resolve_source() → lit depuis source_path
       └─ run_pipeline_bg() → Docling/OCR
       └─ polling status → carte passe à l'état normal traité
```

---

## 7. Cas limites

| Cas | Comportement |
|-----|-------------|
| `source_path` introuvable au moment de "Traiter" | HTTP 404 avec message "Fichier source introuvable — le chemin a peut-être changé" |
| Fichier OneDrive non synchronisé (cloud-only) | pypdfium2 lève une exception → erreur dans `errors[]`, pas de crash |
| doc_id conflit (deux fichiers même nom, dossiers différents) | `_sanitize_doc_id` génère le même slug → le second est ajouté à `skipped` avec `reason: "already_registered"` |
| Scan dossier, PDF protégé par mot de passe | pypdfium2 lève `PdfiumError` → erreur isolée, les autres PDFs du dossier sont indexés |
| Utilisateur en mode navigateur pur (pas pywebview) | boutons "Parcourir" absents, champs texte seuls visibles, tout fonctionne |

---

## 8. Hors scope (cette itération)

- Scan récursif de dossiers
- Watch automatique d'un dossier (Approche 3 rejetée)
- Duplication / copie du fichier source dans BIBLIOTHEQUE
- Support formats non-PDF via ce chemin (`.docx`, etc.)
- Résolution des conflits de slug (renommage automatique)
