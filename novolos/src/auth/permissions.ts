import type { RoleName } from './AuthContext'

export interface NavItem {
  path: string
  label: string
  roles: RoleName[]
  /** hidden for these roles even if another role would allow it */
  hideFor?: RoleName[]
}

// Which role sees which screen (mirrors the prototype's ROLE_VIEWS)
export const NAV: NavItem[] = [
  { path: '/ask', label: 'Ask', roles: ['admin', 'manager', 'team_lead', 'user'] },
  // HR (admin) has no personal skill profile, so My Profile is hidden for admin
  { path: '/me', label: 'My Profile', roles: ['team_lead', 'user'], hideFor: ['admin'] },
  { path: '/people', label: 'People & Skills', roles: ['admin', 'manager', 'team_lead'] },
  { path: '/team', label: 'Skill validation', roles: ['admin', 'team_lead'] },
  { path: '/projects', label: 'Projects', roles: ['admin', 'manager', 'team_lead'] },
  { path: '/admin', label: 'Admin', roles: ['admin'] },
]

export const canSee = (roles: RoleName[], item: NavItem) =>
  !(item.hideFor ?? []).some((r) => roles.includes(r)) &&
  item.roles.some((r) => roles.includes(r))

export const firstAllowedPath = (roles: RoleName[]) =>
  NAV.find((n) => canSee(roles, n))?.path ?? '/ask'
