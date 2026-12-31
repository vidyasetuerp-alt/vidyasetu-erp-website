const menu = document.querySelector('.menu');
const navigation = document.querySelector('#navigation');

function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  navigation.classList.toggle('open', open);
}

menu.hidden = false;
document.documentElement.classList.add('has-menu');

menu.addEventListener('click', () => {
  setMenu(menu.getAttribute('aria-expanded') === 'false');
});

navigation.addEventListener('click', event => {
  if (event.target.closest('a') && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus({ preventScroll: true });
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus();
  }
});

const enquiry = document.querySelector('#enquiry-form');

const storeButton = enquiry.querySelector('[value=store]');
const status = enquiry.querySelector('.enquiry-status');
storeButton.hidden = !['http:', 'https:'].includes(location.protocol);

enquiry.addEventListener('submit', async event => {
  event.preventDefault();
  const details = new FormData(enquiry);
  if (event.submitter === storeButton) {
    storeButton.disabled = true;
    status.textContent = 'Saving your enquiry…';
    try {
      const response = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(details))
      });
      const result = await response.json();
      if (!response.ok || !Number.isSafeInteger(result.id)) throw new Error('Enquiry not saved');
      enquiry.reset();
      status.textContent = 'Enquiry received. Your reference number is #' + result.id + '.';
    } catch {
      status.textContent = 'Your enquiry could not be saved. Try again or send it by WhatsApp or email.';
    } finally {
      storeButton.disabled = false;
    }
    return;
  }

  const message = [
    'VidyaSetu website enquiry',
    '',
    'Name: ' + details.get('name').trim(),
    'School: ' + details.get('school').trim(),
    'Email: ' + details.get('email').trim(),
    'Product: ' + details.get('product'),
    '',
    details.get('message').trim()
  ].join('\n');

  const body = encodeURIComponent(message);
  if (event.submitter?.value === 'email') {
    window.location.href = 'mailto:info@vidyasetuerptech.com?subject=VidyaSetu%20website%20enquiry&body=' + body;
    return;
  }

  window.location.href = 'https://wa.me/918638663327?text=' + body;
});

enquiry.hidden = false;

