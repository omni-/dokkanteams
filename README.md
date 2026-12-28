# Dokkandle Team Builder

Team building tools for Dragon Ball Z Dokkan Battle, served at **builder.dokkandle.net**. It replaces the
tools from dokkantools.com, which is no longer updated.

- **Unit browser**: search, filter by category (any or all of several), rarity, class, type and F2P or premium,
  and sort by leader boost, compatibility, release date, cost, HP, ATK or DEF. As in the game, the release sort
  counts a card's EZA and Super EZA dates, and transformed forms are listed right after their base card.
  **Compatibility** adds up how much the team's leader and friend boost each unit (on the Battlefield, the selected
  team's leader and friend).
- **Unit details**: stats, base or EZA skills, transformations, linking partners, the units it boosts as
  leader, and every leader that boosts it, grouped by boost. Hover a link to see what it does at level 10. On wide
  screens the details open over the unit list.
- **Team tools**: a shared-links graph with what each link does, rotation pairs with the stats their shared links
  add up to, leaders that boost every member, and what each member would do as leader. The first member is the
  leader; click one of the **Possible teams** to make its leader yours. The friend is a copy of the leader unless
  **Enable asymmetric lead** is on, which adds a friend slot: drag a unit onto it, or click it and then tap a unit.
  The friend joins the rotations as a seventh unit and, as in the game, can be a copy of any member. New members
  take the first open rotation spot and nobody moves unless you drag them; **Best rotations** pairs up the most
  shared links. Drag units into the team, between members to reorder, or out to remove them.
- **Battlefield**: plan 16 Ultimate Clash teams where each card is used once, with leader and friend boosts marked
  on every card. **Boosts** marks them on the unit list too, for the selected team. As in Ultimate Clash, a team can
  hold several cards of the same character. Tapping a unit adds it to the selected team; turn off **Quick add** to
  open its details instead. Drag units onto any slot, between slots and teams to move or swap them, or off the board
  to remove them.

Cards use the game's own frames, type and rarity icons and LR lightning, taken from DokkanDaily. Passives use the
game's icons for effects that activate once or last for the rest of battle, taken from DokkanStats. The LEADER
and FRIEND stickers are the game's, taken from Dokkan Info.

Everything runs in the browser. There is no backend; favorites, the team and the Battlefield plan are kept in
`localStorage`.

## Development

Needs Node 22.18 or newer (the data script runs TypeScript directly).

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # Vitest, covers src/core and the unit sync
npm run build      # type check + production build into dist/
```

## Updating the character data

DokkanDaily compares the incoming character file with [the live list](https://dokkandle.net/data/DokkanCharacterData.json)
before deploying. When the list changes and the Azure deployment succeeds, DokkanDaily starts
[Sync Dokkandle units](https://github.com/omni-/dokkanteams/actions/workflows/sync-units.yml).
The builder reads the list and new portraits from the exact DokkanDaily commit deployed to Azure.
It compares the converted cards and links, including edits to existing cards. A new timestamp alone
doesn't trigger a build. New cards get their premium or F2P labels from Dokkan Info. The workflow
refreshes link effects if it finds a new link.

After tests and a production build pass, the workflow pushes the changed data to `main` for Cloudflare Pages
to publish. A failed sync leaves the previous version online. To retry from the live site, select
**Run workflow** and leave the commit blank. This also rechecks cards without banners.

The DokkanDaily repository secret `DOKKANTEAMS_DISPATCH_TOKEN` needs **Actions – Read and write**
on `omni-/dokkanteams` only. The builder uses its own workflow token to publish.

### Local scraper imports

Data comes from [DokkanWebScraper](../DokkanWebScraper), which reads DokkanStats, premium or F2P comes
from Dokkan Info, and link effects come from DokkanStats' link list.

```bash
# in ../DokkanWebScraper
npm run run:dokkanstats

# here: look up premium/F2P for cards that aren't in data/obtainment.json yet (needs curl)
npm run obtainment

# here: refresh what each link does, in data/links.json
npm run links

# here: reads the newest yyyyMMddDokkanCharacterData.json, or pass a path
npm run data
npm run data -- ../DokkanWebScraper/data/20261109DokkanCharacterData.json
```

`npm run data` writes `public/data/units.json` and copies any new thumbnails into `public/images/thumbs/`.
For a local import, publish the same list on Dokkandle first. Otherwise the next sync will restore the
main site's list.

`npm run obtainment` saves what Dokkan Info says about each card in `data/obtainment.json`, which is also
committed, so later runs only look up new cards (about a second each). Cards on a summon banner are premium.
Dokkan Info lists no banner for some cards; alt-art cards take their original's value, and the rest count as
F2P. Those cards are checked again on every run, and `--all` refreshes everything.

`npm run links` saves every link's level 10 effect and stats in `data/links.json`, which is committed too. Run it
when a new link appears; `npm run data` warns about links it has no effects for. Link stat totals count effects
with conditions (such as "when performing a Super Attack") as if they were active.

DokkanStats rate-limits busy scrapes, and a card that still fails after its retries is skipped with only a
warning. If the scrape log has any `Skipping DokkanStats` lines, run it again more gently:
`DOKKANSTATS_CONCURRENCY=2 DOKKANSTATS_MAX_RETRIES=10 npm run run:dokkanstats`.

## Leader skills

`src/core/leader.ts` turns leader skill text into targets and boosts. It reads Category, Type, Class and
all-Type leaders, the "plus an additional…" bonus, `; or` clauses and `(… characters excluded)` notes. Anything
with a condition (HP thresholds, team requirements, per-Ki-Sphere boosts, enemy debuffs) is skipped rather than
guessed at, so those leaders show no boost. A unit's boost is the largest of its HP, ATK and DEF boosts after
applying any additional bonuses it qualifies for. The EZA leader skill is used when a unit has one.

## Layout

- `src/core/` holds the data model and all team logic as plain TypeScript with no Vue imports, tested with Vitest.
- `src/ui/` is the Vue app. `store.ts` holds state and saving; components only render it.
- `scripts/build-data.ts` turns scraper output into `public/data/units.json`; `scripts/update-obtainment.ts`
  keeps `data/obtainment.json` up to date.

## Deploying (Cloudflare Pages)

Cloudflare Pages builds and publishes every push to `main` through its GitHub integration. Project settings:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `npm test && npm run build` |
| Build output directory | `dist` |
| Node version | read from `.node-version` |

The custom domain is a subdomain whose DNS stays at GoDaddy:

1. In the Pages project, open **Custom domains** and add `builder.dokkandle.net` first. Creating the DNS record
   before this step leaves the domain failing to resolve.
2. At GoDaddy, add a CNAME record: `builder` → `<project>.pages.dev`.

Use a Pages project rather than a Worker: Workers custom domains need the whole domain on Cloudflare DNS.
