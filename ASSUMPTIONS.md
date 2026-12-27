# How Nirmaan decides and counts

The records show what happened. Everything about today's choices or the coming weeks rests on the assumptions below. The fixed amounts are in `RULES` in `src/domain/data.ts`.

## Who gets sent where

The app suggests people for a site that is short. Nothing moves until someone confirms it.

It picks one person at a time, in this order:

1. Never someone whose leaving would make their own site short.
2. Their main trade before their second skill.
3. Whoever arrives first.
4. Whoever costs least.

It also follows these limits:

- A person can be moved only if they are present and either at the labour camp, already moved today, or at a site that has sent today's attendance.
- Nobody more than four hours' travel away is suggested.
- A suggested person must arrive before the site's deadline for that trade. Without a recorded deadline, the deadline is the end of the day.
- Shortages are listed with the most money at risk first. Deadlines and rupees at risk come with the records (the sample company has two deadlines, one with an amount). A company without them gets no money ranking.
- You can choose differently from the suggestion. The app shows what goes short before you confirm.
- Past attendance (days attended out of working days on finished projects) is shown beside a name but never decides who goes.

## Travel

- Between sites on the Virar to Dahanu line, travel time is the difference in minutes by local train.
- A site pinned more than 25 km from that line is worked out by road: a third longer than the straight line, at 35 km an hour. The labour camp has no pin, so it then counts as being near the company's biggest group of sites, and never less than 30 minutes away.
- Another 25 minutes are added to pack up and reach the station. All travel times are estimates.
- Travel pay per person is ₹100 up to 30 minutes and ₹150 up to two and a half hours. Longer journeys pay about ₹0.90 a minute, rounded to the nearest ₹50. Both fares can be changed in the app.
- Covering a better-paid trade earns that trade's rate for the day. The difference is paid once, even if the person is moved again.
- Someone already sent today finishes that trip before starting the next.

## Wages

- Wages are paid on Saturday: days worked this week times the day rate for the person's trade.
- A half day counts as half. An absence counts as nothing.
- Overtime is paid at 1.5 times the hourly rate, where the hourly rate is the day rate divided by 8. A day can have at most 12 overtime hours.
- Until the contractor sets their own, the daily rates are: mason ₹900, carpenter ₹900, plumber ₹900, bar bender ₹850, electrician ₹950, helper ₹600.
- A new rate applies to the whole of the current week.
- Anyone not marked is counted as present.
- People waiting at the camp are still paid. The company carries that cost, not a project.

## Will the money last

- The forecast starts from the bank balance, takes off today's travel, trips and expenses, and counts the payments on the list and every Saturday's wages.
- It runs to the Saturday after this one, or to the last payment on the list if that is later.
- Coming weeks assume everyone who is not leaving works six full days, with no overtime.
- When money goes out and comes in on the same day, it goes out first.
- Client money is expected on the date entered. Money due today counts in today's figure, but moves the bank overnight only if someone marks it received. The same applies to bills and "paid". Saturday's wages are assumed paid.
- The forecast does **not** guess future travel, tempo trips, material, repairs or new client payments. Only what is on the list is counted. Tax, provident fund, insurance and equipment are not calculated: add them as bills.
- When cash would run out, the app may suggest paying one bill after the next money arrives. It assumes the supplier agrees. It never suggests delaying wages.

- The History tab lists each expense, trip, bill, receipt and wage payment, with who entered it. It keeps the latest 2,000 lines from earlier days.
- A bill scanned from a photo is a machine's reading, so it only fills the form. A person checks it and saves. The photo is sent to Google's Gemini to be read, and the app does not keep it.
- The voice assistant and spoken attendance are also a machine's reading. Each thing said is shown first, with what it will change, and happens only after a person confirms it. A phone call needs a second tap. The recording or typed words, with the names of sites, workers, materials and listed payments, are sent to Google's Gemini. If Gemini does not answer, common commands are matched word by word and marked as such.

## Project cost and finish date

- Spent on a project is the record up to last night, plus today's wages for the people there, travel, tempo trips, expenses and its bills. Bills agreed for coming days are included in the total.
- Percent built is what someone reports. The app never guesses it.
- Planned percent moves in a straight line to 100% on the handover date.
- The likely finish assumes the rest goes at the pace achieved so far. Days lost to a stop are added. It is capped at three years ahead.
- The finishing cost assumes each remaining percent costs what each percent has cost so far.
- On a site's timeline, past months come from the records and the plan is a straight line from the start. Coming stages move earlier or later with the likely finish.
- A new site starts with no people and no material.
- A handed-over project counts as fully built. It asks for no workers or material, its people go back to the camp, and it is early or late by the day it was handed over.
- A project is marked red when the share of budget spent is more than 5 points ahead of the share built.

## Material

- Cement, steel and blocks are built in. A company can add its own materials and suppliers.
- Own day rates, travel fares and the tempo trip price can be changed in the app. Holidays listed are the ones kept across India, not state holidays, and festival dates can move with the moon.
- Attendance is filed when a day closes. A day nobody opened the app has no record until the office fills it in.
- An advance comes out of Saturday's wages. What the week doesn't cover is carried on.
- A site is short when its stock will not last until the next truck. Sunday is not a working day.
- When a material first arrives at a site without a stated daily use, the app assumes it lasts six working days.
- A truck adds nothing until someone records what arrived.
- Stock is taken only from the nearest site, by travel time and within four hours, that has sent attendance and can spare the whole shortage. The trip costs a flat ₹1,200 and arrives the same day.

## Stopped sites and days

- A stopped site needs nobody and uses no material. Its people are still paid and can be sent elsewhere.
- Sunday is off. The day closes when someone first opens the app on a new working day, India time.
- A day nobody opened the app counts no work, pay or material.
- Public holidays appear on the calendar but do not change wages or forecasts.

## What is made up

The sample company is for trying the app, not real data: its people, sites, budgets, bank balance, payments, deadlines, past months, attendance history and map pins. Sample site photos are AI-generated. To load real records, replace the sample pins (`spot`, `sampleSpot`) and the sample attendance history (`pastOf`, `samplePast`) in `src/domain/sample.ts`.
