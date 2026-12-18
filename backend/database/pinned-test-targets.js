'use strict';

// Operator-confirmed mock/test identities. These are identifiers, never credentials.
// The pooler hostname is deliberately excluded: migrations require the direct endpoint.
const APPROVED_TEST_TARGETS=Object.freeze({
  atlasHost:'cluster0.wvckyjh.mongodb.net',atlasDatabase:'edupulse',
  neonHost:'ep-empty-glitter-behxvkq7.c-9.us-east-2.aws.neon.tech',neonDatabase:'neondb',
});
function assertPinnedTestTargets(env=process.env) {
  if(env.NEON_TEST_PINNED_TARGETS_ONLY!=='yes') return false;
  if(env.NODE_ENV==='production' || env.REHEARSAL_MODE!=='neon-test' || env.REHEARSAL_ATTEST_ISOLATED_TEST!=='yes' ||
    !['setup','migration','recovery','smoke'].includes(env.REHEARSAL_PURPOSE) || env.APP_ALLOW_WRITES) {
    throw new Error('Pinned targets require an attested test-only profile with application writes disabled');
  }
  let atlas,neon;
  try {atlas=new URL(env.MIGRATION_MONGO_URI);neon=new URL(env.DATABASE_URL);} catch {
    throw new Error('Pinned test target URLs are missing or invalid; values suppressed');
  }
  const pin=APPROVED_TEST_TARGETS;
  if(atlas.protocol!=='mongodb+srv:' || atlas.hostname!==pin.atlasHost || decodeURIComponent(atlas.pathname.slice(1))!==pin.atlasDatabase ||
    env.MIGRATION_MONGO_DATABASE!==pin.atlasDatabase || env.ATLAS_TEST_EXPECTED_HOST!==pin.atlasHost || env.ATLAS_TEST_EXPECTED_DATABASE!==pin.atlasDatabase ||
    !['postgres:','postgresql:'].includes(neon.protocol) || neon.hostname!==pin.neonHost || decodeURIComponent(neon.pathname.slice(1))!==pin.neonDatabase ||
    env.NEON_EXPECTED_HOST!==pin.neonHost || env.NEON_EXPECTED_DATABASE!==pin.neonDatabase) {
    throw new Error('Source or destination differs from the approved pinned test targets');
  }
  const targets={NEON_TEST_PRODUCTION_ATLAS_HOSTS:pin.atlasHost,NEON_TEST_PRODUCTION_ATLAS_DATABASES:pin.atlasDatabase,
    NEON_TEST_PRODUCTION_NEON_HOSTS:pin.neonHost,NEON_TEST_PRODUCTION_NEON_DATABASES:pin.neonDatabase};
  for(const [key,target] of Object.entries(targets)) {
    const entries=(env[key]||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
    if(entries.some(x=>/replace|placeholder/.test(x))) throw new Error('Production deny lists cannot contain placeholders');
    // A listed pooled endpoint also denies its direct equivalent.
    if(entries.some(x=>(key.endsWith('NEON_HOSTS')?x.replace(/-pooler(?=\.)/,''):x)===target.toLowerCase())) {
      throw new Error('Production identities cannot use pinned test mode');
    }
  }
  return true;
}
module.exports={APPROVED_TEST_TARGETS,assertPinnedTestTargets};
