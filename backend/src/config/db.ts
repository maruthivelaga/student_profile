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
      if (!process.env.PG_APPROVED_RUN_ID) throw new Error('PG_APPROVED_RUN_ID is required');
      const ready = await db.query(`SELECT a.run_id FROM migration.approvals a JOIN migration.runs r ON r.id=a.run_id
        WHERE a.singleton AND a.run_id=$1 AND r.status='approved' AND r.mapping_version=$2`, [process.env.PG_APPROVED_RUN_ID, version]);
      if (!ready.rows.length) throw new Error('PostgreSQL migration is not approved');
      console.log('PostgreSQL connected; approved migration verified');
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
    console.error('Database connection or approval check failed; raw error suppressed');
    throw new Error('Database readiness check failed');
  }
};

export default connectDB;
