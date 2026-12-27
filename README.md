# Dungeon Quest

A walkable 3D lantern-lit stone corridor leading to a hooded Dungeon Master NPC—built zero-CDN with local **Three.js `0.187.0`**, open **SRD 5.1/5.2 (CC-BY-4.0)** core mechanics, an original 5-room beginner starter quest (*The Lantern Barrow*), and optional live **Google AI Studio** free-tier Gemini narration.

- **Live (HTTPS):** https://augmentedthinker.github.io/dungeon-quest/
- **Origin:** Iteration 2 reimagining of [FIGHT-TAVERN](https://github.com/augmentedthinker/FIGHT-TAVERN) (December 2025 → December 2026)

## Play Everywhere

| Platform | How to Play |
| --- | --- |
| **Xbox One / Series X\|S (Edge)** | Left Stick walks · Right Stick looks · `A` interact/select · `B` step back · `X` roll table `d20` · `Y` Rules Tome · `Menu` settings |
| **PlayStation (DualShock / DualSense)** | Left Stick walks · Right Stick looks · `✕` interact · `○` back · `□` roll `d20` · `△` Rules Tome |
| **Nintendo Switch Pro / Steam Deck** | Auto-detected with matching console pill & glyphs |
| **Meta Quest 2 / 3 / Pro & WebXR Browsers** | Open this HTTPS URL in Quest Browser → click **Enter VR**. Left Stick walks · Right Stick 30° snap-turns · Trigger asks the DM on the floating 3D Dialogue Tablet · Grip/`B` closes · `X` rolls the floating `d20` |
| **Desktop / Chromebook** | `WASD` / Arrows walk · Drag or `Q`/`E` look · `Enter` interact · `X` roll · `Y` Tome · `Esc` back |
| **Phones & Tablets** | Drag to look + subtle on-screen touch walk controls when exploring |

## Live Dungeon Master (Optional Free-Tier Google AI Studio Key)

Out of the box, the Dungeon Master answers directly from [`knowledge/rules-srd.json`](knowledge/rules-srd.json) and [`knowledge/starter-quest.json`](knowledge/starter-quest.json) with zero API key needed.

To switch on live Gemini improvisation:
1. Open **Menu** inside the app.
2. Paste a free-tier Google AI Studio API key (stored **only** in your browser's `localStorage`—never sent anywhere except Google's Gemini API, and never committed to this repo).
3. Choose a lightweight model (defaults to `gemini-2.5-flash-lite`) and click **Test Live DM**.

## Rules & Quest Attribution

Core 5e mechanics are drawn from the open **System Reference Document (SRD 5.1 / 5.2, CC-BY-4.0)**. *The Lantern Barrow* is an original 5-room beginner starter quest following classic introductory dungeon pacing.
