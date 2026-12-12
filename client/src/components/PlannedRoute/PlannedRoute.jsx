/**
 * The planned route of a hike (Figma "Hike card" and "Active hike card"): the starting point, the hike destination
 * and, for hikes with a hut start, the return to the hut. "Show N passage points" opens the ordered list between
 * the start and the destination.
 * "Hide N passage points" closes it. A hike without passage points has no toggle.
 * `open` opens the list at first. Used by "My hikes" (MH-20) and "Active hikes" (MH-21).
 * `hike` has start, destination and passagePoints, as the API sends them.
 */
import { useId, useState } from 'react';
import chevronIcon from '../../assets/booking/chevron.svg';
import destinationIcon from '../../assets/hike/destination.svg';
import passageIcon from '../../assets/hike/passage.svg';
import startIcon from '../../assets/hike/start.svg';
import { HUT_NAME, passagePointsToggle, startOf } from '../../lib/hikes.js';
import styles from './PlannedRoute.module.css';

export function PlannedRoute({ hike, open = false }) {
  const id = useId();
  const [showPoints, setShowPoints] = useState(open);
  const count = hike.passagePoints.length;

  return (
    <div className={styles.planned}>
      <h4 id={`${id}-planned`} className={styles.plannedTitle}>Planned route</h4>
      <ol className={styles.points} aria-labelledby={`${id}-planned`}>
        <li className={styles.point}>
          <img src={startIcon} width="16" height="16" alt="" className={styles.icon} />
          <span className={styles.name}>{startOf(hike)}</span>
          <span className={styles.role}>Starting point</span>
        </li>
        {count > 0 && (
          <li className={styles.toggleRow}>
            <button
              type="button"
              className={styles.toggle}
              aria-expanded={showPoints}
              aria-controls={`${id}-points`}
              onClick={() => setShowPoints((shown) => !shown)}
            >
              <img
                src={chevronIcon}
                width="14"
                height="14"
                alt=""
                className={`${styles.chevron} ${showPoints ? styles.up : ''}`}
              />
              {passagePointsToggle(count, showPoints)}
            </button>
            <ol id={`${id}-points`} className={styles.passages} hidden={!showPoints} aria-label="Passage points">
              {hike.passagePoints.map((point, index) => (
                // The same text can be there twice: the place in the route tells them apart.
                <li key={index} className={styles.point}>
                  <img src={passageIcon} width="16" height="16" alt="" className={styles.icon} />
                  <span className={styles.name}>{point}</span>
                </li>
              ))}
            </ol>
          </li>
        )}
        <li className={styles.point}>
          <img src={destinationIcon} width="16" height="16" alt="" className={styles.icon} />
          <span className={styles.name}>{hike.destination}</span>
          <span className={styles.role}>Hike destination</span>
        </li>
        {hike.start === null && (
          <li className={styles.point}>
            <img src={startIcon} width="16" height="16" alt="" className={styles.icon} />
            <span className={styles.name}>{HUT_NAME}</span>
            <span className={styles.role}>Return point</span>
          </li>
        )}
      </ol>
    </div>
  );
}
