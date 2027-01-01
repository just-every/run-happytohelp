/** Choices belong to a particular rendered request. Editing clears that choice
 * immediately. Only the new card returned by the server can be selected again. */
export const togetherScript=`
const form = document.querySelector('[data-together]');
if (form && form.querySelector('[data-send]')) {
  const boxes = () => [...form.querySelectorAll('[data-mail]')], send = form.querySelector('[data-send]');
  const every = form.querySelector('[data-every]'), fresh = form.querySelector('[data-every-fresh]');
  const open = () => boxes().filter(box => !box.disabled), ticked = () => open().filter(box => box.checked);
  const local = () => open().filter(box => !box.closest('[data-fresh]'));
  const today = () => new Date().toISOString().slice(0, 10);
  let reviewedOn = today();
  const originals = () => open().filter(box => box.dataset.freshOriginal === today());
  const allChecked = group => group.every(box => box.checked);
  const summary = form.querySelector('[data-selected]'), outcomes = new Map();
  const selected = () => {
    if (!summary || busy) return;
    const list = summary.querySelector('ul');
    list.replaceChildren();
    outcomes.clear();
    summary.hidden = !ticked().length;
    for (const box of ticked()) {
      const card = box.closest('li'), row = document.createElement('li');
      const line = (text, cls) => {
        const p = document.createElement('p');
        p.className = cls;
        p.textContent = text;
        row.append(p);
        return p;
      };
      row.setAttribute('data-approval-summary', '');
      const heading = card.querySelector('h2');
      line(heading ? heading.textContent + ' · ' + card.querySelector('[data-to]').textContent : box.parentElement.innerText, 'row-title');
      const date = card.querySelector('[data-proposed]');
      if (date) line(date.textContent, 'meta');
      line(card.querySelector(heading ? '[data-reply]' : '.words').textContent, 'words');
      const check = card.querySelector('[data-recheck]');
      if (check) line(check.querySelector('strong').textContent, 'notice');
      for (const choice of card.querySelectorAll('[data-plan] > *')) line(choice.textContent, 'state');
      outcomes.set(box, line('', 'row-title'));
      list.append(row);
    }
  };
  let busy = false;
  const count = () => {
    selected();
    const many = ticked().length, here = local();
    send.textContent = fresh ? (many ? 'Send ' + many + (many === 1 ? ' selected reply' : ' selected replies') : 'Send selected replies')
      : many === 1 ? 'Send the 1 ticked mail' : 'Send the ' + many + ' ticked mails';
    send.disabled = busy || !many || !!form.querySelector('[data-editor]:not([hidden])');
    every.textContent = fresh && here.length === 1 ? (here[0].checked ? 'Untick' : 'Tick') + ' 1 local mail'
      : (allChecked(here) ? 'Untick all' : 'Tick all ' + here.length) + (fresh ? ' local mails' : '');
    every.hidden = !here.length;
    every.disabled = busy;
    if (fresh) {
      const group = originals(), n = group.length;
      fresh.textContent = (allChecked(group) ? 'Deselect ' : 'Select ') + (n === 1 ? '1 unedited help desk reply' : 'all ' + n + ' unedited help desk replies');
      fresh.hidden = !n;
      fresh.disabled = busy;
    }
  };
  const lock = value => {
    busy = value;
    for (const control of form.querySelectorAll('[data-fresh]:not([data-closed]) button')) control.disabled = value;
    count();
  };
  const post = async (url, body) => {
    const r = await fetch(url, {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    return {ok: r.ok, result: await r.json()};
  };
  const path = box => '/agents/api/approvals/' + encodeURIComponent(box.value);
  window.addEventListener('pageshow', () => {
    for (const box of boxes()) if (box.closest('[data-fresh]')) box.checked = false;
    count();
  });
  form.addEventListener('change', count);
  const toggle = group => {
    const to = !allChecked(group);
    for (const box of group) box.checked = to;
    count();
  };
  every.addEventListener('click', () => toggle(local()));
  fresh?.addEventListener('click', () => toggle(originals()));
  form.addEventListener('click', async event => {
    const button = event.target.closest('button'), card = button?.closest('[data-fresh]');
    if (!card || busy) return;
    const box = card.querySelector('[data-mail]'), field = card.querySelector('[data-content]'), said = card.querySelector('[role=status]');
    const editing = value => {
      box.checked = false;
      box.disabled = value;
      card.querySelector('[data-editor]').hidden = !value;
      card.querySelector('[data-choices]').hidden = card.querySelector('[data-preview]').hidden = value;
      said.textContent = '';
      count();
    };
    if (button.hasAttribute('data-edit')) {
      editing(true);
      field.value = card.querySelector('[data-reply]').textContent;
      for (const input of card.querySelectorAll('[data-by], [data-what]')) input.value = input.defaultValue;
      const choice = card.querySelector('[data-then]');
      if (choice) choice.value = choice.querySelector('[selected]').value;
      field.focus();
      return;
    }
    if (button.hasAttribute('data-cancel')) { editing(false); box.focus(); return; }
    const save = button.hasAttribute('data-save'), proof = JSON.parse(box.dataset.mail);
    const then = card.querySelector('[data-then]')?.value ?? 'unchanged';
    const what = card.querySelector('[data-what]').value.trim(), by = card.querySelector('[data-by]').value || null;
    if (save && !field.value.trim()) { said.textContent = 'Write the reply or press Cancel.'; field.focus(); return; }
    if (save && field.value.trim().length > 20000) { said.textContent = 'Shorten the reply to 20,000 characters.'; field.focus(); return; }
    if (save && (what || by) && (what.length < 3 || what.length > 300 || what.includes('\\n'))) {
      said.textContent = 'Use one line of 3 to 300 characters or clear both reminder fields.'; card.querySelector('[data-what]').focus(); return;
    }
    lock(true);
    box.checked = false;
    box.disabled = true;
    said.textContent = save ? 'Saving…' : 'Declining…';
    try {
      const {ok, result} = save ? await post('/agents/together', {...proof, id: box.value, content: field.value, then, owed: what ? {what, by} : null})
        : await post(path(box) + '/reject', proof);
      if (ok && save && result.card) {
        const template = document.createElement('template');
        template.innerHTML = result.card;
        const next = template.content.firstElementChild;
        if (zone) for (const stamp of next.querySelectorAll('time')) stamp.textContent = new Date(stamp.dateTime).toLocaleString(undefined, {weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
        card.replaceWith(next);
        const note = next.querySelector('[role=status]');
        note.textContent = 'Revision saved. Nothing sent.';
        next.querySelector('[data-reply]').scrollIntoView({block: 'center'});
        note.focus({preventScroll:true});
        return;
      }
      if (!save && ok && result.approval?.state === 'rejected') {
        said.textContent = 'Declined. Nothing sent.';
        card.querySelector('[data-choices]').hidden = true;
        said.focus();
        return;
      }
      if (save && ['unchanged', 'invalid_arguments', 'revision_not_saved', 'rate_limited'].includes(result.code)) {
        said.textContent = result.code === 'unchanged' ? 'Change the reply, status or reminder, or press Cancel.' :
          'Could not save. Nothing sent. Keep your changes and check the original request.';
        said.focus();
        return;
      }
      said.textContent = 'The request may have changed. Keep your words and check the request before continuing.';
    } catch { said.textContent = 'Could not confirm the change. Check the request before continuing.'; }
    finally { lock(false); }
    card.querySelector('[data-choices]').hidden = true;
    card.dataset.closed = '';
    for (const b of card.querySelectorAll('button')) b.disabled = true;
    said.focus();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || send.disabled) return;
    const chosen = ticked(), left = open().length - chosen.length;
    const deskReplies = chosen.filter(box => box.closest('[data-fresh]'));
    if (deskReplies.length && reviewedOn !== today()) {
      reviewedOn = today();
      for (const box of deskReplies) box.checked = false;
      count();
      status.textContent = 'The UTC date changed. Nothing sent. Check the dates and terms again, then choose each help desk reply individually.';
      status.focus();
      return;
    }
    lock(true);
    if (summary) {
      summary.querySelector('h2').textContent = 'Your selected replies';
      for (const note of summary.querySelectorAll('.notice')) note.remove();
    }
    for (const box of boxes()) box.disabled = true;
    let approved = 0, unknown = 0;
    for (const [at, box] of chosen.entries()) {
      status.textContent = 'Sending ' + (at + 1) + ' of ' + chosen.length + '. Keep this page open.';
      const said = document.getElementById('said-' + box.value);
      let done = false, lost = false, why = '', receipt;
      try {
        const {seen, ...body} = JSON.parse(box.dataset.mail);
        const {ok, result: answer} = await post(path(box) + '/approve' + (seen === undefined ? '' : '?seen=' + encodeURIComponent(seen)), body);
        done = ok && answer.approval?.state === 'executed';
        receipt = answer.approval?.desk_result;
        lost = receipt?.state === 'unconfirmed' || answer.approval?.state === 'refused' && answer.approval.code === 'execution_failed';
        const code = answer.code || answer.approval?.code;
        if (receipt) why = receipt.next;
        else if (box.closest('[data-fresh]') && ['revision_conflict', 'approval_effect_changed', 'approval_evidence_changed'].includes(code)) {
          why = 'This approval no longer matches. Check the ticket in the help desk and review the current request before trying again.';
        } else why = messages[code] || (answer.approval?.state === 'refused' ? 'Something about this mail or its customer changed. Ask for a new draft.' : '');
      } catch { lost = true; }
      if (lost) { unknown++; said.textContent = receipt?.next || 'Reply unconfirmed. Do not repeat it. Check the ticket and this request.'; }
      else if (done) {
        approved++;
        said.textContent = receipt?.next || (box.closest('[data-fresh]') ? 'Approved. Check the help desk for the delivery status.' : 'Approved. Open its request to see what became of the email.');
        const details = box.closest('li').querySelector('details');
        if (details) details.open = false;
      }
      else said.textContent = why || 'Open this request to check its status before doing anything else.';
      if (outcomes.has(box)) outcomes.get(box).textContent = said.textContent;
    }
    status.textContent = fresh
      ? 'Approved ' + approved + ' of ' + chosen.length + ' selected. Check each result.' + (unknown ? ' Check uncertain sends first.' : '')
      : 'You approved ' + (approved === chosen.length ? (approved === 1 ? 'the ticked mail.' : 'all ' + approved + ' ticked mails.') : approved + ' of ' + chosen.length + '. The others say why not.') + (unknown ? ' Look at those first where nobody can say whether it was sent.' : '');
    status.focus();
    form.querySelector('[data-after]').hidden = false;
    form.querySelector('[data-after]').firstElementChild.textContent = left ? 'You left ' + left + ' unticked. They still wait.' : '';
  });
  count();
}
`
