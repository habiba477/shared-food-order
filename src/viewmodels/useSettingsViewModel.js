export default function useSettingsViewModel({ navigation = {}, onSignOut } = {}) {
  return {
    actions: {
      openProfile: () => navigation.onProfile?.(),
      openGroups: () => navigation.onGroups?.(),
      openAddresses: () => navigation.onAddresses?.(),
      openComplaints: () => navigation.onComplaints?.(),
      signOut: () => onSignOut?.(),
    },
  };
}
