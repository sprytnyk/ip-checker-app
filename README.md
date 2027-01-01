# What's My IP

![AI-assisted](https://img.shields.io/badge/AI-assisted-orange)

Android app for [ip.sprytnyk.dev](https://ip.sprytnyk.dev). It shows your public IPv4 and IPv6
addresses, country, city and network organisation. Tap an address to copy it. Look up another
address and tap the **ip** logo to return to your own results.

The DNS test compares your network with the networks of the resolvers that look up names for
you. A match alone can't tell you whether DNS queries take the same route as your other traffic.
The app follows your phone's light or dark mode. You can switch themes in the top bar.

<p align="center">
  <img src="docs/screenshots/home-light.png" width="300" alt="Example IP addresses and DNS results in the light theme" />
  <img src="docs/screenshots/home-dark.png" width="300" alt="Example IP addresses and DNS results in the dark theme" />
</p>

## Install

Download the APK from the [latest release](https://github.com/sprytnyk/ip-checker-app/releases/latest).

<details>
<summary>Verify a download</summary>

Save `SHA256SUMS` and `SHA256SUMS.asc` from the same release beside the
APK. With the signing key in your GnuPG keyring, run this command in
that directory using GNU `sha256sum`.

```sh
gpg --verify SHA256SUMS.asc SHA256SUMS && sha256sum --ignore-missing -c SHA256SUMS
```

</details>

Open the APK on your Android phone. If Android asks, allow your browser or file manager
to install the app.

## Privacy

Neither the app nor its backend collects your data.

- **No tracking.** No analytics, ads, crash reporting or accounts.
- **One server.** The app only talks to `ip.sprytnyk.dev` and its `ipv4.` and `ipv6.`
  subdomains. The DNS leak test looks up random names under its `dns.` subdomain, and the
  backend's own nameserver answers them. Footer links open in a browser only when you tap them.
- **Local GeoIP.** The [backend](https://github.com/sprytnyk/ip) answers from local MaxMind
  GeoLite2 databases, so it never sends your address to a third-party lookup service.
- **History stays on your phone.** The app keeps recent lookups and your theme choice only on
  your phone, and you can clear the lookups at any time.
- **Self-hostable.** The backend is open source. Point the app at your own instance by changing
  `API_HOST` in `src/constants/api.ts`.

## Develop

You need Node.js 26.

```bash
npm install        # also installs the git hooks (husky)
npx expo start     # scan the QR code with Expo Go on Android
```

## Checks

```bash
npm run lint       # ESLint (eslint-config-expo) and Prettier
npm run typecheck  # tsc --noEmit
npm run format     # Prettier --write
```

The pre-commit hook runs lint-staged. It runs `eslint --fix` and Prettier on the staged files,
then `tsc --noEmit` on the whole project.
