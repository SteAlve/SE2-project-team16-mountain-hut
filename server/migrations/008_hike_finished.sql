-- MH-22: a hiker finishes a hike (confirms the safe arrival, or says they did not leave). The hike keeps
-- the moment it was finished: finished_at, null while it is not. There is no status column: a hike is
-- Planned, In progress, Completed or Cancelled from its times and from finished_at (domain/hike.js), as
-- the mockup says. A hike finished before its departure is Cancelled; one finished at or after it is
-- Completed (product owner, #53: a hike starts at its planned departure time, and a hiker who does not
-- leave declares it finished, even before it starts). Finishing cannot be undone: nothing writes the
-- column twice.
ALTER TABLE hike ADD COLUMN finished_at TIMESTAMPTZ;

-- A finished hike no longer takes the time that is left. The rule of MH-20 (two hikes of a hiker cannot
-- overlap, #62) now counts the time a hike really takes: from its departure to its expected return, or
-- to the moment it was finished when that came first. A cancelled hike (finished before its departure)
-- takes none, so a hiker who changes plans can register a new hike for the same time. A hike that is
-- not finished takes the same time as before: the rows already there are not affected.
ALTER TABLE hike DROP CONSTRAINT hike_no_overlap;
ALTER TABLE hike
    ADD CONSTRAINT hike_no_overlap
        EXCLUDE USING gist (
            hiker_id WITH =,
            tstzrange(
                departure_at,
                GREATEST(departure_at, LEAST(return_at, COALESCE(finished_at, return_at))),
                '[)'
            ) WITH &&
        );
