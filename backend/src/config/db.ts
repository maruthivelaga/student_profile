import mongoose from 'mongoose';
import dns from 'dns';

export const connectDB = async (): Promise<void> => {
  try {
    const driver = process.env.DATABASE_DRIVER || 'postgres';
    if (driver === 'postgres') {
      const db = require('../../database/pool');
      require('../../database/catalog').load();
      const version = require('../../scripts/migration/engine').mappingVersion();
      const policy=require('../../database/rehearsal-profile');
      if(policy.active()) {
        policy.assertPurpose('smoke');
        if(!process.env.PG_APPROVED_RUN_ID) throw new Error('An explicit validated test run ID is required');
        const testReady=await db.query(`SELECT id FROM migration.runs WHERE id=$1 AND status='validated' AND mapping_version=$2`,[process.env.PG_APPROVED_RUN_ID,version]);
        if(!testReady.rows.length) throw new Error('Isolated test migration has not passed validation');
        console.log('Read-only Neon test readiness verified; application writes remain disabled');
        return;
      }
      const approval=await require('../../database/runtime-approval').assertRuntimeApproval(process.env.PG_APPROVED_RUN_ID,version);
      console.log(approval.legacyExceptions?'PostgreSQL connected; explicit legacy-reference approval verified':'PostgreSQL connected; approved migration verified');
      return;
    }
    if (driver !== 'mongodb-readonly') throw new Error('Unsupported DATABASE_DRIVER');
    const connString = process.env.MONGO_URI || 'mongodb://localhost:27017/vfstr_aeps';
    
    if (connString.startsWith('mongodb+srv://')) {
      console.log('🌐 MongoDB SRV URL detected: Overriding DNS servers with public DNS (8.8.8.8, 1.1.1.1) to avoid queryTxt lookup timeouts...');
      dns.setServers(['8.8.8.8', '1.1.1.1']);
    }

    await mongoose.connect(connString, { autoIndex:false, autoCreate:false });
    const { assertReadOnly } = require('../../scripts/migration/source');
    assertReadOnly(await mongoose.connection.db!.command({ connectionStatus:1,showPrivileges:true }));
    console.log(`📡 MongoDB Connected successfully.`);
  } catch (error: any) {
    const safeCodes=new Set(['PG_APPROVAL_REQUIRED','PG_LEGACY_ACCEPTANCE_REQUIRED','PG_LEGACY_COUNT_EXCEEDED','ECONNREFUSED','ETIMEDOUT','ENOTFOUND','28P01','3D000','42501']);
    console.error('Database connection or approval check failed; raw error suppressed', {code:safeCodes.has(error.code)?error.code:'DB_READINESS_FAILED'});
    throw new Error('Database readiness check failed');
  }
};

export default connectDB;
