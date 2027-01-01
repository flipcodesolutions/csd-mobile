import React, { useEffect, useState } from 'react';
import { appStorage } from '../../core/storage/storage';
import { isAuditRole } from './callRecordingService';
import { AdminCallRecordingsAuditView } from './AdminCallRecordingsAuditView';
import { StaffCallRecordingsView } from './StaffCallRecordingsView';

interface CallRecordingsScreenProps {
  userRole?: string;
  forceSelfMode?: boolean;
  onNavigateToFollowUps?: () => void;
}

export const CallRecordingsScreen: React.FC<CallRecordingsScreenProps> = ({
  userRole,
  forceSelfMode = false,
  onNavigateToFollowUps,
}) => {
  const [selfUploadMode, setSelfUploadMode] = useState(false);
  const [currentUser, setCurrentUser] = useState<{
    id?: number;
    name?: string;
    role?: string;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    appStorage.getUserProfile().then((user) => {
      if (mounted && user) {
        const rawRole =
          typeof user.role === 'string'
            ? user.role
            : user.role?.name || user.role?.title || userRole;
        setCurrentUser({
          id: user.id,
          name: user.name,
          role: rawRole,
        });
      }
    });
    return () => {
      mounted = false;
    };
  }, [userRole]);

  const effectiveRole = currentUser?.role || userRole;
  const roleNorm = String(effectiveRole || '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ');
  const isSalesManager = roleNorm === 'sales manager' || roleNorm === 'manager';

  if (forceSelfMode || !isAuditRole(effectiveRole) || (isSalesManager && selfUploadMode)) {
    return (
      <StaffCallRecordingsView
        currentUser={currentUser}
        onSwitchToAudit={
          isSalesManager && !forceSelfMode ? () => setSelfUploadMode(false) : undefined
        }
        onNavigateToFollowUps={onNavigateToFollowUps}
      />
    );
  }
  return (
    <AdminCallRecordingsAuditView
      isSalesManager={isSalesManager}
      onSwitchToSelfUpload={isSalesManager ? () => setSelfUploadMode(true) : undefined}
    />
  );
};

export default CallRecordingsScreen;

