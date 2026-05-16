import GameLayoutClient from '@/components/layout/GameLayoutClient'

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return (
    <GameLayoutClient>
      {children}
    </GameLayoutClient>
  )
}
