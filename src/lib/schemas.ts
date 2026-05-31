import { z } from 'zod'

export const gameSchema = z.object({
  name: z.string()
    .min(2, 'El nombre debe tener al menos 2 caracteres')
    .max(50, 'El nombre es demasiado largo'),
  slug: z.string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug inválido (solo letras, números y guiones)'),
  steam_enabled: z.boolean(),
  steam_app_ids: z.array(z.number()).optional(),
  reddit_enabled: z.boolean(),
  reddit_subreddits: z.array(z.string()).optional(),
  discord_enabled: z.boolean(),
  scraper_start_hour: z.number().int().min(0).max(23),
  active: z.boolean().optional(),
})

export type GameSchema = z.infer<typeof gameSchema>

export const alertSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('semantic'),
    name: z.string().min(2, 'Nombre demasiado corto'),
    phrase: z.string().min(3, 'La frase debe tener al menos 3 caracteres'),
    similarity_threshold: z.number().min(0.05).max(0.99).optional(),
  }),
  z.object({
    type: z.literal('volume'),
    name: z.string().min(2, 'Nombre demasiado corto'),
    label: z.string().min(1, 'Selecciona una etiqueta'),
    volume_threshold: z.number().int().min(1, 'El umbral debe ser al menos 1'),
  }),
])

export type AlertSchema = z.infer<typeof alertSchema>
