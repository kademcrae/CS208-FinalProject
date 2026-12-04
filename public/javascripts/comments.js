document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id !== 'comment-form') return;
  event.preventDefault();

  const button = form.querySelector('button');
  if (button.disabled) return;
  const notice = form.querySelector('#form-error');
  button.disabled = true;
  button.textContent = 'Posting…';
  notice.hidden = true;

  try {
    const response = await fetch(form.action, {
      method: 'POST',
      body: new URLSearchParams(new FormData(form)),
      signal: AbortSignal.timeout(15000)
    });
    const result = new DOMParser().parseFromString(await response.text(), 'text/html');
    const updatedMain = result.querySelector('#main');
    if (!updatedMain?.querySelector('#comment-form')) throw new Error('Comments response unavailable');

    const main = document.querySelector('#main');
    main.replaceChildren(...updatedMain.childNodes);
    if (response.redirected) history.replaceState(null, '', response.url);
    const focusTarget = response.redirected ? '#comment-list' : '#form-error';
    main.querySelector(focusTarget).focus();
  } catch {
    notice.textContent = 'We couldn’t reach the comment service. Your draft is still here. Please try again.';
    notice.hidden = false;
    notice.focus();
  } finally {
    button.disabled = false;
    button.textContent = 'Post comment';
  }
});
