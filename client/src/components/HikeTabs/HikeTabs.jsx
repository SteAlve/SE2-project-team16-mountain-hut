import styles from './HikeTabs.module.css';

const TABS = [
  ['inProgress', 'In progress'],
  ['planned', 'Planned'],
  ['finished', 'Finished'],
];

export function HikeTabs({ groups, selected, onSelect }) {
  return (
    <div className={styles.tabs} role="tablist" aria-label="Your hikes">
      {TABS.map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={selected === id}
          className={selected === id ? styles.selected : ''} onClick={() => onSelect(id)}>
          {label} <span>{groups[id].length}</span>
        </button>
      ))}
    </div>
  );
}
