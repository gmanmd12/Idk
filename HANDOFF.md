# Handoff

**This work lives on branch `claude/practical-ramanujan-mhvpwb`.** Nothing is on any other branch. Updated 2026-12-22.

## What it is

A phone scanner that finds things in the home worth selling, prices them live, ranks them, and writes the listings. eBay first, then Facebook
Marketplace, Mercari, Poshmark, Depop. What was asked for: walking around is enough to find everything; the value, resale price and demand show live; the scan
ends in a sheet from highest to lowest; direct links to each site; as much as possible automated, with text to paste into every box of the selling form.

**Quality bar:** someone who has never seen it should take it for the work of a top studio. The owner has a written visual standard with critics that must
pass (not stored here, this repository is public). They also asked for a functionality critic: `critics/functionality.md`. Run all five before calling
anything done, with real pictures and recordings. Tell the owner things in plain words, pictures first, and say what nobody has checked.

## Android app

- Ready to install: `download/Sweep.apk` (Android 8 or newer). Package `app.pricetag.scanner`, which stays the same whatever the app is called later.
- It is the same page as below inside a small Java shell with no libraries (`android/app`), plus `android/web/phone.js`, which gives the page the same
  `window.claude` it has on claude.ai but talks to Claude with **the owner's own developer key**. An app outside claude.ai cannot use a Claude plan, so this costs
  money per use. The key is pasted in the app, kept in Android's key store, and never in this repository. "Claude key and cost" on the first screen shows the
  running cost and a Sharper / Cheaper switch.
- **Signing key: not in this repository.** The owner was sent `scanner.jks` and `signing.properties` on 2026-12-22. Every update must be signed with it,
  otherwise the phone refuses the update and the app has to be removed first (which also removes what it saved). Put both files in `android/`, fix the
  `storeFile` path, raise `versionCode`, build, copy the result over `download/Sweep.apk`.
- Changes to `app/` reach the APK only by building it again.
- **Trying it on an emulator without hardware help** (cloud machines have none): one core (`-cores 1 -accel off`), set `ro.hw_timeout_multiplier` to 50 as root while it starts,
  and expect 20 seconds per screen picture. The emulator's own WebView 124 crashes on every page there, because the old processor emulation gets a checksum wrong; that is not this app.
  A tap can last long enough to count as press and hold.
- To change the name in the app: `app/js/name.js`, the `<title>`, and `app_name` in `android/app/src/main/res/values/strings.xml`.

## Live page

- https://claude.ai/artifact/TT19JWKb1SihuprG47tbEc (private to the owner), slug `d62f0809-2771-4775-9c18-6fea6e149655`
- Publish with `publish_files`, only the changed files under `app/`. Abilities declared: camera, sample (images, web search), db, user, assets, downloads, ui.
- Open it in the phone's browser. The camera is not available inside the Claude app.

## Where to start next

1. **Get the owner's first real scan,** in the app or the page. No real phone, real camera or real answer from Claude has been tried. Ask what it named wrong and how long tags took.
   First things to turn: the quick model in `brain.js` `look()` (try `default` if names are poor), and picture size in `scan.js`.
2. **Name.** "Sweep" is a placeholder. The owner is bringing a naming critic, "Penso". Change it in the places listed under Android app, and the page's title.
3. **Try one real eBay listing and one drafts file** on the owner's account, then correct the box names and order in `listing.js`.

## Status

| Part | State | Tried against |
|---|---|---|
| Live scan, tags that stay on things | done | recorded room footage, pretend answers |
| Photos or a video in place of the camera | done | same |
| Price checks by web search | done | pretend answers; request form accepted by the claude.ai viewer check |
| Ranked sheet, three orders, after-fee sums | done | eBay's own four worked examples, and three sums by hand |
| Listing text for five sites, copy one box after another | done | clipboard tested; never pasted into a real form |
| eBay drafts file for up to 12 things | done | layout follows eBay's template; never uploaded |
| Saving between visits | done | the viewer check's own database and file store |
| Refused camera, refused Claude, offline, busy, full disk | done | tests |
| Android app: key page, cost, wrong key, no credit, camera refused | done | a pretend phone and a pretend Claude service in a desktop browser |
| Android app on Android 15: install, update over an old version, key page, paste, keyboard, back button, photo picker, sheet, item, listing, copy, saving a picture to the gallery, opening eBay outside the app | done | a very slow emulator, pretend Claude answers |
| Android app: live camera | the camera runs, the scan locks on and asks | same emulator, with a small camera picture. Tags appearing from the live camera were only seen in a desktop browser; from a chosen photo they were seen on Android |
| Posting to eBay without copy and paste | not started | needs an eBay developer account and a small server |

## Open checklist

- [ ] Real phone: camera, speed, heat, whether the screen sleeps (the page may not hold it awake there; a one-time hint covers it)
- [ ] Real answers: names, prices, where the tags land
- [ ] Sell links opened signed in. Seen from here: eBay's `/sl/sell` is where eBay itself sends sellers, Poshmark's opens its sign-in and then the form. Mercari, Depop and Facebook
      put up a robot check, and eBay's uploads page did too, so those four are unconfirmed
- [ ] eBay category number for film cameras (15230) is from memory
- [ ] The app on a real phone: install, paste a key, scan, save photos to the gallery, open eBay from a link, back button
- [ ] What a scan really costs (the app shows its own sum; compare it with the Claude developer account's usage page)
- [ ] Name

## Code map (`app/js`)

`main` screens and moves between them · `scan` camera loop, tags, asking Claude · `vision` keeps tags on things · `brain` the three questions put to Claude ·
`prices` price-check queue · `market` fees, ranking, eBay file · `sheet`, `item`, `listing`, `drafts` the pages · `store` saving · `connect` the app's key page (never loaded on claude.ai) · `motion`, `dom` shared parts

In `android/app/src/main/java`: `MainActivity` the screen, camera, files, links, back · `Phone` what the page may ask of the phone · `Vault` the key

## Decisions

- **No detector on the phone.** One was built and tested: it found 1 or 2 things in rooms with 15 and cost a 12 MB download. Claude names things; the page's
  own tracker keeps the tags in place between answers.
- **Two prices.** A quick guess (grey, "~") appears first, then a web search replaces it. A price without a real source keeps the guess look for good.
- **Order** is money after fees times how fast it sells. Under $5 after fees goes to "Not worth posting".
- **One accent.** Orange means "this one, now" and nothing else.
- **At most 40 looks per scan,** and a wait after "too busy", because it uses the owner's own Claude plan.
- **Leaving a listing while it is being written does not stop it.**
- **Nothing about looking up a picture is stored with the thing itself.** It once was, and every picture was lost for good after the second restart (`store.js`, covered by `phone.test.cjs scan`).
- **Storage that answers late is still used** (`store.js` `late`): a phone just switched on can need more than the three seconds the start waits for it.
- **"Steady" counts time as well as frames,** so phones that see few frames a second still lock on.
- **After Decline, only refreshing the browser tab brings the question back.** The page cannot do it itself. Tested.

## Surroundings

- The test photo of a room is not in the repository on purpose.
- `dl.google.com` (Android's tools) is allowed in the Default environment since 2026-12-22.
- The selling sites are allowed in the owner's Default environment since 2026-12-22, but most show robots a check page. eBay's fee page opens.
