import { db } from '../db'
import { CountSessionRepository } from '../repositories/CountSessionRepository'
import { LedgerRepository } from '../repositories/LedgerRepository'
import { VarianceEventRepository } from '../repositories/VarianceEventRepository'

const round = (n) => Math.round(n * 1e6) / 1e6

/** Counted rows that differ from what the ledger says. A row is { id, name, currentOnhand, counted }. */
export function findVariances(rows) {
  return rows
    .map(item => ({
      item,
      expected: item.currentOnhand,
      counted: item.counted,
      diff: round(item.counted - item.currentOnhand),
      reason: 'Unknown',
      loss_type: null
    }))
    .filter(v => v.diff !== 0)
}

/** Record the adjustments and close the session; either everything is saved or nothing is. */
export async function closeCount(session, countedRows, variances) {
  const tables = [db.count_sessions, db.variance_events, db.ledger_entries, db.onhand_cache, db.items, db.locations, db.batches]
  await db.transaction('rw', tables, async () => {
    const current = await CountSessionRepository.getById(session.id)
    if (current?.status !== 'OPEN') throw new Error('This count is already closed.')
    for (const v of variances) {
      const isLoss = v.diff < 0 && !!v.loss_type
      const event = await VarianceEventRepository.create({
        item_id: v.item.id,
        location_id: session.location_id,
        count_session_id: session.id,
        expected_qty: v.expected,
        actual_qty: v.counted,
        delta_qty: v.diff,
        reason: v.reason,
        variance_type: v.diff > 0 ? 'overage' : 'shortage',
        loss_type: isLoss ? v.loss_type : null
      })
      await LedgerRepository.addEntry({
        // A classified loss goes on TTB Line 30; anything else is a plain adjustment
        type: isLoss ? 'CONSUME' : 'COUNT_ADJUST',
        ...(isLoss ? { removal_purpose: 'loss_theft' } : {}),
        variance_event_id: event.id,
        count_session_id: session.id,
        item_id: v.item.id,
        location_id: session.location_id,
        quantity: v.diff,
        note: `Count: ${v.counted} (expected ${v.expected}) - ${isLoss ? v.loss_type : v.reason}`
      })
    }
    await CountSessionRepository.close(session.id, countedRows.map(r => ({ item_id: r.id, counted_quantity: r.counted })))
  })
}

/** Reverse every adjustment made by a count. Returns how many were reversed. */
export async function undoCount(sessionId) {
  const entries = await LedgerRepository.getEntries({ count_session_id: sessionId })
  for (const entry of entries) await LedgerRepository.reverseEntry(entry, 'Count')
  return entries.length
}
