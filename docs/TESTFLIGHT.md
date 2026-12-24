# MeSAR na TestFlight — dla osoby z kontem Apple Developer

Repozytorium jest publiczne, więc wystarczy je sklonować. Wzór całego budowania: `.github/workflows/build-ipa.yml` (buduje niepodpisane IPA).

## Raz, w Apple Developer
1. *Identifiers* → App ID `pl.meshcoresouth.mesar` z uprawnieniami **App Groups** i **Associated Domains**.
2. App ID `pl.meshcoresouth.mesar.MesarWidget` (widżet) z **App Groups**.
3. App Group `group.pl.meshcoresouth.mesar`, przypisana do obu.
4. App Store Connect → nowa aplikacja z tym App ID.

Gdy te identyfikatory są zajęte na innym koncie, trzeba użyć własnych. Wtedy zmieniają się też: `app/capacitor.config.json`, `app/native/*.entitlements`, `app/native/widget/`, `app/native/add_widget.rb` i `tools/linki_aplikacji.py`.

## Budowanie (Mac, Xcode 26, Node 22, `gem install xcodeproj`)
```
cd app && npm install
perl -pi -e "s#export const NET_URL = '';#export const NET_URL = 'wss://api.mesar.pl';#" www/js/config.js
mkdir -p www/g && cp ../site/public/g/index.html ../site/public/g/leaflet.js ../site/public/g/leaflet.css www/g/
npx cap sync ios
MESAR_APPLINKS=1 APP_VERSION=0.1.1 APP_BUILD=1 ruby native/add_widget.rb ios/App/App.xcodeproj native
```
Dalej kroki „storyboard” i „packageClassList” z `build-ipa.yml`. W Xcode: oba targety (App i MesarWidget) → *Signing* → swój zespół, w MesarWidget włączyć podpisywanie (`CODE_SIGNING_ALLOWED` = YES), *Product → Archive → Distribute → TestFlight*.

`MESAR_APPLINKS=1` dodaje `applinks:mesar.pl`: kod QR akcji otwiera wtedy aplikację prosto z aparatu.

## Goście z zewnątrz
Osoby spoza zespołu potrzebują **testów zewnętrznych** i publicznego linku. Pierwszy build do takiej grupy przechodzi krótką ocenę Apple. Build na TestFlight działa 90 dni.

## Co odesłać Pawłowi
- **Team ID** (10 znaków, *Membership details*, nie jest tajny),
- publiczny link `https://testflight.apple.com/join/…`.
