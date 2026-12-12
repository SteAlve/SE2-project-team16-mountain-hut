-- MH-23: the party of a hike, that is the number and the details of the people who take part in it (mockup
-- docs/mockups/party-members).
--
-- party_size is the total number of people, the registering hiker included (product owner, #58). It is optional
-- (MH-20 and the story: a hike can be registered without it), and null means "not specified", which is not the same
-- as 1 (a solo hike). An unknown total stays null: it is never replaced by the number of people identified.
--
-- The registering hiker is the party contact: their name and phone come from the account, so they are not stored
-- here. The other people whose details are known are the rows of hike_party_member, in the order the hiker gave
-- them: a first and a last name, required, and an optional phone (#70). They can be none, some or all of the other
-- members (#58). When the total is known, the hiker plus these rows cannot be more than it: the server checks it
-- (domain/hikeParty.js), as it is a rule between two tables. No account is created for them.
--
-- The party can be provided and updated until the hike starts (#71); the server checks it with its clock. A new
-- file, not a change of 006, so a database that already has the table hike only gets the column and the table.

ALTER TABLE hike
    ADD COLUMN party_size INTEGER CHECK (party_size IS NULL OR party_size >= 1);

CREATE TABLE hike_party_member (
    hike_id INTEGER NOT NULL REFERENCES hike (id) ON DELETE CASCADE,
    -- The order the hiker gave, from 1.
    position INTEGER NOT NULL CHECK (position >= 1),
    first_name TEXT NOT NULL CHECK (char_length(btrim(first_name)) BETWEEN 1 AND 100),
    last_name TEXT NOT NULL CHECK (char_length(btrim(last_name)) BETWEEN 1 AND 100),
    -- The text of the phone is checked by the server, as for the hikers (MH-07).
    phone TEXT CHECK (phone IS NULL OR char_length(btrim(phone)) BETWEEN 1 AND 30),
    PRIMARY KEY (hike_id, position)
);
