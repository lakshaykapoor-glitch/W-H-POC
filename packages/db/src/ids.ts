import { ulid } from 'ulid';

/**
 * ID prefixes (DATABASE_SCHEMA §1). Every table's primary key is `<prefix>_<ULID>`.
 * ULIDs sort by creation time and are not guessable like sequences.
 */
export const ID_PREFIX = {
  organization: 'org',
  user: 'usr',
  project: 'prj',
  sourceFile: 'sfl',
  fileVersion: 'fv',
  worksheet: 'sh',
  region: 'reg',
  issue: 'iss',
  mapping: 'map',
  datasetVersion: 'dsv',
  entity: 'ent',
  metric: 'met',
  calculation: 'calc',
  template: 'tpl',
  templateVersion: 'tplv',
  storyline: 'sty',
  deck: 'dck',
  slide: 'sld',
  slideRevision: 'rev',
  deckVersion: 'dv',
  chatMessage: 'chm',
  proposal: 'prp',
  export: 'exp',
  preview: 'prv',
  job: 'job',
  audit: 'aud',
  aiCall: 'aic',
  error: 'err',
} as const;

export type IdKind = keyof typeof ID_PREFIX;

export function newId(kind: IdKind): string {
  return `${ID_PREFIX[kind]}_${ulid()}`;
}
