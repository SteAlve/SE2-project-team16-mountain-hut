import { useState } from 'react';
import {
  buildPartyRequest, canAddMember, changePartyMember, partyMemberBody, setPartySize, validatePartyMember,
} from '../lib/hikeParty.js';

const EMPTY_MEMBER = { firstName: '', lastName: '', phone: '' };
const rowValues = (member) => ({ ...member, phone: member.phone ?? '' });

export function useHikePartyDraft(savedParty) {
  const [party, setParty] = useState(() => buildPartyRequest(savedParty));
  const [editor, setEditor] = useState(null);
  const [blocked, setBlocked] = useState(false);

  const memberBefore = party.partyMembers[editor?.index];
  const original = memberBefore ? rowValues(memberBefore) : EMPTY_MEMBER;
  const unfinished = editor && Object.keys(original).some((field) => original[field] !== editor.values[field]);

  const canLeaveEditor = () => {
    setBlocked(Boolean(unfinished));
    return !unfinished;
  };

  const edit = (index) => {
    if (editor?.index === index || !canLeaveEditor()) return;
    const member = party.partyMembers[index];
    setEditor({ index, values: member ? rowValues(member) : EMPTY_MEMBER, tried: false });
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
    const errors = validatePartyMember(editor.values);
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
      ? { index: next.partyMembers.length, values: EMPTY_MEMBER, tried: false }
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
    errors: editor?.tried ? validatePartyMember(editor.values) : {},
    changeSize, canLeaveEditor, edit, remove, discard, saveMember,
    setField: (field, value) => setEditor((current) => ({ ...current, values: { ...current.values, [field]: value } })),
  };
}
