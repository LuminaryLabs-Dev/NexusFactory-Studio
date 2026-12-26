# Studio 0.4.0 · Discover and remix

[Open Studio](https://luminarylabs-dev.github.io/NexusFactory-Studio/) or [start with a dining chair](https://luminarylabs-dev.github.io/NexusFactory-Studio/?kit=everyday-dining-chair). The editor, registry, SDK and plugin use [the same Kits revision](https://github.com/LuminaryLabs-Dev/NexusFactory-Kits/tree/a3cdd1da578febef1c1fb2e03017e98588f2981e/docs/remix.md).

## Browse a family

Choose a family on the left in Discover or tap **Browse families** on a phone. Filter the list by a family or kit name. Selecting a family clears earlier filters and shows every factory in that family. Use the main search to narrow it down. The progress bar tracks discoveries across the whole family. A family link such as [Furniture](https://luminarylabs-dev.github.io/NexusFactory-Studio/?family=Furniture) opens that lineup directly.

Open a factory to see its parts beside the preview. On smaller screens swipe the parts row or expand **Lineup**. Select a registered part to open its own factory, then use **Back to** to return with your inputs. Numbered steps show how a shape was built. In a remix they jump to the editable step. **Your versions** groups saved variations and local copies. The family name returns to the full grid.

Named options such as coral species, XR fixtures and Atlas designs change the selected factory's inputs. They share the parent factory's identity and discovery progress. On small screens **Tools** also holds **How it's made**, Batch and relevant specialist links.

## First remix

1. **Discover** — Search for “wooden dining chair”. Models shows the 1,069 visual entries. Factories includes all 1,177 and a Remix button on the cards. Filter by family, maturity, editing method and output. Surprise me favors unseen results. Selecting the card opens the standard editor, the original tools and similar creations.
2. **Create** — Choose **How it's made** to inspect actual steps, registered dependencies and consumers. **Duplicate factory** carries current inputs into an independent document. Give the copy a name. Choose Pedestal and change the finish. Compare the original and the edited version. The comparison includes input and step changes, generation time and output size or triangle count. Times are per run and may include a cold import.
3. In **Remix**, add, reorder, replace or remove components. Expand a shared component and choose **Make private copy** to isolate its matching uses. Customize the fitted token or change the component. **Advanced** allows direct editing of the name, defaults and structural forms in the document. Apply rebuilds the wiring and locks. Binding and source changes are rejected.
4. **Validate** checks the current copy twice and tests its export. **Save version** creates a restore point. A subsequent edit uses a new patch number. **Export** downloads either the editable .nexus file or the generated creation. Review files remain drafts. Prepare a file, inspect the contents and attach it in the issue editor if you want public review. The link opens a draft and cannot submit it for you.
5. **Collection** keeps favorites, saved models, imports and exports alongside My factories. Reopen drafts, restore old snapshots as new work, duplicate a copy and download backups. Import accepts a single remix, a review document, a backup or an original recipe. Different histories with the same ID branch into separate copies.

## Editing limits and rewards

The original 1,020 shape factories expose structural editing. The 49 native providers keep their registered controls or seed and their original outputs. The 108 workflows accept JSON inputs. Their implementations stay locked. Triceratops needs Node. Download the copy under Advanced to use the Kits CLI. All eight [specialist links](forge-ui.md) remain available.

New discoveries still earn 10 XP, validated model variations 25, challenges 100, family mastery 250 and collection mastery 500. Validate a changed factory to earn 50 for the first remix and 150 per distinct change. Renaming and copying a revision earn nothing. An adopted improvement earns 500 only when Kits carries a matching reviewed attribution and the corresponding saved version is present. Progress never gates editing.

## Storage and rollback

Drafts and snapshots live in this browser on this origin under `nexusfactory.remixes.v1.*`. Only the latest 40 preview images are cached. Back up factories before clearing site data, switching devices or moving between origins. If storage is blocked or full, a warning appears and the session remains downloadable. Personal backups include factory documents and version history. Download model recipes separately. Undo covers up to 40 edits since the last checkpoint. A page reload recovers the latest compiled document.

The original forge ledger, saved model structure and favorite keys are unchanged. The 0.3 client can discard unfamiliar awards when writing the ledger, so an additional `nexusfactory.forge.remix-awards.v1` key retains them. Restore Studio `f908e7aba5923c99c2eac4c6d1be8a8565d0850f` alongside Kits `ba7aa0464b0ba16e7f4049b697b6cfd329ca72dd` to roll back. Keep the new keys for a later upgrade. A browser rehearsal preserved a saved chair, favorite and the new private copy and rewards across 0.3 → 0.4 → 0.3 → 0.4.

## Reproduce the checks

Run `npm ci --ignore-scripts`, `npm run validate` and `npm run serve`. With the Python Playwright package and Chromium installed, use another shell in the checkout. Set CHROMIUM to the executable path when needed.

```sh
python3 tests/release-browser.py http://127.0.0.1:4173/
python3 tests/lineup-browser.py http://127.0.0.1:4173/
python3 tests/remix-browser.py http://127.0.0.1:4173/
python3 tests/review-replay.py http://127.0.0.1:4173/
npm run validate:live-registry -- --registry http://127.0.0.1:4173/library/registry.json
```

The [Kits audit](https://github.com/LuminaryLabs-Dev/NexusFactory-Kits/blob/a3cdd1da578febef1c1fb2e03017e98588f2981e/evidence/0.4.0/README.md) covers the companion release. Studio browser checks cover desktop and 390 px mobile, all eight specialist routes, comparison, GLB identity, exports, review preparation, import, persistence and branch isolation. The headless tests use desktop XR probes. No physical headset certification or new Blender render is implied. Regenerate the additional 39 catalog images from the same checkout with `python3 scripts/render-native-previews.py` against the running server. Keep each thumbnail sheet with its matching index.
