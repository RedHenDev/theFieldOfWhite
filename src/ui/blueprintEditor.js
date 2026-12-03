function mountWorldPage(app, { title, page, closeMessage }) {
  const overlay = document.createElement('div');
  overlay.className = 'editor-overlay';
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', title);

  const frame = document.createElement('iframe');
  frame.title = title;
  overlay.append(frame);
  app.append(overlay);

  let opener = null;

  function close() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    opener?.focus();
  }

  function open() {
    opener = document.activeElement;
    if (!frame.src) frame.src = new URL(page, location.href).href;
    overlay.hidden = false;
    frame.contentWindow?.focus();
  }

  frame.addEventListener('load', () => {
    if (!overlay.hidden) frame.contentWindow.focus();
  });

  window.addEventListener('message', event => {
    if (event.origin === location.origin && event.source === frame.contentWindow && event.data?.type === closeMessage) close();
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') close();
  });

  return open;
}

export function mountBlueprintEditor(app) {
  return mountWorldPage(app, { title: 'Blueprint editor', page: 'editor.html', closeMessage: 'close-blueprint-editor' });
}

export function mountExplorationPage(app) {
  return mountWorldPage(app, { title: 'World exploration', page: 'exploration.html', closeMessage: 'close-exploration' });
}
