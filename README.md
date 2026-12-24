# NirmaanOps

Helps a construction contractor put the right people, material and money at each site, and shows what a change does to everything else before it is confirmed. Built for PS-03.

## Run it

```
npm install
npm run dev
```

- `http://localhost:5173` is the phone app, the main screen.
- `http://localhost:5173/#office` is the wide view for the office.
- `npm run phone` also lets a phone on the same wifi open it. Use the "Network" address it prints.
- `npm test` checks the rules behind the numbers.

## Where things are

- `src/data.ts`: the contractor's records. Sample data for now; replace it with the organiser's.
- `src/ops.ts`: every rule and calculation. Each change is one entry in a list, and headcount, stock, wages and cash are worked out from the records plus that list.
- `src/store.ts`: keeps today's changes in the browser. A shared server would replace only this file.
- `src/events.ts` and `src/Calendar.tsx`: every important date, worked out from the records.
- `src/photos.ts` and `src/SitePhotos.tsx`: real site photos, saved in the browser. To ship a photo with the app instead, put it in `public/sites` and set `photo` on the site in `src/data.ts`.
- `src/geo.ts`: the coast and railway for the office map, from OpenStreetMap contributors (ODbL).
- `src/People.tsx` and `src/Art.tsx`: the workers and other pictures, drawn in code so they work offline.

## Assumptions

- Suggested people are never taken from a site that would then be short. After that: own trade first, then nearest, then cheapest.
- Nobody is moved from a site that has not sent attendance.
- Travel pays ₹100 up to 30 minutes by train, ₹150 beyond. Someone covering a better-paid trade gets that trade's rate for the day.
- Weekly wages are days worked times day rate. An absence today removes today's pay.
- A project's likely finish assumes the rest goes at the pace achieved so far, compared with its plan.
- Stock is short when it runs out before the next truck. Sunday is off.
