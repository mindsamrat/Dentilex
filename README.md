# Dentilex

Dental CAD in the browser. This first version designs a single crown from jaw scans.

**Prototype. Not a medical device and not for clinical use.**

## What it does

1. **Scans**: open upper and lower jaws (STL, PLY, OBJ, in millimetres, in bite position), or use the built-in synthetic case. Files are processed on the device and not uploaded.
2. **Margin**: click the prepared tooth to have the margin proposed, or place points by hand; drag to correct.
3. **Direction**: automatic insertion direction, or take it from the current view. Undercuts are shown in red.
4. **Crown**: a library tooth is fitted between the neighbours and against the bite. Adjust shape, cement gap and thickness, sculpt by hand, and see bite, contacts and thickness as colour maps.
5. **Export**: checks, then an STL in scan coordinates.

## Run it

```bash
npm install
npm run dev
```

`npm test` runs the geometry tests, `npm run build` makes a static site in `dist/`, and `npm run make-demo` regenerates the demo scans.

## Layout

- `src/core`: geometry, no user interface. `mesh` (welding, spatial queries, STL), `tooth` (parametric library), `margin` (detection, tracing, crown frame), `crown` (construction, measurements).
- `src/ui`: viewer and workflow.
- `scripts/make-demo.ts`: synthetic demo case.

## Known limits

- Tested on synthetic scans only. Real scans have noise, holes and unclear margins.
- One single crown at a time. No bridges, inlays, implants or milling paths.
- Tooth shapes are simple and symmetric; mesial and distal cusps are not told apart.
- The two jaws must already be aligned. Bite is static, with no jaw movement.
- A case cannot be saved yet; only the finished STL.
