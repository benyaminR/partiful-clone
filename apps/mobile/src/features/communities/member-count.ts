/** A Community's member count as its header and the Profile show it, e.g. "12 members". */
export const formatMemberCount = (memberCount: number): string => `${memberCount} ${memberCount === 1 ? 'member' : 'members'}`
