# WhatsApp site updates

In Nirmaan, open **Report → WhatsApp practice** on a phone or **Report a change → WhatsApp practice** in the office. Practice uses a snapshot of the current records. Confirming only changes that snapshot. Reset or close the chat to discard it. This works without Meta credentials.

## Try a conversation

Send one command per message. English, Hindi and Marathi keywords all work. Replies use the language assigned to the sender. An account assigned to one site can omit its name.

| Task | English | Hindi | Marathi |
| --- | --- | --- | --- |
| List commands | `help` | `मदद` | `मदत` |
| Get a daily summary | `summary` | `सारांश` | `सारांश` |
| Check progress and shortages | `status Virar` | `स्थिति विरार` | `स्थिती विरार` |
| Show names, worker IDs and marks | `attendance Virar` | `हाजिरी विरार` | `हजेरी विरार` |
| Mark a worker absent | `absent 1` | `अनुपस्थित १` | `गैरहजर १` |
| Mark a full or half day | `present 1` or `half 1` | `उपस्थित १` or `आधा १` | `हजर १` or `अर्धा १` |
| Submit the current roll for a pending site | `report Dahanu` | `जमा Dahanu` | `जमा Dahanu` |
| Record a delivery | `receive cement 50 Virar` | `प्राप्त सीमेंट ५० विरार` | `आले सिमेंट ५० विरार` |

Use cement bags, steel kilograms or individual blocks. Deliveries record stock only. Record expenses separately in the app. Review the exact site, worker or amount and send the requested code, for example `yes 4832`, within five minutes. Use `cancel` to abandon it. A new command, a restart or a change to the shared records invalidates the previous confirmation. If a reply goes missing, check the activity log before submitting again. The office can undo a confirmed entry there, where it shows the sender's name.

## Connect a test number

1. Use Node 22.13+ or Node 24 and install the project's development dependencies. Follow [Meta's Cloud API setup](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started/) to set up a test phone number and add the participating test recipients. Use a dedicated number with one messaging account and no linked payment method. Use sample records and consenting participants for a demo.
2. From the project root, run `npm run whatsapp -- --init`. This creates a private settings file at `~/.nirmaan-whatsapp/config.json` without overwriting existing settings. Keep it outside the repo. Use the generated `verifyToken` for webhook verification. Fill in `phoneId` with the numeric **phone number ID**, `appSecret` with the Meta app secret and `accessToken` with a token that has WhatsApp messaging permission. For `email` and `password`, give the bot its own Nirmaan account: in **Account → Supervisors and managers** invite an office manager named WhatsApp, and open that link in a private browser window. Never use your own account. To cut the bot off, remove it from the team. Replace temporary tokens when they expire.
3. Replace the placeholder under `contacts` with each allowed WhatsApp number, including country code, digits only. Use a short display name and an exact site ID from the records. The example below permits one supervisor to read and update Virar. Use a list such as `["virar", "saphale"]` for several sites, or `"*"` for a trusted manager who can read and update all of them. Check assignments after importing another dataset since site IDs can be reused. Unlisted numbers receive no reply.

```json
{
  "contacts": {
    "15550000001": { "name": "Virar supervisor", "site": "virar", "lang": "mr" }
  }
}
```

