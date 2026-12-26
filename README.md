# Nirmaan

Helps a construction contractor put the right people, material and money at each site, and shows what a change does to everything else before it is confirmed. Built for PS-03.

## Run it

```
npm install
npm run dev
```

- `http://localhost:5173` is the app.
- Contractors and office managers get the wide view on a computer and the phone view on a phone. They can switch in the account menu, and `http://localhost:5173/#office` always opens the wide view. Supervisors always get the phone view.
- `npm run phone` also lets phones on the same wifi open it. Use the "Network" address it prints. If a phone can't reach it, allow Node through the Windows firewall, or put everyone on one phone's hotspot: some venue wifi keeps devices apart.
- `npm test` checks the rules behind the numbers.
- **Report → WhatsApp practice** opens a practice chat. For real WhatsApp messages or plain SMS, follow the [setup guide](server/whatsapp/README.md).
- **Report → Call the workers** tells everyone by phone where to come on the next working day. Without setup it is practice only. For real calls, follow the [calls guide](server/calls/README.md).
- `npm run build` makes the site in `dist`. Any static host works. There is no server of our own to run.

- `npm run demo` runs the whole app on this computer with made-up companies and logins, with no Supabase needed. `npm run test:db` tries the database rules.
- Workers can be imported from a CSV file (Workers, then Import CSV). Examples are in `demo-csv`.

## Accounts

- **Contractor**: signs up with an email, confirms it, then names the company. Sees and changes everything, and runs the team.
- **Office manager**: sees and changes everything except the team.
- **Site supervisor**: sees only their own sites. Marks attendance and reports material, progress and problems. The server never sends them budgets, bills, the bank balance or spending.
- Supervisors and managers are optional: a contractor can run everything alone. Workers never use the app. To let someone in, the contractor sends them a link from Account, then Supervisors and managers. It works once, for a week.
- Every phone and the office see a change within a second or two, with who made it and when. A phone that loses signal keeps working and sends its changes when the signal is back. It can't open the app afresh until then.
- If two people send the same worker to different places, the first to arrive wins and the other is told.
- The day closes by itself. The first person to open the app on a new working day (India time) turns yesterday's changes into records: wages, stock used, progress and payments. Sunday belongs to Saturday. Days when nobody opened the app cost nothing and use nothing. On a day it was opened, workers nobody marked count as present.

## The backend

Supabase holds the accounts, records and photos. The app points at the live project unless `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` say otherwise. The key in `src/cloud.ts` is the publishable one and is safe to share.

- `supabase/migrations`: the tables, who may do what, and the functions the app calls.
- `supabase/source`: the two edge functions. `join` makes an account from a code. `open-day` closes yesterday with the same rules the app uses. After changing them, or `src/ops.ts`, `src/settle.ts`, `src/day.ts` or `src/data.ts`, run `npm run functions` and deploy again.
- To work without touching the live project, start Docker, run `npx supabase start`, then `npm run dev:local`. Emails land at `http://127.0.0.1:54324`.
- `npm run test:access` signs up made-up people on that local copy and tries everything they shouldn't be able to do.

Before real customers use it, set these in the Supabase dashboard:

1. Authentication, URL Configuration: the Site URL and redirect URL of the deployed app. Links in emails go there.
2. Authentication, Emails, SMTP: your own email service. The built-in one only reaches members of the Supabase organisation, a few emails an hour.
3. Authentication, Sign In / Providers, Email: minimum password length 8.

## Where things are

- `src/data.ts`: the shape of a contractor's records, and the set that is open now. `src/sample.ts` is the made-up company offered at setup.
- `src/Gate.tsx`: signing in, joining and setting up. `src/Team.tsx`: the team and your account.
- `src/ops.ts`: every rule and calculation. Each change is one entry in a list, and headcount, stock, wages and cash are worked out from the records plus that list.
- `src/cloud.ts`: the connection to Supabase.
- `src/day.ts`: closing a day and opening the next.
- `src/store.ts`: this device's copy of the list, what it still has to send, and what the server refused.
- `src/settle.ts`: checks every change that arrives and settles clashes, the same way on every screen.
- `src/events.ts` and `src/Calendar.tsx`: every important date, worked out from the records.
- `src/photos.ts` and `src/SitePhotos.tsx`: real site photos, kept in a private Supabase bucket for the company. On a site's timeline the owner and managers can add photos to a past month. Until a site has its own photo it shows a sample from the same folder, picked by kind of building. Those samples are AI-generated, not real sites.
- `src/geo.ts`: the coast, railway and main roads for the maps, from OpenStreetMap contributors (ODbL).
- `src/SiteMap.tsx`: the map in New site and on each site page. MapLibre loads [OpenFreeMap](https://openfreemap.org/) street tiles on demand. If street tiles or WebGL are unavailable, the app can still place a pin using the local roads in `src/geo.ts`. Directions opens Google Maps with the saved coordinates. Searching for a place sends the words, as they are typed, to [Photon](https://photon.komoot.io/), a free OpenStreetMap search run by komoot, and needs the internet.
- `src/People.tsx` and `src/Art.tsx`: the workers and other pictures, drawn in code so they work offline. The cement, steel and block pictures in `src/items` are computer-made samples, built into the app.

## Assumptions

How the app picks workers and works out wages, cash, project cost, finish dates and material: [ASSUMPTIONS.md](ASSUMPTIONS.md).

- A new site can start without a pin. Tap the map, enter latitude and longitude, or paste a full Google Maps URL containing coordinates. Short links need to be expanded in Maps first. Pins sync through the same changes list as other updates.
- Station distances are approximate straight lines. Within 25 km of the line a pin sets the closest listed station for new trips. Farther away, the existing station stays in use and the app flags the estimate. The office overview shows the rail stops. The local map has detailed roads only near the nine stations.
