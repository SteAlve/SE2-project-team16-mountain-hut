/**
 * HOOKS: the local party draft shared by hike registration and party editing (MH-23).
 * Keeps confirmed party data separate from the inline editor. `canLeaveEditor` guards mode changes, Back and
 * submission. `discard` clears the inline editor, and `saveMember` validates and confirms its details locally.
 * `contact` is the registering hiker, refused as a member (#296). `hasChanges` says whether the draft differs from
 * the saved party, or has member details still being entered (#295).
 */
import { useState } from 'react';
import {
  buildPartyRequest, canAddMember, changePartyMember, hasUnfinishedPartyMember, isSameParty, partyMemberBody,
  partyMemberFields, setPartySize, validatePartyMember,
} from '../lib/hikeParty.js';

export function useHikePartyDraft(savedParty, contact = null) {
  const [initialParty] = useState(() => buildPartyRequest(savedParty ?? undefined));
  const [party, setParty] = useState(initialParty);
  const [editor, setEditor] = useState(null);
  const [blocked, setBlocked] = useState(false);

  const memberBefore = party.partyMembers[editor?.index];
  const unfinished = hasUnfinishedPartyMember(party, editor);

  const canLeaveEditor = () => {
    setBlocked(unfinished);
    return !unfinished;
  };

  const edit = (index) => {
    if (editor?.index === index || !canLeaveEditor()) return;
    setEditor({ index, values: partyMemberFields(party.partyMembers[index]), tried: false });
  };

  const discard = () => {
    setEditor(null);
    setBlocked(false);
  };

  const remove = (index) => {
    if (!canLeaveEditor()) return false;
    const next = changePartyMember(party, index, null);
    setParty(next);
    discard();
    return true;
  };

  const saveMember = () => {
    const errors = validatePartyMember(editor.values, contact);
    const invalid = Object.keys(errors)[0];
    if (invalid) {
      setEditor({ ...editor, tried: true });
      return { invalid };
    }
    const next = changePartyMember(party, editor.index, partyMemberBody(editor.values));
    setParty(next);
    setBlocked(false);
    const continueAdding = !memberBefore && canAddMember(next);
    setEditor(continueAdding
      ? { index: next.partyMembers.length, values: partyMemberFields(), tried: false }
      : null);
    return { continueAdding };
  };

  const changeSize = (size) => {
    if ((party.partySize === null) !== (size === null)) {
      if (!canLeaveEditor()) return;
    }
    const next = setPartySize(party, size);
    // Keep an unfinished addition valid while the stepper changes the available capacity.
    if (editor && !memberBefore && !canAddMember(next)) {
      if (!canLeaveEditor()) return;
      discard();
    }
    setParty(next);
  };

  return {
    party, editor, blocked, editingMember: Boolean(memberBefore),
    hasChanges: unfinished || !isSameParty(party, initialParty),
    errors: editor?.tried ? validatePartyMember(editor.values, contact) : {},
    changeSize, canLeaveEditor, edit, remove, discard, saveMember,
    setField: (field, value) => setEditor((current) => ({ ...current, values: { ...current.values, [field]: value } })),
  };
}
