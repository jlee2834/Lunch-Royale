# Lunch Royale

A GitHub-ready office lunch voting game.

## Features

- Shared lunch game room on one web page
- Name entry for each player
- Anonymous voting display
- 30-minute voting rounds by default
- One vote per player per round
- One veto per player for the entire game
- Random lunch wildcard
- Recently-had penalty
- Automatic elimination rounds
- Tie-breaker spin wheel
- Confetti winner screen
- Local browser storage for quick use/demo

## Important Note

This first version stores the game in the browser with `localStorage`. That makes it perfect for a quick demo or single shared kiosk/browser.

For true multi-person access from different devices, connect the same app to Firebase, Supabase, or another database so every user sees the same live game state.

## Run Locally

```bash
npm install
npm run dev
```

Open the local URL Vite gives you.

## Build for Production

```bash
npm run build
```

The finished site will be in the `dist` folder.

## Deploy Options

Easy options:

- GitHub Pages
- Netlify
- Vercel
- Firebase Hosting
- Internal company web server

## Game Rules

- Vote: +1
- Veto: -2
- Recently had penalty: -1
- Lowest score is eliminated
- If tied, spin wheel resolves the tie
- Final remaining option wins

## Suggested Future Upgrade

Add Firebase or Supabase for real-time shared voting across everyone’s devices.
