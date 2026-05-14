import React from 'react';
import NotesSection from './NotesSection';

// Legacy wrapper component for backward compatibility
const StudentNotesSection = ({ studentId, studentName = null, tabName = null }) => {
  return <NotesSection entityType="student" entityId={studentId} entityName={studentName} tabName={tabName} />;
};

export default StudentNotesSection;
