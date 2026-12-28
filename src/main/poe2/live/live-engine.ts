import type { PobEngineService } from '../engine/pob-engine-service'

/** What the person's numbers, the copied item and the filter ask of the engine. */
export type LiveEngine = Pick<
  PobEngineService,
  | 'borrowAside'
  | 'borrowShown'
  | 'hurryAside'
  | 'borrowAs'
  | 'prepareAs'
  | 'readAs'
  | 'readAside'
  | 'getTreeData'
>
