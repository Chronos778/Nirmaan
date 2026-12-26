# Calls that tell workers where to come

**Report → Call the workers** lists everyone with a site, reads each of them their site and start time over the phone, and shows who pressed 1 (coming) or 2 (can't come). It then shows which trades are short and who is free at the camp.

Without the steps below it is practice only: no phone rings, and the answers are made up.

## Make real calls, for free

A Twilio free trial gives 75 minutes and can call 5 numbers you verify. No card is needed.

1. Sign up at [twilio.com](https://www.twilio.com/try-twilio) and choose **Limited trial**. Verify each phone in the Console.
2. Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/). It gives Twilio a temporary address to fetch the message from.
3. Run `npm run calls -- --init`. It makes `~/.nirmaan-whatsapp/calls.json`, outside this repo.
4. Fill in `accountSid`, `authToken` and `from` (the trial number on Twilio's voice page). In `phones`, put each worker's number in the app and their phone: `{ "1": "+91..." }`.
5. Run `npm run calls` and keep it open. Open the app from the same computer at `http://localhost:5173`.

Nobody is called until someone taps the button. Only the phones in `calls.json` can ever ring.

## How the plan is made

- A worker's next site is where they are at the end of today, the same rule that closes the day. Someone moved after the call shows as "Plan changed" until they are called again.
- Sunday is off, so a call on Saturday says Monday.
- If a site is still stopped that day, the call tells its workers to stay away.
- People at the camp have no site yet, so they aren't called. Neither is anyone on their last day.

## Limits

- Phone numbers are in the settings file, not in the company's records. Real answers last until this program stops, practice ones until the page is reloaded.
- Twilio calls India from a foreign number. For real use, choose an Indian provider and call only workers who have agreed to it.
