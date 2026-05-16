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
})

export type GameSchema = z.infer<typeof gameSchema>

export const alertSchema = z.object({
  name: z.string().min(2, 'Nombre demasiado corto'),
  type: z.enum(['semantic', 'volume']),
  phrase: z.string().optional(),
  similarity_threshold: z.number().min(0.5).max(0.99).optional(),
  label: z.string().optional(),
  volume_threshold: z.number().int().min(1).optional(),
})

export type AlertSchema = z.infer<typeof alertSchema>
