/**
 * My hikes shows the hiker's trips and supports registration, finishing and party edits before departure.
 */
import { Navigate, useNavigate } from 'react-router-dom';
import { Alert } from '../../components/Alert/Alert.jsx';
import { Button } from '../../components/Button/Button.jsx';
import { HikeCard } from '../../components/HikeCard/HikeCard.jsx';
import { FinishHikeDialog } from '../../components/FinishHikeDialog/FinishHikeDialog.jsx';
import { HikeReviewDialog } from '../../components/HikeReviewDialog/HikeReviewDialog.jsx';
import { HikeTabs } from '../../components/HikeTabs/HikeTabs.jsx';
import { RegisterHikeDialog } from '../../components/RegisterHikeDialog/RegisterHikeDialog.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useHikePartyDraft } from '../../hooks/useHikePartyDraft.js';
import { useMyHikes } from '../../hooks/useMyHikes.js';
import { useRegisterHike } from '../../hooks/useRegisterHike.js';
import { HUT_LABEL } from '../../lib/hikes.js';
import styles from './MyHikesPage.module.css';

const GOOD_TO_KNOW = [
  'All hikes must start and end at the hut.',
  'Register your hike before you set off, with the time you leave and the time you expect to be back.',
  'You can register more than one hike, but two hikes cannot overlap in time.',
  'Back from your hike? Press End hike. Not leaving? Cancel the hike, or end it if it has started.',
  'A finished hike cannot be reopened.',
  'This helps the hut, but it does not replace rescue services.',
  'You can register your hike without specifying the party size or providing details for every party member.',
  'You can update your party details until the hike starts.',
];

const LOGIN_STATE = { from: '/hikes', page: 'see your hikes' };

// The dialog is mounted only while it is open, so every opening starts empty.
function RegisterHike({ list, user }) {
  const navigate = useNavigate();
  const form = useRegisterHike({ onRegistered: (hike) => list.registered(hike, user.email) });
  const draft = useHikePartyDraft(null, user);

  const save = async (party) => {
    if ((await form.save(party)) === 'login') navigate('/login', { state: LOGIN_STATE });
  };

  return form.reviewing ? (
    <HikeReviewDialog hike={form.hike} contact={user} draft={draft} registering pending={form.isPending}
      error={form.alert ? { message: form.alert } : null} onClose={() => { draft.discard(); form.back(); }} onSave={save} />
  ) : <RegisterHikeDialog form={form} onClose={list.closeRegister} />;
}

function EditHikeParty({ list, user }) {
  const draft = useHikePartyDraft(list.editing, user);
  return <HikeReviewDialog hike={list.editing} contact={user} draft={draft} pending={list.partyPending}
    error={list.partyError} onClose={list.closeParty} onSave={list.saveParty} />;
}

export function MyHikesPage() {
  const list = useMyHikes();
  const { user } = useAuth();

  if (list.loggedOut) return <Navigate to="/login" replace state={LOGIN_STATE} />;

  return (
    <div className={styles.screen}>
      <main className={styles.page}>
        <div className={styles.main}>
          <header className={styles.intro}>
            <div className={styles.heading}>
              <p className={styles.eyebrow}>{HUT_LABEL}</p>
              <h1 className={styles.title}>My hikes</h1>
              <p className={styles.subtitle}>Your registered hikes, by departure date.</p>
            </div>
            {list.hikes?.length > 0 && (
              <Button size="small" className={styles.register} onClick={list.openRegister}>
                Register a hike
              </Button>
            )}
          </header>

          {list.alert && (
            <Alert>
              {list.alert}{' '}
              <button type="button" className={styles.retry} onClick={list.reload}>Try again</button>
            </Alert>
          )}

          {list.isLoading && <p className={styles.hint}>Loading your hikes…</p>}

          {list.hikes?.length === 0 && (
            <section className={styles.empty}>
              <h2 className={styles.emptyTitle}>No registered hikes</h2>
              <p className={styles.hint}>
                Hikes you register will appear here, with the times you expect to leave and to be back.
              </p>
              <Button size="small" className={styles.registerEmpty} onClick={list.openRegister}>
                Register a hike
              </Button>
            </section>
          )}

          {list.hikes?.length > 0 && <HikeTabs groups={list.groups} selected={list.tab} onSelect={list.setTab} />}
          {list.notice && <Alert variant="info">{list.notice}</Alert>}
          {list.hikes?.length > 0 && (
            list.groups[list.tab].length > 0 ? (
              <ul className={styles.list} aria-label="Your hikes">
                {list.groups[list.tab].map((hike) => (
                  <HikeCard key={hike.id} hike={hike} contact={user} hutTime={list.hutTime} open={hike.id === list.newHikeId}
                    partyExpanded={list.expandedPartyIds.has(hike.id)} onPartyExpandedChange={(expanded) => list.setPartyExpanded(hike.id, expanded)}
                    onEdit={list.openParty} onFinish={(item) => list.openFinish(item, 'end')} onCancel={(item) => list.openFinish(item, 'cancel')} />
                ))}
              </ul>
            ) : (
              <section className={styles.empty}>
                <h2 className={styles.emptyTitle}>
                  {list.tab === 'inProgress' ? 'No hike in progress.' : list.tab === 'planned' ? 'No planned hikes.' : 'No finished hikes yet.'}
                </h2>
              </section>
            )
          )}
        </div>

        <aside className={styles.know} aria-labelledby="good-to-know">
          <h2 id="good-to-know" className={styles.knowTitle}>Good to know</h2>
          <ul className={styles.knowList}>
            {GOOD_TO_KNOW.map((text) => (
              <li key={text} className={styles.knowItem}>
                <span className={styles.blaze} aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>
        </aside>
      </main>

      {list.finishing && <FinishHikeDialog hike={list.finishing.hike} action={list.finishing.action} pending={list.finishPending} error={list.finishError} onCancel={list.closeFinish} onFinish={list.finish} />}

      {list.registering && <RegisterHike list={list} user={user} />}
      {list.editing && <EditHikeParty key={`${list.editing.id}-${list.partyError?.kind === 'locked'}`} list={list} user={user} />}
    </div>
  );
}
