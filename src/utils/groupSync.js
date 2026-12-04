export function getMembershipRowsForCurrentUser(participants, groupId, currentUserId) {
  if (!Array.isArray(participants) || !groupId || !currentUserId) return [];

  return participants
    .filter((participant) => participant?.id === currentUserId)
    .map((participant) => ({
      group_id: groupId,
      user_id: currentUserId,
      display_name: participant.name || 'Participant',
    }));
}
