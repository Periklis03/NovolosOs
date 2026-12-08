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
  // admin works on projects inside Builder → Project builder, so no separate menu item for admin
  { path: '/projects', label: 'Projects', roles: ['manager', 'team_lead'], hideFor: ['admin'] },
  { path: '/builder', label: 'Builder', roles: ['admin'] },
]

export const canSee = (roles: RoleName[], item: NavItem) =>
  !(item.hideFor ?? []).some((r) => roles.includes(r)) &&
  item.roles.some((r) => roles.includes(r))

export const firstAllowedPath = (roles: RoleName[]) =>
  NAV.find((n) => canSee(roles, n))?.path ?? '/ask'

// who may open a project page (/projects/:id): the Projects menu, or admin through Builder
export const canOpenProjects = (roles: RoleName[]) =>
  roles.some((r) => r === 'admin' || r === 'manager' || r === 'team_lead')

// where "back to projects" goes: Builder → Project builder for admin, the Projects page for the rest
export const projectsHome = (roles: RoleName[]) =>
  roles.includes('admin') ? '/builder?tab=project' : '/projects'
