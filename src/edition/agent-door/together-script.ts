/** Choices belong to a particular rendered request. Editing clears that choice
 * immediately. Only the new card returned by the server can be selected again. */
export const togetherScript=`
const form = document.querySelector('[data-together]');
if (form && form.querySelector('[data-send]')) {
  const boxes = () => [...form.querySelectorAll('[data-mail]')], send = form.querySelector('[data-send]');
  const every = form.querySelector('[data-every]'), fresh = form.querySelector('[data-every-fresh]');
  const open = () => boxes().filter(box => !box.disabled), ticked = () => open().filter(box => box.checked);
  const local = () => open().filter(box => !box.closest('[data-fresh]'));
  const originals = () => open().filter(box => box.hasAttribute('data-fresh-original'));
  const allChecked = group => group.every(box => box.checked);
  let busy = false;
  const count = () => {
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
      fresh.textContent = (allChecked(group) ? 'Deselect ' : 'Select ') + (n === 1 ? '1 unedited Freshdesk reply' : 'all ' + n + ' unedited Freshdesk replies');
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
    const box = card.querySelector('[data-mail]'), field = card.querySelector('textarea'), said = card.querySelector('[role=status]');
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
      field.focus();
      return;
    }
    if (button.hasAttribute('data-cancel')) { editing(false); box.focus(); return; }
    const save = button.hasAttribute('data-save'), proof = JSON.parse(box.dataset.mail);
    if (save && (!field.value.trim() || field.value.trim() === card.querySelector('[data-reply]').textContent)) {
      said.textContent = 'Change the reply or press Cancel.'; field.focus(); return;
    }
    lock(true);
    box.checked = false;
    box.disabled = true;
    said.textContent = save ? 'Saving…' : 'Declining…';
    try {
      const {ok, result} = save ? await post('/agents/together', {...proof, id: box.value, content: field.value})
        : await post(path(box) + '/reject', proof);
      if (ok && save && result.card) {
        const template = document.createElement('template');
        template.innerHTML = result.card;
        const next = template.content.firstElementChild;
        const expiry = next.querySelector('time');
        if (zone && expiry) expiry.textContent = new Date(expiry.dateTime).toLocaleString(undefined, {weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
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
      said.textContent = result.code === 'revision_not_saved' ? 'Original declined. The revision could not be saved. Keep your words and check the ticket.' :
        'The request may have changed. Check it before continuing.';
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
    lock(true);
    for (const box of boxes()) box.disabled = true;
    let approved = 0, unknown = 0;
    for (const [at, box] of chosen.entries()) {
      status.textContent = 'Sending ' + (at + 1) + ' of ' + chosen.length + '. Keep this page open.';
      const said = document.getElementById('said-' + box.value);
      let done = false, lost = false, why = '';
      try {
        const {seen, ...body} = JSON.parse(box.dataset.mail);
        const {ok, result: answer} = await post(path(box) + '/approve' + (seen === undefined ? '' : '?seen=' + encodeURIComponent(seen)), body);
        done = ok && answer.approval?.state === 'executed';
        lost = answer.approval?.state === 'refused' && answer.approval.code === 'execution_failed';
        const code = answer.code || answer.approval?.code;
        if (box.closest('[data-fresh]') && ['revision_conflict', 'approval_effect_changed'].includes(code)) {
          why = 'This approval no longer matches. Check the ticket in Freshdesk and review the current request before trying again.';
        } else why = messages[code] || (answer.approval?.state === 'refused' ? 'Something about this mail or its customer changed. Ask for a new draft.' : '');
      } catch { lost = true; }
      if (done) {
        approved++;
        said.textContent = box.closest('[data-fresh]') ? 'Approved. Check Freshdesk for the delivery status.' : 'Approved. Open its request to see what became of the email.';
        const details = box.closest('li').querySelector('details');
        if (details) details.open = false;
      }
      else if (lost) { unknown++; said.textContent = 'Nobody can say from here whether it was sent. Open its request before you do anything else.'; }
      else said.textContent = why || 'Open this request to check its status before doing anything else.';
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
