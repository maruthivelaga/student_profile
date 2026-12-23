import React, { useState } from 'react';

interface StudentPhotoProps {
  rollNumber?: string;
  displayName: string;
  className: string;
}

const StudentPhoto: React.FC<StudentPhotoProps> = ({ rollNumber, displayName, className }) => {
  const [failedRollNumber, setFailedRollNumber] = useState<string | null>(null);
  const normalizedRollNumber = rollNumber?.trim().toUpperCase();
  const photoUrl = normalizedRollNumber
    ? `https://erp.vignan.ac.in/student/StudentPhotos/${encodeURIComponent(normalizedRollNumber)}.JPG`
    : undefined;
  const showPhoto = photoUrl && failedRollNumber !== normalizedRollNumber;

  return (
    <span
      role="img"
      aria-label={`${displayName} profile picture`}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-indigo-100 font-bold text-indigo-700 ${className}`}
    >
      {showPhoto ? (
        <img
          src={photoUrl}
          alt=""
          draggable={false}
          onDragStart={(event) => event.preventDefault()}
          referrerPolicy="no-referrer"
          onError={() => {
            if (normalizedRollNumber) setFailedRollNumber(normalizedRollNumber);
          }}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        displayName.charAt(0).toUpperCase()
      )}
    </span>
  );
};

export default StudentPhoto;
