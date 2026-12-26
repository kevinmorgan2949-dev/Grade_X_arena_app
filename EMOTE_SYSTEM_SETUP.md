# GRADE X Arena Emote System — Setup

## Included
- `app.js`, `index.html`, and `style.css`: Arena emote market, inventory/equipping, compact live-match emotes, winner results, and victory-cinematic handoff.
- `emote-victory.js`: lazy-loaded Three.js cinematic renderer.
- `assets/emotes/grab-and-slam.glb`: optimized GLB version of the supplied model (about 9.9 MB).
- `admin-emotes.js` and the updated `admin.html`: admin catalogue, asset upload, publishing, editing, and temporary grants.
- `supabase/migrations/20261226_gx_emote_system.sql`: database tables, RLS, RPCs, rewards, Realtime, and storage bucket setup.

## Required backend setup
1. Back up the current Supabase project.
2. Open Supabase SQL Editor.
3. Review and run `supabase/migrations/20261226_gx_emote_system.sql` once.
4. In Supabase Authentication, identify the UUID of the account that should manage emotes.
5. Add that UUID to `gx_emote_admins` using the final SQL statement documented at the bottom of the migration:
   `insert into public.gx_emote_admins(user_id) values ('YOUR-AUTH-USER-UUID') on conflict do nothing;`
6. Sign into `admin.html` with that admin account and open Emote Management.

The migration has NOT been executed against your Supabase project from this workspace. It is supplied for you to review and run.

## Rewards
The migration creates a separate emote progression ledger. A verified Arena winner earns 100 emote XP and one Arena win when the room changes to `finished`. Published free emotes are automatically granted when their required win and XP thresholds are met. This is an emote-specific progression ledger; it does not modify any existing profile XP/ranking system.

## Purchases
Premium GC purchases remain disabled. The supplied project did not contain a verified wallet ledger or secure GC spending RPC, so no frontend balance or simulated purchase was added.

## FBX/GLB inspection
The supplied GLB contains one skinned mesh, one skeleton, and one animation clip named `mixamo.com` (53 animation channels). The clip's name does not identify a separate named “Grab and Slam” action. The cinematic plays the supplied clip and creates the rope, extruded 3D LOSERS text, particles, and impact cracks procedurally. The rope is a cinematic prop; the current model clip is not proven to have hand-to-rope contact animation.

## Important testing
- Run the SQL migration before testing market, ownership, Realtime events, or rewards.
- Add the admin UUID before using Emote Management.
- Test with two real Arena accounts in a practice room.
- Confirm the winner's `final_position` is 1 and both participants see the same victory sequence before results.
- Confirm the winner owns/equips LOSERS IMPACT. The first win unlocks it after the migration's reward trigger has been installed.
- Premium purchases are intentionally unavailable.
