const CLOSE_MESSAGE = 'close-blueprint-editor';

// Shows the blueprint editor over the world. The frame stays loaded after closing so unsaved edits survive.
export function mountBlueprintEditor(app) {
  const overlay = document.createElement('div');
  overlay.className = 'editor-overlay';
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Blueprint editor');

  const frame = document.createElement('iframe');
  frame.title = 'Blueprint editor';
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
    if (!frame.src) frame.src = new URL('editor.html', location.href).href;
    overlay.hidden = false;
    frame.contentWindow?.focus();
  }

  frame.addEventListener('load', () => {
    if (!overlay.hidden) frame.contentWindow.focus();
  });

  window.addEventListener('message', event => {
    if (event.origin === location.origin && event.source === frame.contentWindow && event.data?.type === CLOSE_MESSAGE) close();
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') close();
  });

  return open;
}
