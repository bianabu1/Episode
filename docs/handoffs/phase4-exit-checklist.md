# Phase 4 exit checklist (EP-0408)

Phase 4 exit is still owed. The owner waived it only for starting Phase 5. This checklist shows what the live run needs. It does not record the run as done.

## Needed from the owner

1. A provider API key with access to the model used by the Anthropic adapter. Store it as an environment variable. Do not commit it.
2. Approval to make a small number of live calls (cost cap set by the owner).

## Steps once the key is available

1. Export the key in the shell environment for that session only.
2. Run the env-gated live test for the Anthropic adapter. It is skipped without the key, so a skipped run is not a pass.
3. Record the date, model name, result and call count in `docs/evidence/`. Do not record the key.
4. Check the cost against the cap. Stop if the cap is reached.
5. Owner reviews the evidence and signs off EP-0408. The agent does not sign off.

## Stays open after the live run

- EP-0412 provider verification items that await owner approval.
- Provider capabilities are unconfirmed, so routing still refuses `test_double` provenance.
