/**
 * HOOKS: the menus of the times of a day (MH-11, mockup docs/mockups/meal-details). Loads the menu of
 * each slot of `slots`, again when the day changes or is opened again; meanwhile the menus already
 * loaded stay. A menu that could not be loaded is tried again after 30 seconds.
 *
 *   menuOf(slotId)   { status, menu }
 *                    'loading'  not here yet
 *                    'set'      `menu` is its text (lib/menuText.js)
 *                    'empty'    the slot has no menu yet (it can still be booked)
 *                    'failed'   the server could not answer
 */
import { useEffect, useState } from 'react';
import { getSlotMenu } from '../api/slots.js';
import { menuState } from '../lib/menuStatus.js';

const RETRY_MS = 30 * 1000;
const LOADING = { status: 'loading', menu: null };
const FAILED = { status: 'failed', menu: null };

export function useSlotMenus(slots) {
  const [menus, setMenus] = useState({}); // { slotId: { status, menu } }
  const [attempt, setAttempt] = useState(0);
  // The slots are loaded again every 30 seconds: only other slots mean other menus.
  const ids = slots.map((slot) => slot.slotId).join(',');

  useEffect(() => {
    if (ids === '') return undefined;
    let active = true;
    let retry = null;
    ids.split(',').forEach((id) => {
      getSlotMenu(id).then(
        ({ menu }) => {
          if (active) setMenus((now) => ({ ...now, [id]: menuState(menu) }));
        },
        () => {
          if (!active) return;
          // A menu loaded before is still better than none.
          setMenus((now) => ({ ...now, [id]: now[id] ?? FAILED }));
          retry ??= setTimeout(() => setAttempt((n) => n + 1), RETRY_MS);
        },
      );
    });
    return () => {
      active = false;
      clearTimeout(retry);
    };
  }, [ids, attempt]);

  return (slotId) => menus[slotId] ?? LOADING;
}
