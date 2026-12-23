# Connected applications

A connected application is another app or agent you run that may read some of a
HappyToHelp workspace, but only after a person in that workspace approves it.
There are two today: [your own agent, drafting replies](#let-your-own-agent-draft-replies),
and **Slate**, the open-source team wiki made alongside
HappyToHelp ([github.com/just-every/run-slate](https://github.com/just-every/run-slate)).
Connected, a specialist can start an investigation from a conversation, Slate
reads that conversation and your help articles, and it can correct an outdated
help article. Customer replies always stay in HappyToHelp: Slate never answers a
customer.

You do not need either to use HappyToHelp.

## Let your own agent draft replies

Your own agent (Claude, Codex or another that can make web requests) can read each
waiting question and leave a reply in the conversation's reply box for you to send.
It cannot send anything. This needs no Run Edit Run Business and no email. The
workspace owner does steps 1, 2 and 4 in a browser; the agent does the rest.

An agent that speaks MCP is quicker to let in with a key, and can look at more than one
question: see [Let your own agent in with a key](AGENT-DOOR.md#let-your-own-agent-in-with-a-key).

1. **Say what agents may do.** Open `/agents` on your HappyToHelp address, open
   **Edit policy document**, replace the text with this and choose **Save policy
   document**. It lets an agent read a waiting question and save a draft, and blocks
   everything else. If you already have a policy, keep it: it needs an answer for
   `standard` and `sensitive`.

   ```json
   {
     "schema": "rer-agent-policy/1",
     "catalogue": "rer-agent-classes/1",
     "rules": [
       {"id": "drafts", "class": "standard", "do": "autonomous"},
       {"id": "read-customers", "class": "sensitive", "do": "autonomous"},
       {"id": "nothing-else", "class": "*", "do": "blocked"}
     ],
     "spend": {"none": true}
   }
   ```

2. **Register the agent.** Under **Settings → Advanced → Connected applications**,
   fill in **Registered applications** and choose **Register client**:

   | Field | Value |
   |---|---|
   | **Client identifier** | `my-agent` |
   | **Application origin** | `http://127.0.0.1:8765` |
   | **Exact callback URL** | `http://127.0.0.1:8765/callback` |
   | **Allow loopback development** | on |

   HappyToHelp may ask for your password again. Nothing has to run at that address: it
   is where the browser goes after you approve. The workspace ID the agent needs next is
   in this page's own address, after `account_id=`.

3. **The agent makes the approval link.** With its own two values on the first line:

   ```sh
   umask 077; export HELP=https://support.example.com WORKSPACE=your-workspace-id
   openssl rand -hex 32 > verifier
   CHALLENGE=$(printf %s "$(cat verifier)" | openssl dgst -sha256 -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')
   echo "$HELP/delegation/authorize?response_type=code&client_id=my-agent&account_id=$WORKSPACE&redirect_uri=http%3A%2F%2F127.0.0.1%3A8765%2Fcallback&scope=support.drafts.write&targets=%5B%22projects%2F$WORKSPACE%2Fspecialist-drafts%2Fnext%22%5D&state=$(openssl rand -hex 8)&code_challenge_method=S256&code_challenge=$CHALLENGE"
   ```

4. **Approve it.** The person who will send the replies opens that link while signed
   in and chooses **Allow selected access**. Drafts appear in that person's reply box
   only. The browser then shows a page that cannot be opened, at
   `http://127.0.0.1:8765/callback?code=…`. Copy that whole address and give it to
   the agent. The code in it works once, for ten minutes.

5. **The agent exchanges the code for its key**, which it keeps in a private file:

   ```sh
   CODE=the-code-from-the-address
   curl -sS "$HELP/api/delegation/v1/token" -d grant_type=authorization_code -d client_id=my-agent \
     --data-urlencode redirect_uri=http://127.0.0.1:8765/callback \
     --data-urlencode "code=$CODE" --data-urlencode "code_verifier=$(cat verifier)" > token.json
   ```

   `access_token` in `token.json` is the key. It lasts 30 days; repeat steps 3 to 5 for
   a new one. **Revoke** under **Access you have granted** ends it at once, and so does
   moving HappyToHelp to another address.

6. **The agent answers what is waiting.** All three calls are a `POST` to `/mcp`:

   ```sh
   call() { # call METHOD NAME-OR-URI PARAMS
     printf 'header = "Authorization: Bearer %s"\n' "$(sed -E 's/.*"access_token":"([^"]+)".*/\1/' token.json)" |
     curl -sS -K - "$HELP/mcp" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
       -H 'MCP-Protocol-Version: 2025-11-25' -H "Mcp-Method: $1" -H "Mcp-Name: $2" \
       --data-binary "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$1\",\"params\":$3}"
   }
   call resources/read happytohelp://specialist-drafts/next '{"uri":"happytohelp://specialist-drafts/next"}'
   call tools/call happytohelp.drafts.context '{"name":"happytohelp.drafts.context","arguments":{"wake_key":"KEY"}}'
   call tools/call happytohelp.drafts.write '{"name":"happytohelp.drafts.write","arguments":{"idempotency_key":"KEY","content":"The reply"}}'
   ```

   The first lists the questions nobody has answered, each with a `wake_key`. The
   second returns the conversation and the help articles, saved replies and earlier
   answers closest to it. The third saves the reply; `persisted_draft_delta` is `1`
   when it was saved and `0` when a person had already opened the reply box or the
   customer had written again. Every answer is described under
   [Installer-issued specialist drafts](AGENT-DOOR.md#installer-issued-specialist-drafts).

7. **Read it and send it.** Open the conversation in **Inbox**; a new question is under
   **Unassigned**. The draft is in the reply box: change it if you like and press **Send**.

This covers what your agent writes. Two things can still reach a visitor without you: the
[away message](away.md), if you use one, and HappyToHelp's own assistant, once the
installation has a key from an AI provider and **AI replies** under **Settings → AI →
Responder defaults** says **Send automatically**.

HappyToHelp does not start your agent when a customer writes. Have the agent repeat the
first call on a timer.

## Connect Slate

1. In HappyToHelp, open **Settings → Advanced → Connected applications** for the
   workspace. Owners and admins can register applications.
2. Check the workspace name in the Slate instructions, then open
   **Developer values** and select **Copy**. Paste the three values into Slate's
   settings:

   ```sh
   HAPPYTOHELP_DELEGATION_ORIGIN=https://support.example.com
   HAPPYTOHELP_DELEGATION_ACCOUNT_ID=your-workspace-id
   HAPPYTOHELP_DELEGATION_CLIENT_ID=slate
   ```

   `HAPPYTOHELP_DELEGATION_ORIGIN` is your HappyToHelp address and
   `HAPPYTOHELP_DELEGATION_ACCOUNT_ID` is the exact workspace ID from
   **Developer values**. On your own computer these go in Slate's `.dev.vars` with a `SLATE_` prefix
   (`SLATE_HAPPYTOHELP_DELEGATION_ORIGIN=…`).
3. Register Slate under **Registered applications** with the fields below and
   choose **Register client**.
4. In Slate, start the connection. HappyToHelp opens **Connect to Slate**, which
   lists the records Slate asks for and what it may do with them. Choose
   **Allow selected access**, or **Cancel**.

Access lasts 30 days. It is listed under **Access you have granted**, where
**Revoke** stops it immediately.

## The fields

| Field | What it is | Example |
|---|---|---|
| **Client identifier** | A short name you choose for the application. Slate's `HAPPYTOHELP_DELEGATION_CLIENT_ID` must be the same. | `slate` |
| **Application origin** | The address of the application, for Slate the one you open it at, with nothing after the host. | `https://wiki.example.com` |
| **Exact callback URL** | The page HappyToHelp sends you back to after you approve, so Slate learns it may connect. It must be on the address above and match Slate's own setting character for character. For Slate it is the Slate address followed by `/api/connectors/oauth/happytohelp/callback`. | `https://wiki.example.com/api/connectors/oauth/happytohelp/callback` |
| **Allow loopback development** | Accepts plain `http://` addresses on `localhost` and `127.0.0.1`, for trying Slate on the same computer with `rer dev`. Leave it off for a Slate on the internet, which must use `https://`. | `http://127.0.0.1:8787` |

A registered callback address cannot be edited: register the application again
under a new identifier if it changes.

## What an application may read and change

The approval screen lists the exact conversations and articles a request
covers. The permissions an application can ask for are:

| Permission | Lets the application |
|---|---|
| Read support conversations | read the selected conversations |
| Read help articles | read the selected help articles |
| Edit help articles | change the selected articles |
| Publish help articles | publish those changes |
| Draft replies (`support.drafts.write`) | read one waiting conversation at a time and leave an unsent reply for the person who approved it |

No connected application can send support replies, change customer accounts or
turn on sign-in services. Owners, admins and agents of the workspace can approve
a request; each approval covers only what it lists.
