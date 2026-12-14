import { senRank } from './projects'
import type { Availability } from './projects'

// "Who could replace X?" (HR item 2.2). Everything is computed in the browser from data the
// caller can already see (validated skills, seniority, availability), so the database rules
// decide whose skills are compared: a team lead compares within their team, HR across everyone.
//
// 1. X's key skills = X's 5 strongest validated skills (level 1–5).
// 2. For every other active person: how many key skills they hold at X's level or higher
//    ("covers"), and how many one level below ("close").
// 3. Order: covers ↓, close ↓, seniority closest to X, free before busy, name.

export const KEY_SKILLS = 5

export interface RPerson { id: string; full_name: string; role_title: string | null; seniority: string | null }
export interface KeySkill { skill_id: string; name: string; level: number }
export type Held = Record<string, Record<string, { level: number; name: string }>> // employee → skill → validated level
export interface Candidate extends RPerson {
  covers: number
  close: number
  levels: Record<string, number | undefined> // key skill id → candidate's validated level
  senDiff: number // candidate seniority − X's seniority (steps); 0 when either is unknown
  senKnown: boolean // both seniorities are recorded
  busy: boolean
}

export function keySkills(held: Held, id: string): KeySkill[] {
  return Object.entries(held[id] ?? {})
    .map(([skill_id, s]) => ({ skill_id, name: s.name, level: s.level }))
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name))
    .slice(0, KEY_SKILLS)
}

export function rankReplacements(target: RPerson, people: RPerson[], held: Held, avail: Record<string, Availability>) {
  const key = keySkills(held, target.id)
  const t = senRank(target.seniority)
  const list: Candidate[] = []
  for (const p of people) {
    if (p.id === target.id || key.length === 0) continue
    const levels: Record<string, number | undefined> = {}
    let covers = 0, close = 0
    for (const k of key) {
      const l = held[p.id]?.[k.skill_id]?.level
      levels[k.skill_id] = l
      if (l != null && l >= k.level) covers++
      else if (l != null && l === k.level - 1) close++
    }
    if (covers + close === 0) continue
    const s = senRank(p.seniority)
    list.push({ ...p, covers, close, levels, senDiff: t && s ? s - t : 0, senKnown: !!(t && s), busy: !!avail[p.id]?.busy })
  }
  list.sort((a, b) =>
    b.covers - a.covers || b.close - a.close ||
    Math.abs(a.senDiff) - Math.abs(b.senDiff) || b.senDiff - a.senDiff ||
    Number(a.busy) - Number(b.busy) || a.full_name.localeCompare(b.full_name))
  return { key, list }
}

export const senLabel = (d: number) => (d === 0 ? 'same seniority' : d > 0 ? `${d} level${d > 1 ? 's' : ''} more senior` : `${-d} level${d < -1 ? 's' : ''} more junior`)
