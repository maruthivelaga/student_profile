import fs from 'fs';
import path from 'path';
import { getUploadDirectory, isLocalDemo } from '../config/uploadStorage';

/**
 * Deletes an old/replaced proof file from disk across all upload directories
 * when a student re-uploads a new proof document.
 */
export const deleteOldProofFile = (oldUrl?: string): void => {
  if (!oldUrl || typeof oldUrl !== 'string' || !oldUrl.trim()) return;
  try {
    const filename = path.basename(oldUrl.replace(/\\/g, '/'));
    if (!filename || filename === '.' || filename === '/') return;

    const pathsToDelete = isLocalDemo() ? [path.join(getUploadDirectory(), filename)] : [
      path.join(getUploadDirectory(), filename),
      path.join('/data/projects/docker-apps/student_profile/backend/uploads', filename),
      path.join('/data/backups/student_profile_uploads', filename)
    ];

    for (const targetPath of pathsToDelete) {
      if (fs.existsSync(targetPath)) {
        try {
          fs.unlinkSync(targetPath);
          console.log(`[CleanUp] Successfully deleted replaced old file: ${targetPath}`);
        } catch (e) {
          // Ignore permission or file lock errors silently
        }
      }
    }
  } catch (error) {
    // Ignore cleanup errors
  }
};
