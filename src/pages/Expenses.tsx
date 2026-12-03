import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { guessExpenseCategory, parseExpense } from '../lib/expenses'
import { formatMoney } from '../components/Prices'
import { Icon } from '../components/ui'
import { Avatar } from '../components/Avatar'
import type { Expense } from '../lib/types'

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function dayLabel(d: Date) {
  const a = new Date(d)
  a.setHours(0, 0, 0, 0)
  const b = new Date()
  b.setHours(0, 0, 0, 0)
  const diff = Math.round((b.getTime() - a.getTime()) / 86400000)
  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Ayer'
  return d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
}

const time = (d: Date) => d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })

export default function Expenses() {
  const { session, members, expenses, expensesMissing, addExpense, deleteExpense } = useStore()
  const me = session?.user.id
  const nameOf = (uid: string) =>
    members.find((m) => m.user_id === uid)?.display_name || (uid === me ? 'Vos' : 'Sin nombre')
  const avatarOf = (uid: string) => members.find((m) => m.user_id === uid)?.avatar ?? null

  // mes que se está mirando
  const now = new Date()
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const isCurrent = ym.y === now.getFullYear() && ym.m === now.getMonth()
  const move = (delta: number) =>
    setYm(({ y, m }) => {
      const d = new Date(y, m + delta, 1)
      return { y: d.getFullYear(), m: d.getMonth() }
    })

  const list = useMemo(
    () =>
      expenses
        .map((e) => ({ e, at: new Date(e.spent_at) }))
        .filter(({ at }) => at.getFullYear() === ym.y && at.getMonth() === ym.m)
        .sort((a, b) => a.at.getTime() - b.at.getTime()),
    [expenses, ym],
  )

  // totales por persona
  const total = list.reduce((s, { e }) => s + e.amount, 0)
  const people = members.length ? members.map((m) => m.user_id) : me ? [me] : []
  const perPerson = people.map((uid) => ({
    uid,
    name: nameOf(uid),
    sum: list.filter(({ e }) => e.user_id === uid).reduce((s, { e }) => s + e.amount, 0),
  }))
  // yo primero
  perPerson.sort((a, b) => (a.uid === me ? -1 : b.uid === me ? 1 : 0))

  const [text, setText] = useState('')
  const [hint, setHint] = useState<{ msg: string; err?: boolean } | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const lastCount = useRef(0)

  // al entrar y cuando llega un gasto nuevo, ir al final (como un chat)
  useEffect(() => {
    if (list.length >= lastCount.current) endRef.current?.scrollIntoView({ block: 'end' })
    lastCount.current = list.length
  }, [list.length])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    const p = parseExpense(text)
    if (!p) {
      setHint({ msg: 'Poné un monto, por ejemplo “3500 verdulería”.', err: true })
      return
    }
    setBusy(true)
    try {
      await addExpense(p.amount, p.description, guessExpenseCategory(p.description))
      setText('')
      setHint(null)
      if (!isCurrent) setYm({ y: now.getFullYear(), m: now.getMonth() })
    } catch (err) {
      setHint({ msg: `No se pudo guardar: ${(err as Error).message}`, err: true })
    } finally {
      setBusy(false)
    }
  }

  if (expensesMissing)
    return (
      <div className="page">
        <header className="page-header">
          <h1>Gastos</h1>
        </header>
        <p className="note">Para usar los gastos falta crear la tabla en Supabase (ver el README, sección “Gastos”).</p>
      </div>
    )

  let lastDay = ''
  const diff = perPerson.length === 2 ? (perPerson[0].sum - perPerson[1].sum) / 2 : 0
  const other = perPerson[1]

  return (
    <div className="expenses">
      <header className="exp-header">
        <h1>Gastos</h1>
        <div className="month">
          <button className="icon-btn sm" aria-label="Mes anterior" onClick={() => move(-1)}>
            <Icon name="back" size={18} />
          </button>
          <span>
            {MONTHS[ym.m][0].toUpperCase() + MONTHS[ym.m].slice(1)} {ym.y}
          </span>
          <button className="icon-btn sm" aria-label="Mes siguiente" disabled={isCurrent} onClick={() => move(1)}>
            <Icon name="chevron" size={18} />
          </button>
        </div>
      </header>

      <div className="chat" aria-live="polite">
        {list.length === 0 && (
          <div className="empty">
            {isCurrent ? 'Todavía no hay gastos este mes. Escribí abajo, por ejemplo “3500 verdulería”.' : 'No hay gastos en este mes.'}
          </div>
        )}
        {list.map(({ e, at }) => {
          const k = dayKey(at)
          const sep = k !== lastDay ? <div className="day-sep">{dayLabel(at)}</div> : null
          lastDay = k
          return (
            <div key={e.id} className="chat-group">
              {sep}
              <Bubble
                e={e}
                at={at}
                mine={e.user_id === me}
                name={nameOf(e.user_id)}
                avatar={avatarOf(e.user_id)}
                selected={selected === e.id}
                onSelect={() => setSelected(selected === e.id ? null : e.id)}
                onDelete={() => deleteExpense(e.id)}
              />
            </div>
          )
        })}
        <div ref={endRef} />
      </div>

      <div className="exp-dock">
        <section className="totals" aria-label={`Resumen de ${MONTHS[ym.m]}`}>
          <span className="label">Gastado en {MONTHS[ym.m]}</span>
          <span className="big">{formatMoney(total)}</span>
          <div className="split">
            {perPerson.map((p) => (
              <span key={p.uid} className="split-row">
                <Avatar avatar={avatarOf(p.uid)} name={p.name} size={20} />
                {p.uid === me ? `${p.name} (vos)` : p.name} <b>{formatMoney(p.sum)}</b>
              </span>
            ))}
          </div>
          {perPerson.length === 2 && total > 0 && (
            <>
              <div className="bar" aria-hidden="true">
                <i className="a" style={{ width: `${(perPerson[0].sum / total) * 100}%` }} />
                <i className="b" style={{ width: `${(perPerson[1].sum / total) * 100}%` }} />
              </div>
              <div className="settle">
                ⚖️{' '}
                {Math.abs(diff) < 1
                  ? 'Están a mano'
                  : diff > 0
                    ? `Para quedar a mano (mitad y mitad), ${other.name} te pasa ${formatMoney(diff)}`
                    : `Para quedar a mano (mitad y mitad), le pasás ${formatMoney(-diff)} a ${other.name}`}
              </div>
            </>
          )}
        </section>
        <form className="composer" onSubmit={send}>
          <input
            id="expense-entry"
            placeholder="Ej: 3500 verdulería"
            aria-label="Monto y en qué gastaste"
            autoComplete="off"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setHint(null)
            }}
          />
          <button className="send" aria-label="Agregar gasto" disabled={busy || !text.trim()}>
            <Icon name="plus" size={22} />
          </button>
        </form>
        {hint && <p className={`exp-hint ${hint.err ? 'warn' : ''}`}>{hint.msg}</p>}
      </div>
    </div>
  )
}

