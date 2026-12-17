import { tr } from '../lib/i18n'
import { BLOCK_LABEL, CARDIO_MINUTES, type Block } from '../lib/blocks'

const HINT: Record<Block, string> = {
  mobility: 'Prepara articulações e músculos para o treino.',
  main: 'Força e hipertrofia — o foco do seu objetivo.',
  cardio: '{n} minutos para fechar o treino.',
}

/** Section title shown when a workout moves into a new block (mobility → main → cardio). */
export function BlockHeader({ block }: { block: Block }) {
  return (
    <div className="flex items-baseline gap-2 pt-1" data-testid={`block-${block}`}>
      <p className="text-xs font-semibold uppercase tracking-wider text-pink-brand">{tr(BLOCK_LABEL[block])}</p>
      <p className="text-[11px] text-mist-400">{tr(HINT[block], { n: CARDIO_MINUTES })}</p>
    </div>
  )
}
