# Theater pixel-art assets

The Phase 3 world uses original code-authored pixel art created for this repository. No external sprite packs, fonts, reference screenshots or image files are embedded in the world art. The surrounding application retains its existing font configuration.

| Source | Artwork | Creation and reuse |
| --- | --- | --- |
| `src/lib/theater/villageArt.ts` | Ground, paths, trees, orchard fruit, flowers, ponds, walls, windows, beds, kitchen counters, bookshelves, desks, computers, chairs, sofa and tables | Original integer-pixel drawing commands and tree masks, with five regional palettes. Cached once as the static world layer. |
| `src/lib/theater/world.ts` | Region placement, gardens, furniture and HQ workstation arrangement | Authored tile coordinates, using the common 16 px tile scale and shared collision symbols. |
| `src/lib/theater/characterAtlas.ts` | Four resident appearances and nine distinct HQ agents | Original 24 × 24 px frames. Each actor receives a 384 × 192 px transparent atlas with four directions, four frames per clip and eight clips. Cached for the mounted theater session. |

These assets are repository-owned source contributions intended for distribution with the project under the MIT terms described by the repository README. They introduce no third-party attribution or license requirements.

The atlas includes idle, walking, sitting, working, resting, sleeping, talking and eating frames. Phase 4's interaction scheduler uses all eight clips. Residents use bounded visual routines for furniture and outdoor movement, with recorded promotion, layoff and health events selecting appropriate destinations. HQ agents meet for recorded task handoffs, then return to their workstations. Buffered playback uses playback time to reconstruct frames. At the computed edge, an independent animation clock maintains ambient sprite frames without creating future movement or events. Reduced motion selects frame zero.

Garden, Orchard, Waterside, Woodland and HQ use separate roof, floor, wall, rug, grass and flower palettes. Appearance, decoration and ambient routines remain visual and carry no financial or relationship consequences. The inspector identifies ambient activity and recorded event sources. Later phases will add event-supported environmental changes.

Phase 8 extends the original tile art to a service street in each neighborhood: café, finance office, clinic and recreation room. `villageArt.ts` adds an examination couch and board-game table using integer-pixel drawing commands. `world.ts` supplies the expanded 66 × 62 map, facility interiors, doors, interaction anchors and plaza ponds. `WorldMinimap.tsx` draws an original schematic of those same region and building bounds with a live camera rectangle. These additions use the same repository-owned MIT terms and introduce no external art dependencies.

Phase 9 adds original small wall markers and source-labeled banners for recorded career, health and burnout developments. They are drawn in `VillageStage.tsx` over the static map, based on `worldEvolution.ts`, and disappear or change when the playback cursor moves to different evidence. They carry the same ownership and MIT terms as the existing source art and do not introduce new collision geometry.
