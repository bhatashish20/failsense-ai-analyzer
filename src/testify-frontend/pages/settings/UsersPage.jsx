import { useRef, useState } from 'react';
import { Permission } from '../../../shared/rbac.js';
import AddUserModal from '../../components/settings/users/AddUserModal';
import UsersTable from '../../components/settings/users/UsersTable';
import { useAuth } from '../../context/AuthContext';

const UsersPage = () => {
  const [showModal, setShowModal] = useState(false);
  const { hasPermission } = useAuth();
  const canAddUsers = hasPermission(Permission.USERS_CREATE);
  const usersTableRef = useRef(null);

  const open = () => setShowModal(true);
  const close = () => setShowModal(false);

  const handleUserAdded = () => {
    if (usersTableRef.current?.reload) {
      usersTableRef.current.reload();
    }
    if (usersTableRef.current?.showSuccess) {
      usersTableRef.current.showSuccess('User added successfully');
    }
  };

  return (
    <>
      <UsersTable ref={usersTableRef} canAdd={canAddUsers} onAdd={open} />
      {showModal && canAddUsers && (
        <AddUserModal onClose={close} onUserAdded={handleUserAdded} />
      )}
    </>
  );
};

export default UsersPage;
