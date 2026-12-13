# TaskSession

A privacy-first, local-only daily routine, task timer, weekly goal, and analytics workspace built with React, TypeScript, Tailwind CSS, and Vite.

## Privacy & Data Ownership

- **Zero Server Storage**: All tasks, routines, weekly goals, notes, hydration logs, focus timers, and completion history are stored strictly in each visitor's browser `localStorage`.
- **Clean Public Repository**: No personal tasks, notes, secrets, or user data exist anywhere in this codebase. Every visitor starts with a blank workspace in their own browser.
- **Screen Privacy Blur**: Click **Hide** in the top bar at any time to blur task titles, reflections, and scratchpad notes on shared screens.
- **Optional Device Passcode Lock**: Enable a local passcode under **Backup & Settings**. It is salted and hashed client-side using Web Crypto (`SHA-256`) and is excluded from exported JSON backups.
- **Safe JSON Backup & Restore**: Export or restore backups locally with file size caps, date-key validation, and strict schema sanitization.

## Core Capabilities

- **Recurring Daily Checklists & One-Time Tasks** with automatic local-date rollover and manual reset
- **Per-Task Focus Timer** with 15-minute interval tracking, 15-second checkpoints, and shutdown recovery
- **Alternative Activity & Valid Justification Logging** when routines shift or tasks cannot be completed
- **High-Priority Client Work Adjustment** to defer lower/medium priority tasks for the day without penalizing completion metrics
- **Day-Specific Overrides & Scheduling**, **Weekly Goals**, **Daily Scratchpad**, **Hydration Counter**, **Dark / Light Mode**, and **14-Day Analytics**

## Local Development

```bash
npm install
npm run dev
```

## Production Build & Public Hosting

```bash
npm run build
```

The generated `dist/` directory uses relative asset paths (`base: './'`), so it can be deployed directly to **GitHub Pages**, Netlify, Vercel, Cloudflare Pages, or any static host without backend configuration.
