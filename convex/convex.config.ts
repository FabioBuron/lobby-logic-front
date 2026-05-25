import { defineApp } from 'convex/server'
import aggregate from '@convex-dev/aggregate/convex.config'

const app = defineApp()

// Un aggregate global por dimensión que queremos contar.
// Cada uno mantiene su propio B-tree, con namespace = game_id.
app.use(aggregate, { name: 'msgsTotal' })       // total de mensajes activos (no descartados)
app.use(aggregate, { name: 'msgsLowConf' })     // mensajes con low_confidence=true y discarded=false
app.use(aggregate, { name: 'msgsDiscord' })     // source_type=discord, no descartados
app.use(aggregate, { name: 'msgsSteam' })
app.use(aggregate, { name: 'msgsReddit' })
app.use(aggregate, { name: 'msgsByLabel' })     // sortKey = label, namespace = game_id

export default app
