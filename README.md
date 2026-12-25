# Nirmaan

Helps a construction contractor put the right people, material and money at each site, and shows what a change does to everything else before it is confirmed. Built for PS-03.

## Run it

```
npm install
npm run dev
```

- `http://localhost:5173` is the phone app, the main screen.
- `http://localhost:5173/#office` is the wide view for the office.
- `npm run phone` also lets phones on the same wifi open it. Use the "Network" address it prints. If a phone can't reach it, allow Node through the Windows firewall, or put everyone on one phone's hotspot: some venue wifi keeps devices apart.
- `npm test` checks the rules behind the numbers, and the sharing.

## Sharing

- Every phone and the office see a change within a second, with who made it and when. The laptop running the app keeps the list in `changes.json`, so a restart loses nothing.
- A phone that loses signal keeps working and sends its changes when the signal is back. It can't open the app afresh until then.
- If two people send the same worker to different places, the first to arrive wins and the other is told.
- "Report", then "Start the day again", clears the list for everyone. Do this before a demo.
- There is no login. Anyone on the same wifi with the address can see and change everything.
- Photos stay on the device that added them.

## Where things are

- `src/data.ts`: the contractor's records. Sample data for now; replace it with the organiser's, or load a JSON file under "Report", "Import or export data". The download there shows the format. An import on one screen reaches every phone and the office.
- `src/ops.ts`: every rule and calculation. Each change is one entry in a list, and headcount, stock, wages and cash are worked out from the records plus that list.
- `server/changes.js`: the shared list. Vite runs it with the app, so there is nothing else to start.
- `src/store.ts`: this device's copy of the list, what it still has to send, and its connection to the server.
- `src/settle.ts`: checks every change that arrives and settles clashes, the same way on every screen.
- `src/events.ts` and `src/Calendar.tsx`: every important date, worked out from the records.
- `src/photos.ts` and `src/SitePhotos.tsx`: real site photos, saved in the browser. To ship a photo with the app instead, put it in `public/sites` and set `photo` on the site in `src/data.ts`. Until a site has its own photo it shows a sample from the same folder, picked by kind of building. Those samples are AI-generated, not real sites.
- `src/geo.ts`: the coast, railway and main roads for the maps, from OpenStreetMap contributors (ODbL).
- `src/SiteMap.tsx`: the map in New site and on each site page. MapLibre loads [OpenFreeMap](https://openfreemap.org/) street tiles on demand. If street tiles or WebGL are unavailable, the app can still place a pin using the local roads in `src/geo.ts`. Directions opens Google Maps with the saved coordinates. Searching for a place sends the typed words to OpenStreetMap's [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) search, only when "Search" is pressed, and needs the internet.
- `src/People.tsx` and `src/Art.tsx`: the workers and other pictures, drawn in code so they work offline. The cement, steel and block pictures in `src/items` are computer-made samples, built into the app.

## Assumptions

- Suggested people are never taken from a site that would then be short. After that: own trade first, then nearest, then cheapest.
- Nobody is moved from a site that has not sent attendance.
- Travel pays ₹100 up to 30 minutes by train, ₹150 beyond. Someone covering a better-paid trade gets that trade's rate for the day.
- Someone already sent today can be sent on once that trip is over. The better rate is paid only once.
- Weekly wages are days worked times day rate. An absence today removes today's pay.
- The cash forecast runs to next Saturday, or to the last payment on the list, and counts every payday on the way. Coming weeks assume everyone works all six days. Money due the same day goes out before it comes in.
- A project's spending is last night's record plus today: pay for the people working there, travel, tempo trips, expenses and new bills. People waiting at the camp are paid by the company, not a project.
- A stopped site needs nobody and uses no material. Its people are still paid and can be sent elsewhere, and its finish moves by the days lost.
- A new site starts with no people and no material.
- A site's timeline takes past months from the records and draws the plan as a straight line from the start to today. Coming stages slip or gain in step with the likely finish, at the cost per percent so far. The sample months and their photos are made up.
- A new site can start without a pin. Tap the map, enter latitude and longitude, or paste a full Google Maps URL containing coordinates. Short links need to be expanded in Maps first. Pins sync through the same changes list as other updates.
- Station distances are approximate straight lines. Within 25 km of the line a pin sets the closest listed station for new trips. Farther away, the existing station stays in use and the app flags the estimate. The office overview shows the rail stops. The local map has detailed roads only near the nine stations.
- Replace the made-up site pins in `spot` and remove `sampleSpot` when loading real coordinates.
- Worker attendance divides total days attended by total working days across finished projects. It never changes suggestions. Replace `pastOf(id)` with actual project records and remove `samplePast` when loading real data. Omit `past` for a worker without a record.
- A project's likely finish assumes the rest goes at the pace achieved so far, compared with its plan.
- Stock is short when it runs out before the next truck. Sunday is off.
