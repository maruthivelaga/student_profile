'use strict';
const path=require('node:path');
function loadEnvironment() {
  if(process.env.SERVER_MIGRATION_PROFILE_FILE)return require('./server-migration-profile').loadProfile();
  if(process.env.SERVER_MIGRATION_MODE==='server-local')throw new Error('An explicit server migration environment file is required');
  if(process.env.REHEARSAL_PROFILE_FILE) return require('./rehearsal-profile').loadProfile();
  if(process.env.REHEARSAL_MODE==='neon-test') throw new Error('An explicit private rehearsal profile is required');
  require('dotenv').config({path:path.join(__dirname,'../.env'),quiet:true});
}
module.exports={loadEnvironment};
