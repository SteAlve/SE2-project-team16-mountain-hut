/**
 * The "Menu" field of Write / Edit the menu (Figma "Menu editor", MH-10): a small editor with a
 * toolbar for bold, italic, a list, a sub-item and up a level, and the counter of the characters.
 *   - Ctrl+B / Ctrl+I as in any editor; Enter in a list adds the next item;
 *   - Tab moves an item one level in (two levels: items and sub-items), Shift+Tab back out;
 *   - the button of the format where the cursor is looks pressed.
 * The writing area keeps its height: a long menu scrolls inside it, and it follows the cursor, so the
 * line being written stays in sight, with the space around it. Pasted text loses its format, so
 * only the formats of the toolbar can get in.
 * The menu takes no more than MENU_MAX_LENGTH characters, as counted by the counter: at the limit
 * nothing more can be typed, a pasted or inserted text is cut to what still fits, and a change that
 * would still go past it (a format, a new item) is undone, as a field with a maxLength does.
 *
 * It is a contentEditable area: what it holds is turned into the text of the menu (lib/menuText.js,
 * domToMenu) at every change and handed to `onChange(text)`. `initialValue` is read once: mount it
 * with a new `key` to put another menu in it (e.g. one copied from a previous menu).
 * `error` is the message under the field.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import listIcon from '../../assets/menus/list.svg';
import listActiveIcon from '../../assets/menus/list-active.svg';
import subItemIcon from '../../assets/menus/sub-item.svg';
import subItemActiveIcon from '../../assets/menus/sub-item-active.svg';
import upIcon from '../../assets/menus/up-a-level.svg';
import { MENU_MAX_LENGTH, clipText, domToMenu, menuLength, menuToHtml } from '../../lib/menuText.js';
import styles from './MenuEditor.module.css';

const NO_FORMAT = { bold: false, italic: false, level: 0 };

// How deep the cursor is in the lists: 0 outside, 1 in an item, 2 in a sub-item.
function listLevel(node, root) {
  let level = 0;
  for (let n = node; n && n !== root; n = n.parentNode) {
    if (n.nodeName === 'UL' || n.nodeName === 'OL') level += 1;
  }
  return Math.min(level, 2);
}

// Where the cursor is on the screen. An empty line has no box for the cursor: its element is used.
function cursorRect(selection, root) {
  const node = selection.focusNode;
  const caret = document.createRange();
  caret.setStart(node, selection.focusOffset);
  const rect = caret.getBoundingClientRect();
  if (rect.height > 0) return rect;
  const element = node.nodeType === 1 ? node.childNodes[selection.focusOffset] ?? node : node.parentElement;
  return element?.nodeType === 1 && element !== root ? element.getBoundingClientRect() : null;
}

// Where a node is in the editor, as the child indexes from the root, to find it again once the same
// HTML is put back.
function pathOf(node, root) {
  const path = [];
  for (let n = node; n !== root; n = n.parentNode) {
    if (!n?.parentNode) return null;
    path.unshift(Array.prototype.indexOf.call(n.parentNode.childNodes, n));
  }
  return path;
}

function nodeAt(path, root) {
  let node = root;
  for (const index of path) node = node?.childNodes[index];
  return node;
}

function FormatButton({ label, active, onClick, children }) {
  return (
    <button
      type="button"
      className={`${styles.format} ${active ? styles.active : ''}`}
      aria-label={label}
      aria-pressed={active}
      title={label}
      // Keep the cursor in the menu: the button acts where it is.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function MenuEditor({ initialValue = '', error, onChange }) {
  const ref = useRef(null);
  const areaRef = useRef(null);
  const labelId = useId();
  const noteId = `${labelId}-note`;
  const [text, setText] = useState(initialValue);
  const [format, setFormat] = useState(NO_FORMAT);
  // The editor before the change being made, to put it back if the change makes the menu too long.
  const before = useRef(null);

  useLayoutEffect(() => {
    ref.current.innerHTML = menuToHtml(initialValue);
  }, [initialValue]);

  // The format where the cursor is, for the pressed buttons.
  const readFormat = useCallback(() => {
    const selection = document.getSelection();
    const root = ref.current;
    if (!root || !selection?.rangeCount || !root.contains(selection.anchorNode)) {
      setFormat(NO_FORMAT);
      return;
    }
    setFormat({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      level: listLevel(selection.anchorNode, root),
    });
  }, []);

  useEffect(() => {
    document.addEventListener('selectionchange', readFormat);
    return () => document.removeEventListener('selectionchange', readFormat);
  }, [readFormat]);

  const currentLength = () => menuLength(domToMenu(ref.current));

  // The characters that still fit, counting the selected text that the next text would replace.
  const room = () => {
    const selected = document.getSelection()?.toString() ?? '';
    return MENU_MAX_LENGTH - currentLength() + [...selected].length;
  };

  const remember = () => {
    const root = ref.current;
    const selection = document.getSelection();
    const range = selection?.rangeCount && root.contains(selection.anchorNode) ? selection.getRangeAt(0) : null;
    before.current = {
      html: root.innerHTML,
      length: currentLength(),
      start: range && [pathOf(range.startContainer, root), range.startOffset],
      end: range && [pathOf(range.endContainer, root), range.endOffset],
    };
  };

  // The editor as it was, with the cursor where it was.
  const restore = ({ html, start, end }) => {
    const root = ref.current;
    root.innerHTML = html;
    const startNode = start?.[0] && nodeAt(start[0], root);
    const endNode = end?.[0] && nodeAt(end[0], root);
    if (!startNode || !endNode) return;
    const range = document.createRange();
    range.setStart(startNode, start[1]);
    range.setEnd(endNode, end[1]);
    const selection = document.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  };

  // The writing area scrolls to keep the cursor in sight, with the space under the last line.
  const revealCursor = () => {
    const area = areaRef.current;
    const selection = document.getSelection();
    if (!area || !selection?.rangeCount || !ref.current.contains(selection.focusNode)) return;
    const cursor = cursorRect(selection, ref.current);
    if (!cursor) return;
    const box = area.getBoundingClientRect();
    const margin = Number.parseFloat(getComputedStyle(ref.current).paddingBottom) || 0;
    if (cursor.bottom > box.bottom - margin) area.scrollTop += cursor.bottom - box.bottom + margin;
    else if (cursor.top < box.top + margin) area.scrollTop -= box.top + margin - cursor.top;
  };

  const changed = () => {
    const previous = before.current;
    before.current = null;
    const menu = domToMenu(ref.current);
    const length = menuLength(menu);
    if (previous && length > MENU_MAX_LENGTH && length > previous.length) {
      restore(previous);
    } else {
      setText(menu);
      onChange(menu);
    }
    readFormat();
    revealCursor();
  };

  const run = (command) => {
    ref.current.focus();
    remember();
    document.execCommand(command, false);
    changed();
  };

  // Typing, Enter and the texts the browser inserts (spelling suggestions, an emoji): nothing at the
  // limit, and a text cut to what fits. The browser does not let a composed text (IME) be stopped.
  useEffect(() => {
    const root = ref.current;
    const onBeforeInput = (event) => {
      if (event.inputType === 'insertCompositionText') return;
      if (event.inputType.startsWith('insert')) {
        const free = room();
        if (free <= 0) {
          event.preventDefault();
          return;
        }
        if (event.data && [...event.data].length > free) {
          event.preventDefault();
          remember();
          document.execCommand('insertText', false, clipText(event.data, free));
          return;
        }
      }
      remember();
    };
    root.addEventListener('beforeinput', onBeforeInput);
    return () => root.removeEventListener('beforeinput', onBeforeInput);
  });

  const level = () => {
    const selection = document.getSelection();
    return selection?.rangeCount ? listLevel(selection.anchorNode, ref.current) : 0;
  };

  // In: an item becomes a sub-item (a sub-item stays one); a line becomes an item.
  const moveIn = () => {
    const current = level();
    if (current === 0) run('insertUnorderedList');
    else if (current === 1) run('indent');
  };

  const moveOut = () => {
    if (level() > 0) run('outdent');
  };

  // The item where the cursor is, when it is empty.
  const emptyItem = () => {
    const selection = document.getSelection();
    if (!selection?.rangeCount || !selection.isCollapsed) return false;
    for (let n = selection.anchorNode; n && n !== ref.current; n = n.parentNode) {
      if (n.nodeName === 'LI') return n.textContent.trim() === '';
    }
    return false;
  };

  const onKeyDown = (event) => {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    // Ctrl+B and Ctrl+I everywhere (on a Mac, Ctrl+B would move the cursor), and Cmd on a Mac.
    if (mod && !event.altKey && (key === 'b' || key === 'i')) {
      event.preventDefault();
      run(key === 'b' ? 'bold' : 'italic');
      return;
    }
    if (mod && key === 'u') {
      event.preventDefault(); // no underline: a menu has only bold and italic
      return;
    }
    // Enter on an empty item goes up a level, and out of the list from an item.
    if (event.key === 'Enter' && !event.shiftKey && !mod && emptyItem()) {
      event.preventDefault();
      moveOut();
      return;
    }
    // Tab moves an item; outside a list it leaves the field, as usual.
    if (event.key === 'Tab' && !mod && level() > 0) {
      event.preventDefault();
      if (event.shiftKey) moveOut();
      else moveIn();
    }
  };

  const onPaste = (event) => {
    event.preventDefault();
    const pasted = clipText(event.clipboardData.getData('text/plain'), room());
    if (pasted === '') return;
    remember();
    document.execCommand('insertText', false, pasted);
  };

  const length = menuLength(text);
  const tooLong = length > MENU_MAX_LENGTH;

  return (
    <div className={`${styles.field} ${error ? styles.invalid : ''}`}>
      <span id={labelId} className={styles.label}>
        Menu
        <span className={styles.required} aria-hidden="true">
          {' '}
          *
        </span>
      </span>
      <div className={styles.box}>
        <div className={styles.toolbar} role="toolbar" aria-label="Format of the menu">
          <FormatButton label="Bold (Ctrl+B)" active={format.bold} onClick={() => run('bold')}>
            <span className={styles.bold}>B</span>
          </FormatButton>
          <FormatButton label="Italic (Ctrl+I)" active={format.italic} onClick={() => run('italic')}>
            <span className={styles.italic}>I</span>
          </FormatButton>
          <span className={styles.separator} aria-hidden="true" />
          <FormatButton label="List" active={format.level > 0} onClick={() => run('insertUnorderedList')}>
            <img src={format.level > 0 ? listActiveIcon : listIcon} width="20" height="20" alt="" />
          </FormatButton>
          <FormatButton label="Sub-item (Tab)" active={format.level === 2} onClick={moveIn}>
            <img src={format.level === 2 ? subItemActiveIcon : subItemIcon} width="20" height="20" alt="" />
          </FormatButton>
          <FormatButton label="Up a level (Shift+Tab)" active={false} onClick={moveOut}>
            <img src={upIcon} width="20" height="20" alt="" />
          </FormatButton>
          <span className={styles.hint}>Tab: sub-item · Shift+Tab: up a level</span>
        </div>
        <div ref={areaRef} className={styles.content}>
          {text === '' && (
            <p className={styles.placeholder} aria-hidden="true">
              Write the dishes, one per line.
            </p>
          )}
          <div
            ref={ref}
            className={styles.editable}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-required="true"
            aria-labelledby={labelId}
            aria-invalid={error ? true : undefined}
            aria-describedby={noteId}
            spellCheck
            onFocus={() => document.execCommand('defaultParagraphSeparator', false, 'div')}
            onInput={changed}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            onDrop={(event) => event.preventDefault()}
            tabIndex={0}
          />
        </div>
      </div>
      <div className={styles.footer}>
        {error && <p className={styles.error}>{error}</p>}
        <p id={noteId} className={`${styles.counter} ${tooLong ? styles.over : ''}`}>
          <span className={styles.visuallyHidden}>{error ? `${error} ` : ''}Characters: </span>
          {length} / {MENU_MAX_LENGTH}
        </p>
      </div>
    </div>
  );
}
