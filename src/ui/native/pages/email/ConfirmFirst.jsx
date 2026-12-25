import React from 'react';
import {Link} from '@tanstack/react-router';

/** Connecting a mailbox ends with proof of who you are. Who cannot give it yet hears so before any work at the mail provider. */
export default function ConfirmFirst() {
 return <div className="alert alert-warning" role="status">
  <p><strong>Do this first: make sure that you can confirm it is you.</strong> HappyToHelp asks for that before it connects a mailbox. You have no password here yet, and this installation cannot email you a sign-in link, so the last step would stop.</p>
  <p>Ask whoever installed HappyToHelp to turn on <a href="/docs/email#send-only-the-owners-sign-in-link">the owner’s sign-in link</a>. Then set a password under <Link to="/users/profile">Profile, Security</Link>, and come back here before you begin at Google or Microsoft.</p>
 </div>;
}
