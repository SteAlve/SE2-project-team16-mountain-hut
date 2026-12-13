/** Party size, contact and member rows shared by the hike cards and review. */
import { useId } from 'react';
import chevron from '../../assets/booking/chevron.svg';
import peopleIcon from '../../assets/dietary/people.svg';
import removeIcon from '../../assets/hike/remove.svg';
import { partyCounter, partyDetailsNote, partySizeLabel } from '../../lib/hikeParty.js';
import { hikerInitials, hikerName } from '../../lib/hikers.js';
import { Button } from '../Button/Button.jsx';
import styles from './HikeParty.module.css';

export function HikePartySize({ party }) {
  return (
    <p className={styles.size}>
      <img src={peopleIcon} width="16" height="16" alt="" />
      {partySizeLabel(party)}
    </p>
  );
}

function PersonDetails({ person, you = false, contact = false }) {
  return (
    <div className={styles.person}>
      <p className={styles.name}>{hikerName(person)}{you && <span> (You)</span>}</p>
      <p className={styles.phone}>{person.phone || 'Phone not provided'}</p>
      {contact && <p className={styles.label}>Party contact</p>}
    </div>
  );
}

export function PartyContact({ person, you }) {
  return (
    <div className={`${styles.row} ${styles.contact}`}>
      <span className={styles.initials} aria-hidden="true">{hikerInitials(person)}</span>
      <PersonDetails person={person} you={you} contact />
    </div>
  );
}

export function PartyMemberRows({ members = [], bounded = false, onEdit, onRemove }) {
  if (!members.length) return null;
  return (
    <ul className={`${styles.members} ${bounded ? styles.bounded : ''}`} aria-label="Additional party members">
      {members.map((member, index) => (
        // The API only supplies the ordered details. A person may have the same name as another member.
        <li key={index} className={styles.row}>
          <PersonDetails person={member} />
          {onEdit && (
            <div className={styles.memberActions}>
              <Button variant="ghost" size="small" aria-label={`Edit details for ${hikerName(member)}`} onClick={() => onEdit(index)}>Edit</Button>
              <Button variant="ghost" size="small" aria-label={`Remove details for ${hikerName(member)}`} onClick={() => onRemove(index)}>
                <img src={removeIcon} alt="" width="16" height="16" />
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function PartyMembersDisclosure({ party, contact, expanded, onExpandedChange, you = false }) {
  const id = useId();
  const note = partyDetailsNote(party);
  return (
    <div className={styles.disclosure}>
      <button type="button" className={styles.toggle} aria-expanded={expanded} aria-controls={id} onClick={() => onExpandedChange(!expanded)}>
        <img src={chevron} width="14" height="14" alt="" />
        <span>{expanded ? 'Hide party members' : 'Show party members'}</span>
        <span className={styles.counter}>{partyCounter(party)}</span>
      </button>
      <div id={id} hidden={!expanded} className={styles.details}>
        {expanded && (
          <>
            <PartyContact person={contact} you={you} />
            <PartyMemberRows members={party.partyMembers} />
            {note && <p className={styles.note}>{note}</p>}
          </>
        )}
      </div>
    </div>
  );
}
