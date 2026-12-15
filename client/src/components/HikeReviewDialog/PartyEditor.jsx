import { useEffect, useRef } from 'react';
import { canAddMember, MAX_MEMBER_NAME, MAX_MEMBER_PHONE, partyCounter } from '../../lib/hikeParty.js';
import { Alert } from '../Alert/Alert.jsx';
import { Button } from '../Button/Button.jsx';
import { PartyContact, PartyMemberRows } from '../HikeParty/HikeParty.jsx';
import { TextField } from '../TextField/TextField.jsx';
import styles from './HikeReviewDialog.module.css';

function MemberFields({ draft, onDismiss }) {
  const fields = useRef(null);
  const { editor, editingMember, errors } = draft;
  const index = editor.index;

  useEffect(() => {
    fields.current.querySelector('input').focus();
  }, [index]);

  const save = () => {
    const { invalid, continueAdding } = draft.saveMember();
    if (invalid) fields.current.querySelector(`[name="${invalid}"]`)?.focus();
    else if (!continueAdding) onDismiss();
  };

  // Enter in a field saves the member, instead of submitting the dialog around it.
  const saveOnEnter = (event) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      save();
    }
  };

  return (
    <div ref={fields} className={styles.editor}>
      <h4>{editingMember ? 'Edit member details' : 'Specify member details'}</h4>
      <div className={styles.names}>
        <TextField name="firstName" label="First name" required maxLength={MAX_MEMBER_NAME} showCount={false}
          value={editor.values.firstName} error={errors.firstName} onChange={(event) => draft.setField('firstName', event.target.value)} onKeyDown={saveOnEnter} />
        <TextField name="lastName" label="Last name" required maxLength={MAX_MEMBER_NAME} showCount={false}
          value={editor.values.lastName} error={errors.lastName} onChange={(event) => draft.setField('lastName', event.target.value)} onKeyDown={saveOnEnter} />
      </div>
      <TextField name="phone" label="Phone (optional)" type="tel" maxLength={MAX_MEMBER_PHONE} showCount={false}
        value={editor.values.phone} error={errors.phone} onChange={(event) => draft.setField('phone', event.target.value)} onKeyDown={saveOnEnter} />
      <div className={styles.editorActions}>
        <Button size="small" onClick={save}>{editingMember ? 'Update details' : 'Specify details'}</Button>
        <Button size="small" variant="ghost" onClick={() => { draft.discard(); onDismiss(); }}>
          {editingMember ? 'Cancel editing' : 'Discard details'}
        </Button>
      </div>
    </div>
  );
}

export function PartyEditor({ contact, draft, savedParty }) {
  const heading = useRef(null);
  const blocked = useRef(null);
  const party = savedParty ?? draft.party;
  const editor = savedParty ? null : draft.editor;
  const empty = party.partyMembers.length === 0;
  const canAdd = canAddMember(party);
  const showBlocked = !savedParty && draft.blocked;

  useEffect(() => {
    if (showBlocked) blocked.current?.focus();
  }, [showBlocked]);

  const focusHeading = () => heading.current?.focus({ preventScroll: true });
  return (
    <section className={styles.party}>
      <h3 ref={heading} tabIndex={-1} className={styles.heading}>Party members <span className={styles.optional}>Optional</span></h3>
      <p className={styles.note}>{savedParty ? 'Saved party details' : 'Specify the details you know about your companions.'}</p>
      {!savedParty && party.partySize === null && <p className={styles.note}>Total party size not specified.</p>}
      <PartyContact person={contact} you />
      <PartyMemberRows members={party.partyMembers} bounded
        onEdit={savedParty ? undefined : draft.edit}
        onRemove={(index) => { if (draft.remove(index)) focusHeading(); }} />
      {showBlocked && (
        <div ref={blocked} tabIndex={-1}><Alert>Finish or discard the member details you are entering before continuing.</Alert></div>
      )}
      {editor ? (
        <>
          <MemberFields draft={draft} onDismiss={focusHeading} />
          <p className={styles.count} role="status">{partyCounter(party, true)}</p>
        </>
      ) : savedParty ? (
        <p className={styles.count}>{partyCounter(party, true)}</p>
      ) : (
        <div className={empty && canAdd ? styles.empty : undefined}>
          {empty && <p className={styles.note}>No additional party member details provided.</p>}
          <div className={styles.editorActions}>
            <Button size="small" variant="ghost" disabled={!canAdd} onClick={() => draft.edit(party.partyMembers.length)}>
              + Specify member details
            </Button>
            <p className={styles.count} role="status">{partyCounter(party, true)}</p>
          </div>
          {!empty && !canAdd && (
            <p className={styles.note}>{party.partySize === null ? 'Maximum member details provided.' : 'Details provided for everyone.'}</p>
          )}
        </div>
      )}
    </section>
  );
}
