import multer from 'multer';
import path from 'path';

export const spreadsheetUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (extension === '.xlsx' || extension === '.xls') {
      callback(null, true);
      return;
    }
    callback(new Error('Upload an Excel workbook (.xlsx or .xls).'));
  },
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
});
