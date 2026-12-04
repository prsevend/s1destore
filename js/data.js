/* sidestorewasm — bundled demo store data.
 *
 * BariStore keeps its real state inside the WebAssembly program and serves the
 * page from it. This bundle is the static stand-in: replace `load()` with the
 * host bridge (see README) to drive the same views from the WASM backend.
 */
(function () {
  "use strict";

  /** @type {StoreData} */
  var DATA = {
    sources: [
      {
        id: "sidestore",
        name: "SideStore Official",
        subtitle: "sidestore.io",
        url: "https://sidestore.io/apps-v2.json",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/sidestore.png",
        iconTint: "#A405FA",
        installed: true,
        appCount: 2
      },
      {
        id: "livecontainer",
        name: "LiveContainer",
        subtitle: "github.com/LiveContainer",
        url: "https://github.com/LiveContainer/LiveContainer",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/livecontainer.png",
        iconTint: "#3B82F6",
        installed: true,
        appCount: 1
      },
      {
        id: "altstore",
        name: "AltStore",
        subtitle: "altstore.io",
        url: "https://apps.altstore.io",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/altstore.png",
        iconTint: "#22C55E",
        installed: true,
        appCount: 3
      },
      {
        id: "baristore",
        name: "BariStore Sources",
        subtitle: "barismd.github.io/BariStore",
        url: "https://barismd.github.io/BariStore/",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/baristore.svg",
        iconTint: "#F5B83D",
        installed: false,
        appCount: 0
      }
    ],

    featured: {
      appId: "dolphinos",
      headline: "Test the latest DolphinOS.",
      tagline: "GameCube and Wii, on the device in your hand."
    },

    news: [
      {
        id: "n1",
        title: "SideStore 0.7.0 is out",
        body: "Sign-in fixes for Apple's server-side changes, faster refresh and a quieter boot. Update from My Apps.",
        tint: "#2563EB",
        imageTint: "#1D4ED8",
        date: "Sep 11"
      },
      {
        id: "n2",
        title: "BariStore 1.2.0",
        body: "The store now runs in rootshell, with Home Screen shortcuts and a smoother two-factor sign-in.",
        tint: "#A21CAF",
        imageTint: "#86198F",
        date: "Nov 28"
      },
      {
        id: "n3",
        title: "Refresh in seconds",
        body: "A refresh only renews provisioning profiles. Nothing is downloaded, signed or uploaded again.",
        tint: "#0F766E",
        imageTint: "#115E59",
        date: "Nov 30"
      }
    ],

    /* The account the demo is signed in with. On a device the page is served
     * by, the name and email come from the store's state (setup.team_name,
     * setup.email); both rows blur until each is tapped. */
    account: {
      device: "ds iPhone",
      name: "Alex Rivera",
      email: "alex.rivera@icloud.com",
      team: "A1B2C3D4E5",
      certificate: {
        serial: "3F7A9C21D4",
        name: "Apple Development: Alex Rivera",
        expires: Math.floor(Date.now() / 1000) + 6 * 86400,
        kind: "free"
      }
    },

    /* What My Apps shows for an app: the name and icon set on this page.
     * Kept by the store for apps it did not sign (aliases.json) and here for
     * the demo. */
    aliases: {},

    /* Apps already on the device that the store did not install. On a device
     * the page is served by, this list comes from the store's own app list
     * (GET api/state → device_apps); these stand in for it here. */
    detected: [
      {
        bundle_id: "com.barismd.BariStore",
        name: "BariStore",
        version: "1.3.8",
        signer: ""
      },
      {
        bundle_id: "com.frizzleM.siboot",
        name: "siboot",
        version: "1.0",
        signer: ""
      }
    ],

    apps: [
      {
        id: "sidestore",
        name: "SideStore",
        developer: "SideStore Team",
        bundleId: "com.SideStore.SideStore",
        version: "0.7.0",
        size: "12.4 MB",
        category: "Utilities",
        tint: "#A405FA",
        glyph: "SS",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/sidestore.png",
        subtitle: "Untethered sideloading, no computer.",
        description:
          "SideStore installs and refreshes sideloaded apps with just your Apple ID. It resigns apps with your personal development certificate and uses a local VPN to hand them to iOS, then keeps refreshing them in the background so the 7-day window never closes.",
        changelog: [
          "Sign-in fixes for Apple server-side changes",
          "Faster profile refresh",
          "Quieter boot sequence"
        ],
        screenshots: 3,
        installed: true,
        expiresInDays: 7
      },
      {
        id: "livecontainer",
        name: "LiveContainer",
        developer: "LiveContainer",
        bundleId: "com.kdt.livecontainer",
        version: "3.4.1",
        size: "31.8 MB",
        category: "Utilities",
        tint: "#3B82F6",
        glyph: "LC",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/livecontainer.png",
        subtitle: "Run many apps in one slot.",
        description:
          "LiveContainer runs sideloaded apps inside a single container, so three free-account slots go a lot further. Apps keep their own data, and the container refreshes as one app instead of many.",
        changelog: ["Multi-app containers", "Faster launches", "Fixes for iOS 26"],
        screenshots: 2,
        installed: true,
        expiresInDays: 7
      },
      {
        id: "provenance",
        name: "Provenance EMU",
        developer: "Joe Mattiello",
        bundleId: "org.provenance-emu.provenance",
        version: "3.1.0",
        size: "84.2 MB",
        category: "Emulators",
        tint: "#2F6FED",
        glyph: "PV",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/provenance.png",
        subtitle: "Multi-emulator frontend for iOS & tvOS.",
        description:
          "Provenance brings together a long list of classic consoles in one frontend, with controller support, save states and artwork scraping. It supports JIT, which BariStore can hand it at launch.",
        changelog: ["New core updates", "Controller remapping", "Save-state fixes"],
        screenshots: 2,
        installed: true,
        expiresInDays: 7
      },
      {
        id: "dolphinos",
        name: "DolphinOS",
        developer: "OatmealDome",
        bundleId: "me.oatmealdome.dolphinos",
        version: "1.4.0",
        size: "212 MB",
        category: "Emulators",
        tint: "#F5C542",
        glyph: "DO",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/dolphinos.png",
        subtitle: "GameCube and Wii on iOS.",
        description:
          "DolphinOS is the iOS build of the Dolphin emulator for GameCube and Wii games. It needs JIT to run well, and gives you per-game settings, memory cards and controller mapping.",
        changelog: ["Vulkan fixes", "New audio backend", "Beta track enabled"],
        screenshots: 2,
        installed: false,
        expiresInDays: 0,
        beta: true
      },
      {
        id: "utmse",
        name: "UTM SE",
        developer: "UTM Project",
        bundleId: "com.utmapp.UTM-SE",
        version: "1.4.1",
        size: "148 MB",
        category: "Utilities",
        tint: "#22C55E",
        glyph: "UT",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/utmse.png",
        subtitle: "Run virtual machines, no JIT needed.",
        description:
          "UTM SE runs virtual machines on iPhone and iPad using a slower, JIT-free backend. Good for Linux and DOS guests, with an on-screen keyboard and external display support.",
        changelog: ["Improved graphics", "Better input handling"],
        screenshots: 2,
        installed: false,
        expiresInDays: 0
      },
      {
        id: "ppsspp",
        name: "PPSSPP",
        developer: "Henrik Rydgård",
        bundleId: "org.ppsspp.ppsspp",
        version: "1.18.1",
        size: "64.5 MB",
        category: "Emulators",
        tint: "#E64545",
        glyph: "PP",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/ppsspp.png",
        subtitle: "A PSP in your pocket.",
        description:
          "PPSSPP is a fast PlayStation Portable emulator with Vulkan support, save states, cheats and a big list of resolution options. It runs well on recent Apple silicon.",
        changelog: ["Performance pass", "New post-processing shaders"],
        screenshots: 2,
        installed: false,
        expiresInDays: 0
      },
      {
        id: "ish",
        name: "iSH",
        developer: "iSH Shell",
        bundleId: "app.ish.iSH",
        version: "1.4.4",
        size: "27.9 MB",
        category: "Developer",
        tint: "#8E8E93",
        glyph: "iSH",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/ish.png",
        subtitle: "A Linux shell, on your phone.",
        description:
          "iSH is an x86 Linux shell for iOS with a package manager and a working userspace. Handy for scripting, SSH and small command-line tools while you are away from a computer.",
        changelog: ["Kernel updates", "Better keyboard accessory"],
        screenshots: 1,
        installed: false,
        expiresInDays: 0
      },
      {
        id: "delta",
        name: "Delta",
        developer: "Riley Testut",
        bundleId: "com.rileytestut.Delta",
        version: "1.7",
        size: "38.1 MB",
        category: "Emulators",
        tint: "#5E5CE6",
        glyph: "Δ",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/delta.png",
        subtitle: "Nintendo classics, done nicely.",
        description:
          "Delta plays NES, SNES, N64, Game Boy, GBA and DS games with a clean controller skin, save states, fast-forward and cheat support.",
        changelog: ["DS core improvements", "New controller skins"],
        screenshots: 3,
        installed: false,
        expiresInDays: 0
      },
      {
        id: "kodi",
        name: "Kodi",
        developer: "Team Kodi",
        bundleId: "org.xbmc.kodi",
        version: "21.2",
        size: "96.3 MB",
        category: "Media",
        tint: "#17B2E7",
        glyph: "K",
        iconURL: "https://cdn.jsdelivr.net/gh/prsevend/sidestorewasm@main/assets/icons/kodi.png",
        subtitle: "Your media, from your own server.",
        description:
          "Kodi is a full media centre for local and network libraries, with add-ons, subtitles and hardware decoding. Point it at a folder or a share and it builds the library for you.",
        changelog: ["New default skin", "Playback fixes"],
        screenshots: 2,
        installed: false,
        expiresInDays: 0
      }
    ]
  };

  window.SIDESTORE_DATA = DATA;
})();
