import type { CommunityMember } from '@partiful-clone/shared'

export type CommunityMemberAction = 'Make Admin' | 'Make Member' | 'Remove' | 'Leave'

/**
 * What the viewer can do to a Community Member: Owners and Admins change the roles of, and remove, everyone but the Owner;
 * anyone but the Owner can leave. `viewer` is the viewer's own entry among the Community Members, if they are one.
 */
export function communityMemberActions(viewer: CommunityMember | undefined, member: CommunityMember): CommunityMemberAction[] {
  if (viewer === undefined || member.role === 'Owner') return []
  if (viewer.id === member.id) return ['Leave']
  if (viewer.role === 'Member') return []
  return [member.role === 'Admin' ? 'Make Member' : 'Make Admin', 'Remove']
}