4. After checking the account has no payment method, set `noPaymentMethod` to `true`. This is your confirmation. The bot cannot inspect Meta billing. Keep `replyLimit` at or below the remaining free allowance.
5. Run `npm run whatsapp`. It reads and saves the company's live records online, so the app itself doesn't have to be running here. Restart the bot after changing settings. For an optional **Open WhatsApp** link in the practice screen, put only the public bot number in `.env.local` as `VITE_WHATSAPP_NUMBER=15550000002` and restart Vite. Never put tokens, secrets or contact lists in browser settings.
6. Give Meta an HTTPS webhook pointing **only** to the separate listener on port 8787. For a temporary demo, run `cloudflared tunnel --url http://127.0.0.1:8787` and append `/webhook` to the generated URL. Never tunnel the app or port 5173.
7. In [Meta's webhook settings](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint), enter that callback URL and the private verify token. Subscribe to `messages` and ensure the app is subscribed to the WhatsApp Business Account. From an allowed phone, send `help`, then `status Virar`. Keep the laptop, the bot and the tunnel running. [Quick Tunnel URLs](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) change when restarted.

To check the webhook before allowing any recipients, run `npm run whatsapp -- --listen-only` instead. This requires the app secret, phone ID and verify token. It validates Meta's webhook and discards messages without reading or changing app records or sending replies. Stop that process before starting the normal bot on the same port.

### Test on WhatsApp with sample records

Run `npm run whatsapp -- --demo` with the Meta settings and allowed contacts above. This mode requires no Nirmaan team login. It sends real replies marked as a demo, using the same free-use limits. Each approved number gets a separate copy of the sample data. Changes disappear on restart. Stop the demo before starting the regular bot with its own team login.

## Use OpenWA instead of Meta

[OpenWA](https://github.com/rmyndharis/OpenWA) links the bot to an ordinary WhatsApp account by QR code, as WhatsApp Web does. It needs no Meta developer account, token or tunnel.

**It is unofficial, and WhatsApp can restrict or ban the linked number for it.** Its makers say this risk is never zero. OpenWA also stores all of that account's messages on this laptop. Link a spare number with no private chats, never your own. For real use by a contractor, prefer the Meta setup above.

1. Outside the repo, clone OpenWA v0.42.0 into `~/.nirmaan-whatsapp/openwa`. There, run `npm ci` and `npm run build`. Set `OPENWA_SKIP_DASHBOARD_POSTINSTALL=1` first to leave out its dashboard, and `PUPPETEER_SKIP_DOWNLOAD=true` to use the Chrome you have.
2. Run `npm run openwa -- --init` here. In `~/.nirmaan-whatsapp/openwa.json`, fill in `contacts` as above and set `spareNumber` to `true` to confirm the number is a spare one.
3. In OpenWA's folder, copy `.env.minimal` to `.env` and add these lines. `API_MASTER_KEY` is the `apiKey` from `openwa.json`, and is only read on OpenWA's first start.

```
BIND_HOST=127.0.0.1
API_MASTER_KEY=
SSRF_ALLOWED_HOSTS=127.0.0.1
RESOLVE_LID_TO_PHONE=true
PUPPETEER_EXECUTABLE_PATH=C:/Program Files/Google/Chrome/Application/chrome.exe
```

4. Run `npm run start:prod` in OpenWA's folder, then `npm run openwa -- --demo` here for sample records, or `npm run openwa` for the live ones.
5. Open `http://127.0.0.1:8790/link` and scan the code with the spare number's WhatsApp, under **Linked devices**. Then send `help` to it from an approved number.

To stop using it, remove the device under **Linked devices** on the phone, then delete OpenWA's `data` folder.

## Use plain SMS instead

The same commands work by ordinary text message, for people without WhatsApp or mobile data. An Android phone with a SIM sends and receives the texts through the free [SMS Gateway](https://github.com/capcom6/android-sms-gateway) app. No Meta account is needed. Texts cost whatever the SIM's plan charges.

Use a spare phone with its own SIM. The app passes **every** text that SIM receives to this laptop, including bank codes. The bot ignores and never logs numbers that aren't in `contacts`, but a personal SIM should not be used.

1. On the phone, install `app-release.apk` from the project's [releases](https://github.com/capcom6/android-sms-gateway/releases) and allow it to send and receive SMS. Turn on **Cloud Server**, tap **Start Service** and choose **Sign Up**. It asks for no email. Turn off battery saving for the app and keep the phone charged and online.
2. Run `npm run sms -- --init`. Fill in `~/.nirmaan-whatsapp/sms.json`. `username` and `gatewayPassword` are on the app's home tab. `signingKey` is under **Settings → Webhooks → Signing Key**. `contacts`, `email` and `password` work as described above.
3. Run `cloudflared tunnel --url http://127.0.0.1:8788`. Put its address in `webhookUrl`, ending in `/sms`.
4. Run `npm run sms -- --demo` to try it on sample records, or `npm run sms` for the live ones. Each start gives the phone the current address. Text `help` to the phone's number from an approved one.

**Over a USB cable** there is no tunnel, sign-up or cloud server. Turn on USB debugging and **Local Server** in the app, then run `adb forward tcp:8789 tcp:8080` and `adb reverse tcp:8788 tcp:8788`. Set `gateway` to `http://127.0.0.1:8789` and `webhookUrl` to `http://127.0.0.1:8788/sms`. Run both adb commands again after unplugging.

Replies are cut to four texts, about 600 letters in English and 260 in Hindi or Marathi. `replyLimit` counts replies, not texts, over 32 days. Check the SIM's daily limit. In cloud mode the replies pass through the gateway's server. To avoid that, turn on **Local Server** instead and set `gateway` to the phone's address on the same Wi-Fi, such as `http://192.168.1.5:8080`, with the username and password shown for it.

## Free-use limits

The bot sends a single standard text reply to a fresh inbound direct text message from an approved phone number. There are no scheduled notifications, message templates, paid AI calls or broadcasts. Messages older than five minutes, invalid signatures and duplicate message IDs are ignored. Use an assigned supervisor or office contact for help.

[Meta's pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/) gives each business number 1,000 service replies per month at the time of writing. This bot caps attempts at 1,000 per rolling 32 days, counting failed attempts too. It stores hashed message IDs and attempt times in the private folder beside the config. At the limit it stops both replies and updates. Keep the ledger, use one host, and check Meta's allowance before connecting a number used elsewhere. This local counter cannot see usage by another app or a provider pricing change.

Run `npm test` to exercise real local HTTP webhooks and a stand-in for the company records with simulated Meta responses. No credentials or live messages are needed.
