# Read a Gmail mailbox, without sending

You go on answering customers in Gmail. HappyToHelp reads the mailbox, shows who still
waits, and its agent prepares answers. It asks Google for one permission,
`gmail.readonly`, so it cannot send, archive, star or change anything there.

This way is for a company with **Google Workspace**. For a plain `@gmail.com` address,
Google ends the sign-in of such an app after seven days, unless the app passes Google's
review. Use [an app password](moving-in.md#work-beside-a-mailbox-that-is-still-in-use)
there. It needs less work, but it opens the whole mailbox, not only reading.

You need three things:

- A person who may create a project in your company's Google Cloud. A Workspace admin usually may.
- The sign-in of the mailbox itself, such as the one behind your support address.
- An owner or admin of the HappyToHelp workspace.

In the steps below, `<address>` is where you open HappyToHelp, such as
`https://support.your-company.com`.

## 1. Check that you can confirm it is you

HappyToHelp asks for proof that it is you before it connects a mailbox: your password, or a
sign-in link by email. If it could take neither from you, **Settings → Email → Mailboxes →
Add mailbox** says **Do this first**. Before you go to Google, then either
[set a password with the one-time link](account-security.md#signing-in-when-the-installation-sends-no-email),
which needs no email, or turn on
[the owner's sign-in link](email.md#send-only-the-owners-sign-in-link).

An agent can look for you: `<address>/api/identity/sign-in-options` answers
`"mailMode":"remote"` when a sign-in link can be sent.

## 2. Make the app at Google

Sign in to the [Google Cloud console](https://console.cloud.google.com/) with your work
account, not with the shared mailbox.

1. **Project.** Open **IAM & Admin → Create a Project**. Name it, for example,
   "HappyToHelp mail", choose your company as the organization, and create it. Choose
   the new project at the top of the page.
2. **Gmail API.** Open **APIs & Services → Library**, find **Gmail API** and choose **Enable**.
3. **Your app.** Open **Google Auth platform → Branding** and choose **Get started**. Give the
   app a name and your support address. Under **Audience**, choose **Internal**: only
   people in your company can then use it, and Google asks for no review. Give a contact
   address, agree to Google's policy, and choose **Create**. If you cannot choose
   **Internal**, the project is not in your company's organization.
4. **Client.** Open **Google Auth platform → Clients → Create client**. The application type
   is **Web application**. Under **Authorized redirect URIs**, not under JavaScript
   origins, choose **Add URI** and enter exactly this, with your own address and no slash at the end:

   ```text
   <address>/api/management/mailboxes/oauth/gmail/callback
   ```

   Choose **Create**.
5. **Client ID and client secret.** Download the JSON file in the window that opens, before you close
   it. Google shows the secret only this once.

You add no permission under **Data Access**. An internal app does not need it, and
HappyToHelp asks for reading only when you connect.

## 3. Give HappyToHelp the client ID and secret

This step is for the person, or the agent, who deploys HappyToHelp. Hand the file over on
the computer it deploys from, never by email or chat.

Take `client_id` and `client_secret` from the file, and add them to your private `--env-file`:

```text
GOOGLE_MAIL_CLIENT_ID=<client_id>
GOOGLE_MAIL_CLIENT_SECRET=<client_secret>
```

Then run this in the folder HappyToHelp was deployed from:

```sh
rer deploy --environment production --env-file <file> --set-secret GOOGLE_MAIL_CLIENT_ID,GOOGLE_MAIL_CLIENT_SECRET
```

It turns no sending on. Keep both lines in the private file for later deploys, and delete the
downloaded file. Do not type the values into Cloudflare's dashboard.

## 4. Connect the mailbox

1. In HappyToHelp, open **Settings → Email**. Under **Mailboxes**, choose **Add mailbox**.
2. For **Connection**, choose **Google Gmail**.
3. For **Mode**, choose **Read only: you keep answering there**.
4. Give it a **Mailbox name** and choose **Authorize mailbox**. If you see **A technical
   person connects your Google email service first** instead, step 3 is not done yet, or the
   page has to be reloaded.
5. If you see **Confirm it's you**, enter your password, or choose **Email me a sign-in link**,
   open the link in this same browser, come back and choose **Continue**. You do not see it when
   you confirmed it in the last 15 minutes.
6. Google opens. Choose **the shared mailbox's account**, not your own. Google should ask for
   one thing: to view your email messages and settings. Does it ask to send or to change
   anything? Then cancel. Otherwise allow it, within ten minutes.

You come back to HappyToHelp, which says that the mailbox is connected. It reads the
conversations in the Inbox from the last 30 days, and looks again every five minutes. **Read
now** looks at once.
[What it reads, who waits and what clears it](moving-in.md#work-beside-a-mailbox-that-is-still-in-use)
is the same for every mailbox that is only read.

## If Google stops you

| What you see | What to do |
| --- | --- |
| An administrator has blocked the app | A Workspace admin opens the [Admin console](https://admin.google.com/), **Security → Access and data control → API controls → Settings → Internal apps**, turns on **Trust internal apps** and saves. Google says that this can take up to 24 hours. |
| `redirect_uri_mismatch` | The address you gave the client is not exactly this installation's. Correct it at Google. A change can take from five minutes to a few hours. |
| The app is only for people in its organization | You chose an account outside your company. Choose the shared mailbox. |
| Later, in HappyToHelp: **The mailbox no longer accepts the sign-in** | Choose **Connect again** and sign in as the same mailbox. |

Google deletes a client that nobody used for six months, and writes to you 30 days before.

## Take it away

Open the mailbox in **Settings → Email** and choose **Disconnect mailbox**. HappyToHelp stops
reading and deletes its access. Then sign in to Google as the mailbox, open
[your connections](https://myaccount.google.com/linkedapps), choose the app and remove its
access. What was read stays in HappyToHelp.

_The Google steps follow Google's own help pages as they were on 25 December 2026. They were not
tried with a real Google account. If a page at Google looks different, go by the page._
