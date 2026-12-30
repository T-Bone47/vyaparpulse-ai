const film = document.querySelector('#film');
const issue = document.querySelector('#issue');
const showIssue = () => {
  issue.hidden = false;
};
film.addEventListener('error', showIssue);
film.addEventListener('playing', () => {
  issue.hidden = true;
});
document.querySelector('.watch').addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  film.scrollIntoView({
    block: 'center',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
  film.focus({ preventScroll: true });
  if (film.error) film.load();
  film.play().catch(showIssue);
});
