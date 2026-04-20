# Brick Blaze

AI-powered real estate intelligence. A Next.js 15 landing page with 3D hero, Framer Motion animations, Tailwind + Shadcn-style primitives, and a `Ghar Radar` coming-soon page.

## Stack

- **Next.js 15** (App Router) + **React 18** + **TypeScript**
- **Tailwind CSS** + Shadcn-style UI primitives (`components/ui`)
- **Framer Motion** for section and component animations
- **React Three Fiber** + **@react-three/drei** for the 3D hero scene
- **Lucide** icons

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000

## Routes

- `/` — Landing page
- `/ghar-radar` — Coming soon page

## Structure

```
app/
  layout.tsx
  page.tsx               # landing
  ghar-radar/page.tsx    # coming-soon
  globals.css
components/
  ui/                    # Shadcn-style primitives
  sections/              # hero, features, stats, cta, footer, ...
  scene/brick-scene.tsx  # R3F 3D hero scene
  site-nav.tsx
  logo.tsx
lib/utils.ts
```
