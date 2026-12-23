import path from 'path';

export const isLocalDemo = () => process.env.NODE_ENV === 'test' && process.env.LOCAL_DEMO_MODE === 'true';

export const getUploadDirectory = () => isLocalDemo() && process.env.LOCAL_DEMO_UPLOAD_DIR
  ? path.resolve(process.env.LOCAL_DEMO_UPLOAD_DIR)
  : path.join(__dirname, '../../uploads');
