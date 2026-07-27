import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import xlsx from 'xlsx';
import connectDB from '../config/db';
import User from '../models/User';
import Student from '../models/Student';
import Counsellor from '../models/Counsellor';

dotenv.config({ path: path.join(__dirname, '../../.env') });

export const importCounsellors = async () => {
  try {
    console.log('=== Connecting to MongoDB for Counsellor Import ===');
    await connectDB();

    const excelPath = path.join(__dirname, '../../../councellors.xlsx');
    const fallbackPath = path.join(__dirname, '../../councellors.xlsx');

    const targetPath = fs.existsSync(excelPath) ? excelPath : (fs.existsSync(fallbackPath) ? fallbackPath : null);

    if (!targetPath) {
      console.error(`❌ Error: councellors.xlsx file not found at ${excelPath}`);
      process.exit(1);
    }

    console.log(`📄 Reading Excel File from: ${targetPath}`);
    const wb = xlsx.readFile(targetPath);

    // Map: empCode -> { empCode, name, phone, rollNumbers: Set<string> }
    const counsellorMap = new Map<string, { empCode: string; name: string; phone: string; rollNumbers: Set<string> }>();

    wb.SheetNames.forEach((sheetName) => {
      const sheet = wb.Sheets[sheetName];
      const rows: any[] = xlsx.utils.sheet_to_json(sheet);
      console.log(`🔍 Processing Sheet: "${sheetName}" (${rows.length} rows)`);

      rows.forEach((row) => {
        const empCodeRaw = row.Empcode || row.empcode || row['Emp Code'] || row['EMPCODE'];
        const phoneRaw = row['Phone No'] || row['Phone'] || row['Mobile'] || row['Student  Phone No'] || '';
        const nameRaw = row.Counsellor || row.counselor || row['Counsellor Name'] || 'Counsellor';
        const regNoRaw = row.Registerno || row['Register No'] || row.RollNumber || row.rollNumber || '';

        if (!empCodeRaw) return;

        const empCode = String(empCodeRaw).trim();
        let phone = String(phoneRaw).trim().replace(/\s+/g, '');
        if (!phone || phone === 'undefined') phone = '9876543210';

        let name = String(nameRaw).trim();
        if (!name || name === 'undefined') name = `Counsellor (${empCode})`;

        const rollNumber = String(regNoRaw).trim().toUpperCase();

        if (!counsellorMap.has(empCode)) {
          counsellorMap.set(empCode, {
            empCode,
            name,
            phone,
            rollNumbers: new Set<string>(),
          });
        }

        const existing = counsellorMap.get(empCode)!;
        if (phone && phone !== '9876543210' && existing.phone === '9876543210') {
          existing.phone = phone;
        }
        if (name && !existing.name.includes('Dr.') && name.includes('Dr.')) {
          existing.name = name;
        }
        if (rollNumber) {
          existing.rollNumbers.add(rollNumber);
        }
      });
    });

    console.log(`\n📊 Total Unique Counsellors Found: ${counsellorMap.size}`);

    let createdUsers = 0;
    let updatedUsers = 0;
    let totalLinkedStudents = 0;

    for (const [empCode, data] of counsellorMap.entries()) {
      const email = `counsellor.${empCode}@vignan.ac.in`;

      let user = await User.findOne({
        $or: [{ empCode: empCode }, { email: email }],
      });

      if (!user) {
        user = new User({
          name: data.name,
          email: email,
          password: data.phone, // bcrypt hashed pre-save
          role: 'COUNSELLOR',
          empCode: empCode,
          department: 'CSE',
        });
        await user.save();
        createdUsers++;
      } else {
        user.role = 'COUNSELLOR';
        user.name = data.name;
        user.empCode = empCode;
        await user.save();
        updatedUsers++;
      }

      // Find all matching students in MongoDB
      const rollNumbersArr = Array.from(data.rollNumbers);
      const matchingStudents = await Student.find({
        rollNumber: { $in: rollNumbersArr },
      }).select('_id rollNumber');

      const studentIds = matchingStudents.map((s) => s._id);

      // Create/Update Counsellor Record
      await Counsellor.findOneAndUpdate(
        { empCode: empCode },
        {
          userId: user._id,
          empCode: empCode,
          name: data.name,
          phone: data.phone,
          assignedRollNumbers: rollNumbersArr,
          assignedStudentIds: studentIds,
        },
        { upsert: true, returnDocument: 'after' }
      );

      // Link students back to counsellor
      if (rollNumbersArr.length > 0) {
        const updateRes = await Student.updateMany(
          { rollNumber: { $in: rollNumbersArr } },
          {
            $set: {
              counselorName: data.name,
              counselorEmpCode: empCode,
            },
          }
        );
        totalLinkedStudents += updateRes.modifiedCount;
      }
    }

    console.log(`\n✅ Counsellor Import Summary:`);
    console.log(`   - New Counsellor Users Created: ${createdUsers}`);
    console.log(`   - Existing Counsellors Updated: ${updatedUsers}`);
    console.log(`   - Total Counsellor Profiles Upserted: ${counsellorMap.size}`);
    console.log(`   - Total Students Linked to Counsellors: ${totalLinkedStudents}`);

    process.exit(0);
  } catch (error: any) {
    console.error('❌ Import Failed:', error);
    process.exit(1);
  }
};

if (require.main === module) {
  importCounsellors();
}
