import { AGENT_FACES, type AgentFaceId } from '../../../../shared/poe2/player'
import ember from '../assets/brand/brasa-2.svg'
import newbie from '../assets/brand/pequena.svg'
import chest from '../assets/faces/chest.svg'
import flask from '../assets/faces/flask.svg'
import helmet from '../assets/faces/helmet.svg'
import skull from '../assets/faces/skull.svg'
import toad from '../assets/faces/toad.svg'
import type { TextKey } from '../i18n/use-text'

const PICTURES: Record<AgentFaceId, { src: string; name: TextKey }> = {
  newbie: { src: newbie, name: 'faceNewbie' },
  ember: { src: ember, name: 'faceEmber' },
  chest: { src: chest, name: 'faceChest' },
  flask: { src: flask, name: 'faceFlask' },
  skull: { src: skull, name: 'faceSkull' },
  helmet: { src: helmet, name: 'faceHelmet' },
  toad: { src: toad, name: 'faceToad' }
}

/** Every face to choose from, in order, with the key of its name. */
export const FACES: readonly { id: AgentFaceId; name: TextKey }[] = AGENT_FACES.map((id) => ({
  id,
  name: PICTURES[id].name
}))

/** The agent's face. Decorative: the name beside it, or the control around it, says who it is. */
export function AgentFace(props: {
  face: AgentFaceId
  size?: number
  className?: string
}): React.JSX.Element {
  const { face, size = 28 } = props
  return (
    <img
      src={PICTURES[face].src}
      className={props.className}
      width={size}
      height={size}
      alt=""
      draggable={false}
    />
  )
}
