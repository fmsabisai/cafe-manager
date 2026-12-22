<p><img src="public/assets/icon-192.png" width="88" alt="Cafe Manager logo"></p>

# Cafe Manager

The till and PC timer for internet cafés. It rents out computers by the hour, sells coffee and printing, takes orders from the seat, tracks stock and counts the drawer, all under the café's own name and logo.

## Try it: [cafe-manager-na.web.app](https://cafe-manager-na.web.app)

A demo café with invented sales opens at once. Press **Set up my own café** and sign in with Google to make one with your own business name, logo, prices and menu.

If that address does not open, use the copy on GitHub: [fmsabisai.github.io/cafe-manager](https://fmsabisai.github.io/cafe-manager/). Both save to the same place.

![The floor of a café in Cafe Manager](docs-src/img/floor.png)

## Install it in a café (Windows)

**[Download the installer](https://github.com/fmsabisai/cafe-manager/releases/latest/download/Cafe-Manager-Setup.exe)** for Windows 10 or 11, 64-bit. The same file installs the main computer, extra tills and customer PCs. Customer PCs stay locked until staff start them or a voucher is typed. It works without internet.

Start with the [Installation Guide](public/docs/Cafe-Manager-Installation-Guide.pdf). The installer is not signed yet, so Windows may say the publisher is unknown. Only use a copy downloaded from this page.

![A locked customer PC with the café's own logo](docs-src/img/pc-lock.png)

## Guides (PDF)

| Guide | For |
|---|---|
| **[Setup and Branding Guide](public/docs/Cafe-Manager-Setup-and-Branding-Guide.pdf)** | **Start here.** Owners, and anyone preparing it for a client: name, logo, prices and menu |
| [Installation Guide](public/docs/Cafe-Manager-Installation-Guide.pdf) | Whoever installs the Windows app on the café's computers |
| [Daily Use Guide](public/docs/Cafe-Manager-Daily-Use-Guide.pdf) | Staff at the counter, and the owner who checks the figures |

## Good to know

- The web version and the Windows app keep separate records. A backup from one can be restored in the other.
- Only the Windows app locks customer PCs. Its lock screen is a program, not a part of Windows, so give customers a standard Windows account.
- Card and mobile wallet payments are written down, not collected.

## Licence

Commercial software, not open source. See [LICENSE.md](LICENSE.md).

## For developers

| Path | What it is |
|---|---|
| `public/` | The app. Plain JavaScript, no build step. `core.js` is the engine, `cloud.js` saves to Firestore, `lan.js` to the main computer |
| `desktop/` | The Windows app: shop server, customer PC lock screen, installer |
| `firestore.rules` | Only the Google account that made a café can open it |
| `tests/`, `desktop/tests/` | Rules, web, server and Windows app tests |
| `docs-src/`, `tools/` | Sources of the PDF guides and their pictures |

```sh
npm install && npm --prefix desktop install
npm start            # the web version on this computer
npm test             # needs Java and the Firebase CLI
npm run docs         # rebuild the PDF guides
npm --prefix desktop run dist   # build the Windows installer
npm run deploy       # Firebase hosting and rules
```

A push to `main` updates the GitHub Pages copy.
