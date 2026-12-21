// src/config/modulePermissions.js
export const ROLES = {
  SUPERADMIN: 'Superadmin',
  ADMIN: 'Admin',
  MEMBERS: 'Members',
  USERS: 'Users',
};

// Central Module Registry (Public + Admin + Superadmin)
export const MODULE_CONFIG = {
  dashboard:    { view: ['Users', 'Members', 'Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'] },
  my_dues:      { view: ['Users', 'Members', 'Admin', 'Superadmin'], edit: ['Users', 'Members', 'Admin', 'Superadmin'] },
  notices:      { view: ['Users', 'Members', 'Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'], approve: ['Admin', 'Superadmin'] },
  polls:        { view: ['Users', 'Members', 'Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'], approve: ['Admin', 'Superadmin'] },
  helpdesk:     { view: ['Users', 'Members', 'Admin', 'Superadmin'], edit: ['Users', 'Members', 'Admin', 'Superadmin'], approve: ['Admin', 'Superadmin'] },
  directory:    { view: ['Users', 'Members', 'Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'] },
  profile:      { view: ['Users', 'Members', 'Admin', 'Superadmin'], edit: ['Users', 'Members', 'Admin', 'Superadmin'] },

  // Admin & Finance Modules
  accounts:     { view: ['Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'], approve: ['Admin', 'Superadmin'] },
  pending_dues: { view: ['Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'] },
  cashbook:     { view: ['Members', 'Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'], yearLockedFor: ['Members'] },
  rent:         { view: ['Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'] },
  letters:      { view: ['Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'] },
  jatra:        { view: ['Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'] },
  reports:      { view: ['Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'] },
  investments:  { view: ['Members', 'Admin', 'Superadmin'], edit: ['Admin', 'Superadmin'] },

  // Superadmin Only
  archive:      { view: ['Superadmin'], edit: ['Superadmin'] },
  members_mgmt: { view: ['Superadmin'], edit: ['Superadmin'] },
  settings:     { view: ['Superadmin'], edit: ['Superadmin'] },
};