function Bubble({
  e,
  at,
  mine,
  name,
  avatar,
  selected,
  onSelect,
  onDelete,
}: {
  e: Expense
  at: Date
  mine: boolean
  name: string
  avatar: string | null
  selected: boolean
  onSelect: () => void
  onDelete: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className={`msg ${mine ? 'mine' : 'theirs'}`}>
      {!mine && (
        <span className="who">
          <Avatar avatar={avatar} name={name} size={22} />
          {name}
        </span>
      )}
      <button className="bubble" onClick={mine ? onSelect : undefined} aria-expanded={mine ? selected : undefined} type="button">
        <span className="amount">{formatMoney(e.amount)}</span>
        <span className="what">{e.description}</span>
        <span className="meta">
          {e.category && e.category.toLowerCase() !== e.description.toLowerCase() ? <span className="chip">{e.category}</span> : <span />}
          <span>{time(at)}</span>
        </span>
      </button>
      {mine && selected && (
        <div className="msg-actions">
          {confirming ? (
            <>
              <button className="btn btn-sm" onClick={() => setConfirming(false)}>
                No
              </button>
              <button className="btn btn-sm btn-danger" onClick={onDelete}>
                Sí, borrar
              </button>
            </>
          ) : (
            <button className="btn btn-sm btn-danger" onClick={() => setConfirming(true)}>
              <Icon name="trash" size={14} /> Borrar
            </button>
          )}
        </div>
      )}
    </div>
  )
}
