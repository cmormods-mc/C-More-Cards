# Quickdraw

Point your phone at a trading card and see what it's worth in about a second.
Supports **Pokémon**, **Magic: The Gathering** and **Riftbound**.

Built with Expo (SDK 58), React Native and Expo Router. Screens follow the
"Card scanner app screens" design canvas.

## Run it

```sh
npm install
npx expo start        # scan the QR code with Expo Go, or press i / a
```

Everything the app uses (camera, image manipulator, haptics, file system,
SVG, async storage) ships in Expo Go, so no custom build is needed yet. The
glasses module will need a development build later (`npx expo run:ios` /
`npx expo run:android`).

Checks:

```sh
npm run typecheck     # TypeScript
npm test              # tiers, hashing, matching, tcgcsv parsing, frame mapping
```

## How a scan works

1. The scan screen shows a card-shaped guide frame over the camera.
2. Tapping the frame takes a photo, crops it to the frame
   (`src/recognition/frame.ts`) and shrinks it to a 68×64 grayscale grid.
3. A 256-bit difference hash ("dHash") of that grid is compared against every
   card's hash in the downloaded index (`src/recognition/search.ts`),
   trying many small shifts, sizes and tilts so the card needn't be lined up exactly.
4. The closest card opens the reveal screen. Its price sets the tier:

   | Tier | Market price | Reveal |
   | --- | --- | --- |
   | Bulk | under $1 | quiet, auto-continue hint |
   | Nice pull | $1–$20 | soft blue glow |
   | Hit | $20–$100 | pink holo shine, medium haptic |
   | Big hit | $100+ | gold, confetti, success haptic |

All matching happens on the phone, so a scan costs nothing to serve.

## Card data: the nightly index

Prices and images come from [tcgcsv.com](https://tcgcsv.com), a daily mirror of
TCGplayer's catalog. Its rules say not to call it from user-facing apps, so:

- `scripts/build-index.ts` pulls each game once a day, keeps single cards
  (anything with a collector number), joins market prices, hashes each card
  image and writes `dist/index/<game>.json`.
- `.github/workflows/nightly-index.yml` runs it at 21:07 UTC (tcgcsv refreshes
  around 20:00) and publishes the files with GitHub Pages.
- The app downloads `<indexBaseUrl>/<game>.json` at most once a day
  (`src/data/catalog.ts`) and keeps a copy for offline use.

Image hashes are cached between runs, so only new cards are downloaded. The
**first** run has to hash every card image (Magic alone has tens of
thousands) and can take a few hours; it saves progress even if it times out,
and the next run continues where it stopped.

When TCGplayer refuses a card's 200px image, the job tries its larger sizes,
then the publisher's art (`src/data/images.ts`). A picture that was refused is
not asked for again for a week (`.cache/image-misses.json`). A card that still
has no picture borrows the fingerprint of another printing of the same card
(`hashFrom` in the index), so a scan lands on the right card and the reveal
asks which printing it is. The run summary shows where fingerprints came from
and lists the cards still without one.

### One-time setup

1. In the repo's **Settings › Pages**, set **Source** to **GitHub Actions**.
   (Pages on a private repo needs a paid GitHub plan.)
2. Run **Actions › Nightly card index › Run workflow** once. The manual run
   defaults to Riftbound only, which finishes in minutes; pick `all` to build
   every game. Each run publishes only what it built, so a single-game run
   replaces the other games' files until the next nightly (all-games) run.
3. `app.json` already points `expo.extra.indexBaseUrl` at
   `https://cmormods-mc.github.io/Quickdraw`. Change it if you host the
   files elsewhere.

Try the builder locally with a small sample:

```sh
npm run build-index -- --game riftbound --max-groups 1 --force
```

### Where the data comes from

- **Card list:** TCGplayer's catalog for each game, as mirrored by tcgcsv.com.
  A product counts as a single card when TCGplayer lists a collector number for
  it, so promos and alternate printings are included as TCGplayer lists them.
  This is not Riot's or any publisher's official card database.
- **Price:** TCGplayer **Market Price** for each printing (Normal, Foil and so
  on), which TCGplayer calculates from recent completed sales on its
  marketplace. Individual sold listings, eBay sales and per-condition prices
  are not pulled yet: no free source that permits app use offers them for
  Riftbound.
- **Trend:** the nightly job records each card's market price once a day
  (`.cache/price-history.json`, kept 35 days) and adds 7- and 30-day changes
  to the index. The reveal screen shows them, e.g. "up 12% in 30 days".
  History starts with the first run, so trends appear after a week.
- **Images:** TCGplayer product images, used for matching and display.

### Riot's official Riftbound data (optional)

With a `RIOT_API_KEY` secret set (repo **Settings › Secrets and variables ›
Actions**), the nightly job also calls Riot's `riftbound-content-v1` API
(`/riftbound/content/v1/contents`). Cards are matched by set name and
collector number, and the app then shows Riot's official name and art.
Riot's art also fingerprints cards that have no TCGplayer image. Without the
key, or when it has expired, the job logs a warning and carries on.

Riot development keys expire every 24 hours, so they're only good for a
test run. The nightly job needs an approved personal or production key.

Check tcgcsv.com's terms before charging for the app. For a public release
that shows Riftbound cards, Riot's developer policy requires an approved Riot
API key and Riftbound art from the Riot API rather than other sources.

## Project layout

```
src/app/                 screens (Expo Router)
  (tabs)/index.tsx       Scan
  (tabs)/show.tsx        Show Mode session, CSV export
  (tabs)/collection.tsx  Collection value, best pull, grid
  (tabs)/profile.tsx     Plan, games to scan, settings
  reveal/[id].tsx        Tiered reveal
  paywall.tsx            Day Pass, Collector, Founder
  onboarding.tsx         First launch
  glasses.tsx            Glasses mode settings
src/recognition/         dHash, matching, photo capture, guide frame
src/data/                types, tcgcsv parsing, index loader
src/pricing/tiers.ts     value tiers
src/state/AppState.tsx   free scans, session, collection (AsyncStorage)
src/glasses/             glasses bridge interface (mock for now)
scripts/build-index.ts   nightly index builder
tests/                   node:test unit tests
```

## Not done yet

- **Payments.** The paywall only changes local state. Add in-app purchases
  (and US web checkout) before release.
- **Rewarded ads.** The button shows a placeholder message.
- **Glasses.** `src/glasses/index.ts` defines the bridge; implement it as a
  local Expo native module wrapping Meta's Wearables Device Access Toolkit
  (iOS and Android SDKs). Publishing glasses apps is currently limited to
  Meta's partners.
- **Match tuning.** `MAX_SEARCH_DISTANCE` in `src/recognition/search.ts` comes
  from simulated photos. Tune it with real photos; look-alike variants (reverse
  holos, alternate arts) may need the card number read as a second check.
- **Price history.** The collection shows today's value only.
- **Fonts.** The design uses Space Grotesk and Inter; the app uses the system
  font for now.
