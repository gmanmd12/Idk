# Sweep (working name)

A phone scanner for the things in your home. Walk around with the camera, and everything worth selling gets a live price tag. When you finish, the tags
drop into one sheet, best thing to sell first, with what you get after fees, how fast it sells, where to sell it, and the text for every box of the
listing, ready to copy.

There are two versions of the same thing:

- **The Android app** (`android/`, ready to install: [`download/Sweep.apk`](download/Sweep.apk)). It needs a Claude developer key, which the person pastes in once.
- **The web page** (`app/`), a private page on claude.ai, which gives it the camera, Claude and a private place to save. No build step and no key.

The app is the same page inside a small Android shell, plus `android/web/phone.js`, which talks to Claude directly.

## Build the app

Needs Node, JDK 17 or newer, and the Android SDK (platform 35, build tools 35).

```
cd android/web && npm ci && cd ..
echo "sdk.dir=/path/to/android-sdk" > local.properties
./gradlew assembleRelease        # app/build/outputs/apk/release
```

To sign it, put a `signing.properties` next to `gradlew` (it is git-ignored) with `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. An update only
installs over the old app when it is signed with the same key, and `versionCode` in `app/build.gradle` has gone up.

## Test it

The tests use a pretend camera and pretend answers from Claude (`tests/stand_in.js`), so they prove the page's own side only.

```
pip install numpy opencv-python-headless        # ffmpeg, Node and Playwright are needed too
python3 tests/make_footage.py FOLDER room.jpg   # handheld footage over one room photo
node tests/app.test.cjs FOLDER walk             # whole scan; also saves FOLDER/seed.json for the others
node tests/app.test.cjs FOLDER [case ...]       # every other case; run about six at a time
node tests/press.cjs FOLDER [screen ...]        # presses every control and reports any that do nothing
node tests/market.test.mjs                      # fees, ranking, the eBay file
node android/web/build.mjs WWW && node tests/phone.test.cjs FOLDER WWW   # what only the app has (key page, saving, keyboard, its own talk with Claude), against a pretend phone and service
python3 tests/make_walk.py FOLDER2 a.jpg b.jpg c.jpg && node tests/eye.test.mjs FOLDER2   # do tags stay on things
```

The `video` and `photos` cases also want `FOLDER/room.webm` (the footage, converted with ffmpeg) and `FOLDER/photo.jpg` (one frame of it). The pretend
answers were written for one particular room photo, which is not in this repository; with another photo, change the boxes in `THINGS` in `stand_in.js`.

## Where the fees come from (checked December 2026)

| Site | What it takes | Source |
|---|---|---|
| eBay | 13.6% of what the buyer pays in total, plus $0.40 ($0.30 up to $10). Books, films and CDs 15.3%; handbags, jewelry and watches 15%; trading cards 13.25%; guitars 6.7%; sneakers from $150 8%. Checked against the page's own worked examples | [eBay](https://www.ebay.com/sellercenter/selling/start-selling-on-ebay/seller-fees) |
| Mercari | 10% | [Mercari](https://www.mercari.com/us/help_center/article/2517/) |
| Poshmark | $2.95 under $15, otherwise 20% | [Poshmark](https://poshmark.com/terms) |
| Depop (US) | payment processing only, 3.3% plus $0.45 | [Depop](https://depophelp.zendesk.com/hc/en-gb/articles/360001791127-Seller-fees-and-charges) |
| Facebook Marketplace | nothing for local pickup | [Nifty](https://nifty.ai/post/facebook-marketplace-fee) |

eBay takes its cut of the total including postage and sales tax, so `market.js` allows for both.

## Credits

The app also carries Anthropic's [JavaScript library](https://github.com/anthropics/anthropic-sdk-typescript) (Apache 2.0, notice inside the app).

Type: [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License (`app/fonts/OFL.txt`). Pictures, icons and everything else were made for this app.
