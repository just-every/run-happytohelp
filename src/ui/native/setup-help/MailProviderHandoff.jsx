import React from 'react';
import DeveloperHandoff from './DeveloperHandoff';

/** What Google asks for before a mailbox can be read. The guide has each step; nothing here could send. */
const READING_GOOGLE = `1. In your company’s Google Cloud, create a project, enable the Gmail API, and set up the app under Google Auth platform with the audience Internal.
2. Under Clients, create a client of type Web application. Its authorized redirect URI is the online installation’s origin followed by /api/management/mailboxes/oauth/gmail/callback. Download its JSON file at once: Google shows the secret only then.
3. Save the client ID and secret as GOOGLE_MAIL_CLIENT_ID and GOOGLE_MAIL_CLIENT_SECRET, private installation inputs. Retain INTEGRATION_ENCRYPTION_KEY. Never email these secrets.
4. Reload Settings → Email, choose Add mailbox → Google Gmail → Read only, then authorize the mailbox. Google asks for permission to read and nothing more.
Every step is on one page: /docs/gmail-read-only on the online installation.`;

/** What Microsoft asks for before a mailbox can be read, and nothing that could send from it. */
const READING = `1. In the Microsoft Entra admin center, open Entra ID → App registrations → New registration. Register an app of your own only for this reading, for multiple Entra ID tenants, with the platform Web. Its redirect URI is the online installation’s origin followed by /api/management/mailboxes/oauth/microsoft/callback.
2. Under API permissions, add these Microsoft Graph delegated permissions: Mail.Read, User.Read and offline_access. For a shared mailbox add Mail.Read.Shared. Do not add Mail.Send: HappyToHelp refuses a sign-in that could send.
3. Have a Microsoft 365 administrator choose Grant admin consent there. Microsoft’s own default setting does not let other people agree to an app that reads mail.
4. Create a client secret and note when it expires. Save the application ID and the secret’s value as MICROSOFT_MAIL_CLIENT_ID and MICROSOFT_MAIL_CLIENT_SECRET, private installation inputs. Retain INTEGRATION_ENCRYPTION_KEY. Never email these secrets.
5. Reload Settings → Email, choose Read a mailbox you still answer from → Sign in with Microsoft instead, then authorize the mailbox. Microsoft 365 takes no password and no app password for this.`;

export default function MailProviderHandoff({provider,reading=false}) {
 const google = provider === 'gmail', name = google ? 'Google' : 'Microsoft';
 const steps = google ? reading ? READING_GOOGLE : `1. In Google Cloud, enable Gmail API. Configure the Google Auth Platform consent screen and the intended mailbox test users where needed.
2. Add gmail.readonly, gmail.send and gmail.settings.basic scopes. Create an OAuth client of type Web application. Register the online installation’s origin followed by /api/management/mailboxes/oauth/gmail/callback as its authorized redirect URI.
3. Save GOOGLE_MAIL_CLIENT_ID and GOOGLE_MAIL_CLIENT_SECRET as private installation inputs. Retain INTEGRATION_ENCRYPTION_KEY. Follow the installation-settings section of the email guide to install them. Never email these secrets.
4. Complete Google’s applicable verification and publishing requirements. Reload Settings → Email, choose Add mailbox → Google Gmail, then authorize the intended account.` : reading ? READING : `1. In Microsoft Entra, register a Web application for organizational and personal accounts. Register the online installation’s origin followed by /api/management/mailboxes/oauth/microsoft/callback as its redirect URI.
2. Add delegated User.Read, Mail.Read, Mail.Send and offline_access permissions; obtain administrator consent if required.
3. Save MICROSOFT_MAIL_CLIENT_ID and MICROSOFT_MAIL_CLIENT_SECRET as private installation inputs. Retain INTEGRATION_ENCRYPTION_KEY. Follow the email guide to install them. Never email these secrets.
4. Reload Settings → Email, choose Add mailbox → Microsoft 365, then authorize the intended account.`;
 const guide = reading ? google ? '/docs/gmail-read-only' : '/docs/moving-in#microsoft-365' : `/docs/email#${google ? 'google-gmail-setup' : 'microsoft-365-setup'}`;
 return <DeveloperHandoff what={`A technical person connects your ${name} email service first.`} unlocks="Then you can choose and authorize your support mailbox." subject={`Connect ${name} email to HappyToHelp`} steps={steps}>
  <pre tabIndex={0}>{steps}</pre><p><a href={guide}>Complete {name} setup guide</a></p>
 </DeveloperHandoff>;
}
