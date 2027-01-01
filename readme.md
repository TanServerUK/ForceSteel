# Force Steel

**FORCE STEEL** is a Star Wars version of [Forge Steel](https://github.com/andyaiken/forgesteel), the hero builder and Director's toolkit for the **DRAW STEEL** tabletop RPG, designed and built by [Andy Aiken](mailto:andy.aiken@live.co.uk). The sections below describe what the two have in common; [About this fork](#about-this-fork) covers what's different here.

[![Build and deploy](https://github.com/andyaiken/forgesteel/actions/workflows/digitalocean.yml/badge.svg)](https://github.com/andyaiken/forgesteel/actions/workflows/digitalocean.yml)
[![License: GPL v3](https://img.shields.io/badge/license-GPL--3.0-blue.svg)](license.md)
[![Live app](https://img.shields.io/badge/live-forgesteel.net-orange)](https://forgesteel.net)

## Contents

- [Heroes](#heroes)
- [Library](#library)
- [Homebrew](#homebrew)
- [Session](#session)
- [About this fork](#about-this-fork)
- [Legal](#legal)
- [Development](#development)

## Heroes

Build a hero step-by-step, start from a pregen, or let Forge Steel generate one at random. Heroes can be organized into folders once your collection grows.

<p>
  <img src="./src/assets/help/hero-builder.png" alt="Building a hero" width="49%" />
  <img src="./src/assets/help/hero-sheet.png" alt="Interactive hero sheet" width="49%" />
</p>

Each hero gets an interactive character sheet for use at the table, or a classic view if you'd rather print it out. From the sheet you can make ability rolls, manage stamina and conditions, track inventory and downtime projects, customize your hero with almost anything in the game, and manage a retinue of mounts, retainers, or summoned monsters.

## Library

The Library holds every piece of official content in the game - ancestries, classes, kits, and more - organized by sourcebook, including third-party content from the Blacksmith's Guild, Ratcatcher magazine, Triglav Games, and the Draw Steel homebrew community.

<p>
  <img src="./src/assets/help/library.png" alt="The Library" width="49%" />
  <img src="./src/assets/help/encounter-builder.png" alt="Building an encounter" width="49%" />
</p>

It's also where you design the building blocks of a session - encounters, negotiations, montages, adventures, and tactical maps. Forge Steel can generate a balanced encounter or a random tactical map for you in a hurry, and every element can be switched to a classic, printable view.

## Homebrew

You can create your own homebrew elements from scratch or by copying an official one. Forge Steel helps as you go: it shows comparable monsters while you build a new one, checks that a homebrew kit isn't overpowered, and offers a Genesplice tool that mashes existing creatures together to spark new ones.

<p>
  <img src="./src/assets/help/homebrew-editor.png" alt="Creating a homebrew kit" width="49%" />
  <img src="./src/assets/help/kit-tuning.png" alt="Kit building advice" width="49%" />
</p>

## Session

When it's time to play, the Session screen runs what you built in the Library. Track stamina and conditions for every combatant in an encounter, successes and failures in a montage, and interest and patience in a negotiation - and set up counters for anything else your adventure needs to track. You can run several encounters, montages, or negotiations at once and switch between them freely.

<p>
  <img src="./src/assets/help/run-encounter.png" alt="Running an encounter" width="49%" />
  <img src="./src/assets/help/run-negotiation.png" alt="Running a negotiation" width="49%" />
</p>

## About this fork

This is a self-hosted fork of [RickyTan01/forgesteel](https://github.com/RickyTan01/forgesteel), which is itself a fork of the original [andyaiken/forgesteel](https://github.com/andyaiken/forgesteel). It has everything in both, plus a Star Wars setting.

### Star Wars

- **Star Wars sourcebook** - [Kendo0723](https://github.com/Kendo0723/ForceSteel)'s full conversion of Draw Steel is built in: ancestries, careers, classes, kits, complications, items, titles and more. New heroes use it by default. The official sourcebooks are still there to turn on.
- **Blasters** - bows are blasters throughout: kits, weapons and abilities.
- **Ion damage** - an extra damage type.
- **Its own look** - the name and the crossed-lightsabers logo.

Everything from here on comes from RickyTan01/forgesteel.

### Shared dice

Everyone using the same Warehouse key sees each other's hero rolls as they're made, whether they're using Force Steel or RickyTan01's Forge Steel: the 3D dice are thrown on every screen, then a card says who rolled, what for, and what it came to.

<p>
  <img src="./docs/screenshots/shared-dice.png" alt="Another player's roll landing on the hero sheet, with a card naming the hero and the result" width="98%" />
</p>

- It covers ability rolls, tests, saving throws, heroic resource and surge gains, and dice rolled from the footer with a hero open. Monster rolls are never shared.
- There's no session to start and no code to enter. The footer shows how many others are connected.
- Each person sees the dice in their own style. **Settings > Show other players' dice rolls** hides other people's; your own are always sent.
- It works with a manually connected Warehouse, not the Patreon one.

Rolls go directly between devices, encrypted, and aren't stored anywhere. Devices find each other through a fixed list of relays, which only see encrypted connection details. (The first relay only accepts this group's own sites; the other four are public.) Some networks (most mobile data, for example) block direct connections, and need a TURN server: see [Hosting it yourself](#hosting-it-yourself).

### GM Dashboard

A page showing every active hero at a glance: stamina, temporary stamina, recoveries, heroic resource, surges and conditions.

<p>
  <img src="./docs/screenshots/gm-dashboard.png" alt="The GM Dashboard, with a tile for each of three heroes" width="75%" />
</p>

It updates every 20 seconds, and whenever you come back to the tab, so changes that players save to the Warehouse appear without a reload. Click a tile to open that hero.

### Heroes

- **Drag to reorder** - drag heroes into any order in the hero list (press and hold on a touch screen). The dashboard uses the same order.
- **Portrait** - the hero's picture is shown in the sidebar beside their sheet.
- **Colors** - each characteristic has its own colored line, and heroic resources and surges have their own colors in the resources panel and on the dashboard.

### Warehouse

- **Saved campaigns** - save a Warehouse connection under a name, then switch between campaigns without entering the details again. It also shows which account you're connected as.
- **Extra fields for other tools** - each saved hero includes their maximum stamina, maximum recoveries, and current heroic resource, so that other tools don't have to work them out.

### Owlbear Rodeo

Two companion projects bring all this to an [Owlbear Rodeo](https://www.owlbear.rodeo) table:

- [forgesteel-obr-bridge](https://github.com/RickyTan01/forgesteel-obr-bridge) copies heroes' stamina, resources and conditions from the Warehouse onto their tokens, and passes hero rolls on to the room.
- [connected-dice](https://github.com/RickyTan01/connected-dice) shows those rolls as 3D dice to everyone in the room.

To connect something else, see the [campaign dice protocol](./src/logic/campaign-dice-protocol.md).

### Hosting it yourself

Images are built automatically:

| Image | Branch |
|---|---|
| `ghcr.io/tanserveruk/forcesteel:latest` | `main` |
| `ghcr.io/tanserveruk/forcesteel:dev` | `dev`, where changes are tried out first |

```bash
docker run -d --name forcesteel -p 8080:80 ghcr.io/tanserveruk/forcesteel:latest
```

Put it behind HTTPS: shared dice don't work over plain `http`, except on `localhost`. To connect to your own Warehouse, enter `1551245932421255` under **Settings > Feature Flags**, then fill in its address and token under **Settings > Connections**.

These settings are optional, and are given as environment variables:

| Variable | |
|---|---|
| `FORGESTEEL_TURN_URLS`, `FORGESTEEL_TURN_USERNAME`, `FORGESTEEL_TURN_CREDENTIAL` | A TURN server, for devices that can't connect to each other directly. Anyone who can open the site can read these |
| `FORGESTEEL_DROPBOX_CLIENT_ID` | The app key of a Dropbox app, to offer storing data in Dropbox |

### Keeping up with Forge Steel

Changes from RickyTan01/forgesteel and from Kendo0723's fork are merged into `main` by hand, and tested first.

## Legal

**FORCE STEEL** is an independent product published under the DRAW STEEL Creator License and is not affiliated with MCDM Productions, LLC.

**DRAW STEEL** © 2024 MCDM Productions, LLC.

It's also an unofficial fan project, and isn't affiliated with or endorsed by Lucasfilm or Disney. Star Wars is their trademark.

Force Steel is released under the [GNU General Public License v3.0](license.md).

## Development

**FORGE STEEL** is written in TypeScript, using React and Ant Design.

If you would like to contribute, you can:

* Add feature requests and raise bug reports [here](https://github.com/andyaiken/forgesteel/issues)
* Fork the repository, make your changes to the code, and raise a pull request

### Getting started

Requires [Node.js](https://nodejs.org/) 24 or later.

```bash
npm install
npm run start
```

Once running, the app is available at `http://localhost:5173/`.

### Before submitting a pull request

Make sure the linter, type checker, and unit tests all pass:

```bash
npm run check
```

Update the screenshots:

```bash
npm run screenshots
```
