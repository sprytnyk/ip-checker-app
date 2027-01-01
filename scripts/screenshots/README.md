# Capture Android screenshots

Use one unlocked USB phone with USB debugging authorized and an Expo Go
version that supports the release. Leave demo mode off and finish any work
in Expo Go first. The script closes Expo Go when it finishes.

From the project root, with the app dependencies already installed, install
the capture helper once.

```sh
npm ci --prefix scripts/screenshots --legacy-peer-deps --ignore-scripts
```

Run the capture with a local release tag.

```sh
bash scripts/screenshots.sh v1.4.0
```

The script loads the tagged interface with the current local dependencies
in a temporary Expo Go preview over USB. It uses reserved example addresses,
Kyiv sample data and an empty history. It captures the full app view in
both themes, including the footer. The installed app stays untouched.

Keep the phone connected until the script confirms it restored both demo
switches. If the connection drops during capture, check **System UI demo
mode** in Android Developer options and restore the reported settings.

Review both PNGs in the printed directory under `/tmp` before replacing
the images in `docs/screenshots/`.
